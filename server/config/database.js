const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured");
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "false"
        ? false
        : { rejectUnauthorized: false }
});

pool.on("connect", () => {
    console.log("✅ PostgreSQL connected");
});

pool.on("error", err => {
    console.error("PostgreSQL error:", err);
});

module.exports = pool;