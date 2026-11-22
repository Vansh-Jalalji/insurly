
import mongoose from "mongoose";
import config from "./config.js";

let connectionPromise;

async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!connectionPromise) {
        connectionPromise = mongoose.connect(config.MONGO_URI)
            .then(() => {
                console.log("Connected to MongoDB");
            })
            .catch(error => {
                connectionPromise = null;
                throw error;
            });
    }

    await connectionPromise;
}

export default connectDB;
