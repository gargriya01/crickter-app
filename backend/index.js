const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// HTTP server + Socket.IO
const http = require("http");
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server, {
  cors: { origin: "*" }, // restrict in production
});
app.locals.io = io;
app.locals.matchLocks = {}; // simple in-memory locks

// Connect to MongoDB
const MONGO = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cricket_app";
mongoose
  .connect(MONGO, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error", err));

// Mount routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/matches", require("./routes/match"));

// Socket authentication & rooms
io.on("connection", (socket) => {
  const token = socket.handshake.auth?.token;
  const jwt = require("jsonwebtoken");
  const JWT_SECRET = process.env.JWT_SECRET || "supersecret_jwt_key";

  if (!token) {
    socket.emit("unauthorized", "No token provided");
    socket.disconnect(true);
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = decoded;
    console.log("Socket connected user:", decoded.username, socket.id);
  } catch (err) {
    socket.emit("unauthorized", "Invalid token");
    socket.disconnect(true);
    return;
  }

  socket.on("joinMatch", (matchId) => {
    socket.join("match-" + matchId);
  });
  socket.on("leaveMatch", (matchId) => {
    socket.leave("match-" + matchId);
  });
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);
