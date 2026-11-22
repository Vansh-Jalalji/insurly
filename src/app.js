
import express from "express";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

import authRouter from "./routes/auth.routes.js";
import policiesRouter from "./routes/policies.routes.js";

import { requireAuth } from "./middleware/auth.middleware.js";
import connectDB from "./config/database.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicPath = path.join(__dirname, "../public");
const dashboardPath = path.join(__dirname, "../Private/dashboard.html");

// Middleware
app.use(express.json());
app.use(morgan("dev"));
app.use(cookieParser());

// Database connection
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("Database connection failed:", error.message);

        res.status(503).json({
            message: "Database temporarily unavailable"
        });
    }
});

// Landing page
app.get("/", (req, res) => {
    res.sendFile(path.join(publicPath, "landing.html"));
});

// Public frontend files
app.use(express.static(publicPath));

// Authentication routes
app.use("/api/auth", authRouter);

// Protected dashboard
app.get("/dashboard.html", requireAuth, (req, res) => {
    res.sendFile(dashboardPath);
});

// Protected policies API
app.use("/api/policies", requireAuth, policiesRouter);

export default app;
