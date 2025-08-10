// backend/models/User.js
const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema(
  {
    username: { type: String, unique: true, required: true },
    passwordHash: { type: String, required: true },
    role: { type: String, default: "scorer" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", UserSchema);
