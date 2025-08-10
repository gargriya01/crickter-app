// backend/models/Match.js
const mongoose = require("mongoose");

const BallSchema = new mongoose.Schema({
  run: Number,
  type: { type: String, default: "normal" },
  batsmanOnStrike: String,
  dismissal: { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
});

const InningsSchema = new mongoose.Schema({
  battingTeam: String,
  runs: { type: Number, default: 0 },
  wickets: { type: Number, default: 0 },
  balls: { type: Number, default: 0 },
  overs: { type: Number, default: 0 },
  ballsThisOver: { type: Number, default: 0 },
  striker: String,
  nonStriker: String,
  freeHit: { type: Boolean, default: false },
  history: [BallSchema],
});

const MatchSchema = new mongoose.Schema({
  teamA: String,
  teamB: String,
  tossWonBy: String,
  innings: [InningsSchema],
  status: { type: String, default: "not_started" },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Match", MatchSchema);
