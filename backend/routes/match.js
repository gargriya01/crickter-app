// backend/routes/match.js
const express = require("express");
const router = express.Router();
const Match = require("../models/Match");
const auth = require("../middleware/auth");

// helper: emit updated match to room
async function emitMatchUpdate(app, matchId) {
  try {
    const updated = await Match.findById(matchId);
    if (app && app.locals && app.locals.io) {
      app.locals.io.to("match-" + matchId).emit("matchUpdated", updated);
    }
  } catch (err) {
    console.error("emitMatchUpdate error", err);
  }
}

// Create a new match (protected)
router.post("/", auth, async (req, res) => {
  try {
    const { teamA, teamB } = req.body;
    const match = new Match({
      teamA,
      teamB,
      status: "in_progress",
      innings: [],
    });
    await match.save();
    await emitMatchUpdate(req.app, match._id);
    res.status(201).json(match);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Start an innings (protected)
router.post("/:id/start-innings", auth, async (req, res) => {
  try {
    const match = await Match.findById(req.params.id);
    const { battingTeam, striker, nonStriker } = req.body;
    match.innings.push({ battingTeam, striker, nonStriker });
    await match.save();
    await emitMatchUpdate(req.app, match._id);
    res.json(match);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get match (public)
router.get("/:id", async (req, res) => {
  try {
    const match = await Match.findById(req.params.id);
    res.json(match);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Acquire lock
router.post("/:id/lock", auth, async (req, res) => {
  const matchId = req.params.id;
  const owner = req.user.id;
  const locks = req.app.locals.matchLocks;
  if (locks[matchId] && locks[matchId].owner !== owner) {
    return res.status(423).json({ message: "Locked by another user" });
  }
  locks[matchId] = { owner, ts: Date.now() };
  return res.json({ message: "Lock acquired" });
});

// Release lock
router.post("/:id/unlock", auth, async (req, res) => {
  const matchId = req.params.id;
  const owner = req.user.id;
  const locks = req.app.locals.matchLocks;
  if (locks[matchId] && locks[matchId].owner === owner) {
    delete locks[matchId];
  }
  return res.json({ message: "Lock released" });
});

// Record a ball action (protected) — improved rules
router.post("/:id/ball", auth, async (req, res) => {
  try {
    const { run = 0, type = "normal", dismissal = null } = req.body;
    const match = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: "Match not found" });

    // lock check
    const locks = req.app.locals.matchLocks;
    const lock = locks[match._id];
    if (lock && lock.owner !== req.user.id) {
      return res.status(423).json({ message: "Match locked by another user" });
    }

    const innings = match.innings[match.innings.length - 1];
    if (!innings)
      return res.status(400).json({ message: "No innings started" });

    const isFreeHit = !!innings.freeHit;

    innings.history.push({
      run,
      type,
      batsmanOnStrike: innings.striker,
      dismissal,
    });

    if (type === "normal") {
      innings.runs += run;
      innings.balls += 1;
      innings.ballsThisOver += 1;
    } else if (type === "noball") {
      // noball: 1 extra to team + batsman runs (if any)
      innings.runs += 1 + run;
      innings.freeHit = true; // next legal delivery is free-hit
      // noball is NOT a legal delivery
      // if batsman ran odd runs on noball, swap strike accordingly (below)
    } else if (type === "wide") {
      innings.runs += run; // usually 1
      // wide not legal delivery
    } else if (type === "bye" || type === "legbye") {
      innings.runs += run;
      innings.balls += 1;
      innings.ballsThisOver += 1;
    } else if (type === "wicket") {
      if (isFreeHit && dismissal !== "runout") {
        // can't be out except runout on free hit: count as legal delivery, no wicket
        innings.balls += 1;
        innings.ballsThisOver += 1;
      } else {
        innings.wickets += 1;
        innings.balls += 1;
        innings.ballsThisOver += 1;
      }
    }

    // clear freeHit after the next legal delivery
    if (isFreeHit && ["normal", "bye", "legbye", "wicket"].includes(type)) {
      innings.freeHit = false;
    }

    // strike swap logic
    if (["normal", "bye", "legbye", "noball"].includes(type)) {
      if (run % 2 === 1)
        [innings.striker, innings.nonStriker] = [
          innings.nonStriker,
          innings.striker,
        ];
    }

    // handle over completion
    if (innings.ballsThisOver >= 6) {
      innings.overs += 1;
      innings.ballsThisOver = innings.ballsThisOver - 6;
      [innings.striker, innings.nonStriker] = [
        innings.nonStriker,
        innings.striker,
      ];
    }

    await match.save();

    // emit update to room
    if (req.app && req.app.locals && req.app.locals.io) {
      req.app.locals.io.to("match-" + match._id).emit("matchUpdated", match);
    }

    res.json(match);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
