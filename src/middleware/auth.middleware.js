
import jwt from "jsonwebtoken";
import config from "../config/config.js";
import sessionModel from "../models/session.model.js";

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
};

export const requireAuth = async (req, res, next) => {
    const token = req.cookies?.accessToken;

    if (!token) {
        return res.redirect("/");
    }

    try {
        const decoded = jwt.verify(token, config.JWT_SECRET);

        if (!decoded.id || !decoded.sessionId) {
            throw new Error("Invalid authentication token");
        }

        const session = await sessionModel.findOne({
            _id: decoded.sessionId,
            user: decoded.id,
            revoked: false
        });

        if (!session) {
            throw new Error("Session is invalid or revoked");
        }

        req.user = {
            id: decoded.id,
            sessionId: decoded.sessionId
        };

        next();

    } catch (error) {
        res.clearCookie("accessToken", cookieOptions);

        return res.redirect("/");
    }
};
