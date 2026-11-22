
import userModel from "../models/user.model.js";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import config from "../config/config.js";
import sessionModel from "../models/session.model.js";
import { sendEmail } from "../services/email.service.js";
import { generateOtp, getOtpHtml } from "../utils/utils.js";
import otpModel from "../models/otp.model.js";

const OTP_EXPIRY_MINUTES = 5;

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
};

const hashValue = (value) =>
    crypto.createHash("sha256").update(value).digest("hex");

function setAuthCookies(res, accessToken, refreshToken) {
    res.cookie("accessToken", accessToken, {
        ...cookieOptions,
        maxAge: 15 * 60 * 1000
    });

    res.cookie("refreshToken", refreshToken, {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
}

function createTokens(userId, sessionId) {
    const accessToken = jwt.sign(
        { id: userId, sessionId },
        config.JWT_SECRET,
        { expiresIn: "15m" }
    );

    const refreshToken = jwt.sign(
        { id: userId, sessionId },
        config.JWT_SECRET,
        { expiresIn: "7d" }
    );

    return { accessToken, refreshToken };
}

async function createUserSession(req, res, user) {
    const session = await sessionModel.create({
        user: user._id,
        refreshTokenHash: "pending",
        ip: req.ip || "Unknown",
        userAgent: req.headers["user-agent"] || "Unknown"
    });

    const tokens = createTokens(user._id.toString(), session._id.toString());

    session.refreshTokenHash = hashValue(tokens.refreshToken);
    await session.save();

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return session;
}

// REGISTER
export async function register(req, res) {
    try {
        const { username, email, password } = req.body;

        if (
            typeof username !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !username.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Username, email and password are required"
            });
        }

        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters"
            });
        }

        const existingUser = await userModel.findOne({
            $or: [
                { username: cleanUsername },
                { email: cleanEmail }
            ]
        });

        if (existingUser) {
            const sameAccount =
                existingUser.username === cleanUsername &&
                existingUser.email.toLowerCase() === cleanEmail;

            if (existingUser.verified || !sameAccount) {
                return res.status(409).json({
                    message: "Username or email already exists"
                });
            }

            // Allow an unverified account to request a fresh OTP.
            await otpModel.deleteMany({ user: existingUser._id });

            const otp = generateOtp();

            await otpModel.create({
                email: cleanEmail,
                user: existingUser._id,
                otpHash: hashValue(otp)
            });

            await sendEmail(
                cleanEmail,
                "OTP Verification",
                `Your OTP code is ${otp}`,
                getOtpHtml(otp)
            );

            return res.status(200).json({
                message: "A new verification code has been sent to your email"
            });
        }

        const user = await userModel.create({
            username: cleanUsername,
            email: cleanEmail,
            password: hashValue(password)
        });

        const otp = generateOtp();

        await otpModel.create({
            email: cleanEmail,
            user: user._id,
            otpHash: hashValue(otp)
        });

        await sendEmail(
            cleanEmail,
            "OTP Verification",
            `Your OTP code is ${otp}`,
            getOtpHtml(otp)
        );

        return res.status(201).json({
            message: "Registration successful. Please verify your email.",
            user: {
                username: user.username,
                email: user.email,
                verified: user.verified
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Username or email already exists"
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            message: "Registration failed. Please try again."
        });
    }
}

// LOGIN
export async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await userModel.findOne({
            email: email.trim().toLowerCase()
        });

        if (!user || hashValue(password) !== user.password) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        if (!user.verified) {
            return res.status(401).json({
                message: "Please verify your email before logging in"
            });
        }

        await createUserSession(req, res, user);

        return res.status(200).json({
            message: "Logged in successfully",
            user: {
                username: user.username,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Login failed. Please try again."
        });
    }
}

// GET CURRENT USER
export async function getMe(req, res) {
    try {
        const user = await userModel.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json({
            message: "User fetched successfully",
            user: {
                username: user.username,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Get user error:", error);

        return res.status(500).json({
            message: "Unable to fetch user"
        });
    }
}

// REFRESH TOKEN
export async function refreshToken(req, res) {
    try {
        const oldRefreshToken = req.cookies?.refreshToken;

        if (!oldRefreshToken) {
            return res.status(401).json({
                message: "Refresh token not found"
            });
        }

        let decoded;

        try {
            decoded = jwt.verify(oldRefreshToken, config.JWT_SECRET);
        } catch {
            return res.status(401).json({
                message: "Invalid or expired refresh token"
            });
        }

        if (!decoded.sessionId) {
            return res.status(401).json({
                message: "Invalid refresh token"
            });
        }

        const session = await sessionModel.findOne({
            _id: decoded.sessionId,
            user: decoded.id,
            refreshTokenHash: hashValue(oldRefreshToken),
            revoked: false
        });

        if (!session) {
            return res.status(401).json({
                message: "Session is invalid or revoked"
            });
        }

        const tokens = createTokens(
            decoded.id,
            session._id.toString()
        );

        session.refreshTokenHash = hashValue(tokens.refreshToken);
        await session.save();

        setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

        return res.status(200).json({
            message: "Access token refreshed successfully"
        });

    } catch (error) {
        console.error("Refresh token error:", error);

        return res.status(500).json({
            message: "Unable to refresh token"
        });
    }
}

// LOGOUT
export async function logout(req, res) {
    try {
        const refreshToken = req.cookies?.refreshToken;

        if (refreshToken) {
            const decoded = jwt.verify(
                refreshToken,
                config.JWT_SECRET
            );

            await sessionModel.findOneAndUpdate(
                {
                    _id: decoded.sessionId,
                    user: decoded.id,
                    refreshTokenHash: hashValue(refreshToken),
                    revoked: false
                },
                { revoked: true }
            );
        }

        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);

        return res.status(200).json({
            message: "Logged out successfully"
        });

    } catch (error) {
        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);

        return res.status(200).json({
            message: "Logged out successfully"
        });
    }
}

// LOGOUT ALL DEVICES
export async function logoutAll(req, res) {
    try {
        const refreshToken = req.cookies?.refreshToken;

        if (!refreshToken) {
            return res.status(401).json({
                message: "Refresh token not found"
            });
        }

        const decoded = jwt.verify(
            refreshToken,
            config.JWT_SECRET
        );

        await sessionModel.updateMany(
            {
                user: decoded.id,
                revoked: false
            },
            { revoked: true }
        );

        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);

        return res.status(200).json({
            message: "Logged out from all devices successfully"
        });

    } catch (error) {
        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);

        return res.status(401).json({
            message: "Invalid refresh token"
        });
    }
}

// VERIFY EMAIL
export async function verifyEmail(req, res) {
    try {
        const { otp, email } = req.body;

        if (
            typeof otp !== "string" ||
            typeof email !== "string" ||
            !/^\d{6}$/.test(otp)
        ) {
            return res.status(400).json({
                message: "Enter a valid 6-digit OTP"
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        const otpDoc = await otpModel.findOne({
            email: cleanEmail,
            otpHash: hashValue(otp),
            createdAt: {
                $gt: new Date(
                    Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000
                )
            }
        }).sort({ createdAt: -1 });

        if (!otpDoc) {
            return res.status(400).json({
                message: "Invalid or expired OTP. Please register again."
            });
        }

        const user = await userModel.findById(otpDoc.user);

        if (!user) {
            await otpModel.deleteMany({ user: otpDoc.user });

            return res.status(404).json({
                message: "User account not found"
            });
        }

        user.verified = true;
        await user.save();

        await otpModel.deleteMany({
            user: user._id
        });

        // Create an authenticated session immediately after verification.
        await createUserSession(req, res, user);

        return res.status(200).json({
            message: "Email verified successfully",
            user: {
                username: user.username,
                email: user.email,
                verified: user.verified
            }
        });

    } catch (error) {
        console.error("OTP verification error:", error);

        return res.status(500).json({
            message: "Email verification failed. Please try again."
        });
    }
}
