console.log("SERVER STARTING", process.pid);
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");

const db = require("./config/database");
const initDatabase = require("./database/initDatabase");
const monitor = require("./services/monitor");

const errorHandler = require("./middleware/errorHandler");
const securityHeaders = require("./middleware/security/securityHeaders");
const rateLimiter = require("./middleware/security/rateLimiter");

const promocodeRoutes = require("./routes/promocodes");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "..");
const PRICE_SYNC_INTERVAL_MS = 5 * 60 * 1000;

// =========================
// SECURITY & MIDDLEWARE
// =========================

app.disable("x-powered-by");

app.use(cors());
app.use(securityHeaders);
app.use(rateLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    console.log(`${req.method} ${req.originalUrl}`);
    next();
});

// =========================
// STATIC FILES
// =========================

app.use(express.static(ROOT));
app.use("/pages", express.static(path.join(ROOT, "pages")));
app.use("/js", express.static(path.join(ROOT, "js")));
app.use("/css", express.static(path.join(ROOT, "css")));
app.use("/images", express.static(path.join(ROOT, "images")));

// =========================
// API ROUTES
// =========================

app.use("/api/users", require("./routes/users"));
app.use("/api/settings", require("./routes/settings"));
app.use("/api/premium", require("./routes/premium"));
app.use("/api/wallet", require("./routes/wallet"));
app.use("/api/balance", require("./routes/balance"));
app.use("/api/operations", require("./routes/operations"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/health", require("./routes/health"));
app.use("/api/wheel", require("./routes/wheel"));
app.use("/api/promocodes", promocodeRoutes);

app.get("/", (req, res) => {
    res.json({
        success: true,
        project: "WHITE STARS",
        version: "5.0"
    });
});

// =========================
// 404 & ERROR HANDLER
// =========================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "Route not found"
    });
});

app.use(errorHandler);

// =========================
// BACKGROUND TASKS
// =========================

async function syncPricesSafely(isInitial = false) {
    try {
        if (isInitial) {
            const price = await monitor.getTonPrice();
            console.log("TON PRICE =", price);
        }
        await monitor.updatePrices();
    } catch (err) {
        const prefix = isInitial
            ? "TON price init error (non-fatal, will retry):"
            : "TON price update error (non-fatal):";
        console.error(prefix, err.message || err);
    }
}

function startPriceUpdater() {
    syncPricesSafely(true);
    return setInterval(() => {
        syncPricesSafely(false);
    }, PRICE_SYNC_INTERVAL_MS);
}

// =========================
// STARTUP & SHUTDOWN
// =========================

async function bootstrap() {
    try {
        await db.query("SELECT NOW()");
        monitor.setDatabaseStatus("OK");

        await initDatabase();

        const server = app.listen(PORT, () => {
            console.log(`🚀 WHITE STARS started on port ${PORT}`);
        });

        const priceTimer = startPriceUpdater();

        const shutdown = async (signal) => {
            console.log(`Received ${signal}, shutting down...`);
            clearInterval(priceTimer);

            server.close(async () => {
                try {
                    await db.end();
                } catch (err) {
                    console.error("Error closing DB pool:", err.message || err);
                }
                process.exit(0);
            });
        };

        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("SIGINT", () => shutdown("SIGINT"));
    } catch (err) {
        console.error("Database init error:");
        console.error(err);
        process.exit(1);
    }
}

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled Rejection:", reason);
});

process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception:", err);
    process.exit(1);
});

bootstrap();
