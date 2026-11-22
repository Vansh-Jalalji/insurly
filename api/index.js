import app from "../src/app.js";
import connectDB from "../src/config/database.js";

let ready;

export default async function handler(req, res) {
  try {
    ready ??= connectDB();
    await ready;
  } catch (err) {
    ready = undefined;
    return res.status(500).json({ error: "Database connection failed" });
  }
  return app(req, res);
}