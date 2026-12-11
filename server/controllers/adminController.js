const db = require("../config/database");
const salesGuard = require("../services/salesGuard");
const passwordGuard = require("../services/passwordGuard");
const securityLogger = require("../services/securityLogger");
const monitor = require("../services/monitor");

exports.getUsers = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                u.*,
                r.username AS referrer_username,
                r.first_name AS referrer_name
            FROM users u
            LEFT JOIN users r
                ON u.referrer_id IS NOT NULL
               AND r.telegram_id ~ '^[0-9]+$'
               AND u.referrer_id = r.telegram_id::bigint
            ORDER BY u.registered_at DESC NULLS LAST, u.id DESC
        `);

        res.json(result.rows);
    } catch (err) {
        console.error("getUsers error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.updateBalance = async (req, res) => {
    const client = await db.connect();

    try {
        const { telegram_id, action, amount } = req.body;
        const value = Number(amount);

        if (!telegram_id || !Number.isFinite(value) || value <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid telegram_id or amount"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(
            `
            SELECT balance
            FROM users
            WHERE telegram_id = $1
            FOR UPDATE
            `,
            [String(telegram_id)]
        );

        if (!result.rows.length) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        let balance = Number(result.rows[0].balance || 0);

        switch (action) {
            case "add":
                balance += value;
                break;
            case "subtract":
                balance -= value;
                break;
            case "set":
                balance = value;
                break;
            default:
                await client.query("ROLLBACK");
                return res.status(400).json({
                    success: false,
                    message: "Invalid action"
                });
        }

        if (balance < 0) {
            await client.query("ROLLBACK");
            return res.status(400).json({
                success: false,
                message: "Balance cannot be negative"
            });
        }

        await client.query(
            `
            UPDATE users
            SET balance = $1
            WHERE telegram_id = $2
            `,
            [balance, String(telegram_id)]
        );

        await client.query("COMMIT");

        await securityLogger.log("ADMIN_BALANCE_CHANGE", {
            telegram_id: String(telegram_id),
            action,
            amount: value,
            new_balance: balance
        });

        res.json({
            success: true,
            balance
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("updateBalance error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    } finally {
        client.release();
    }
};

exports.getStats = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                COUNT(*)::int AS users,
                COALESCE(SUM(balance), 0) AS balance,
                COALESCE(SUM(total_deposit), 0) AS deposits,
                COALESCE(SUM(total_spent), 0) AS spent
            FROM users
        `);

        res.json(result.rows[0]);
    } catch (err) {
        console.error("getStats error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.changeSalesState = async (req, res) => {
    try {
        const { action, password } = req.body;

        if (action === "stop") {
            if (!passwordGuard.checkStopPassword(password)) {
                return res.status(403).json({
                    success: false,
                    message: "Неверный пароль"
                });
            }

            await salesGuard.stopSales("Manual stop", "manual");
            return res.json({
                success: true,
                status: "STOPPED"
            });
        }

        if (action === "start") {
            if (!passwordGuard.checkStartPassword(password)) {
                return res.status(403).json({
                    success: false,
                    message: "Неверный пароль"
                });
            }

            await salesGuard.startSales();
            return res.json({
                success: true,
                status: "STARTED"
            });
        }

        return res.status(400).json({
            success: false,
            message: "Unknown action"
        });
    } catch (err) {
        console.error("changeSalesState error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.getSystemStatus = async (req, res) => {
    try {
        const system = monitor.getServiceStatus();
        const sales = salesGuard.getSalesInfo();

        res.json({
            success: true,
            system,
            sales
        });
    } catch (err) {
        console.error("getSystemStatus error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.getWheelPrizes = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT *
            FROM wheel_prizes
            ORDER BY id
        `);

        res.json({
            success: true,
            prizes: result.rows
        });
    } catch (err) {
        console.error("getWheelPrizes error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.addWheelPrize = async (req, res) => {
    try {
        const { name, type, value, chance, color } = req.body;

        await db.query(
            `
            INSERT INTO wheel_prizes (name, type, value, chance, color)
            VALUES ($1, $2, $3, $4, $5)
            `,
            [name, type, value, chance, color || "#ffffff"]
        );

        res.json({
            success: true
        });
    } catch (err) {
        console.error("addWheelPrize error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};

exports.deleteWheelPrize = async (req, res) => {
    try {
        await db.query(
            `
            DELETE FROM wheel_prizes
            WHERE id = $1
            `,
            [req.params.id]
        );

        res.json({
            success: true
        });
    } catch (err) {
        console.error("deleteWheelPrize error:", err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
};
