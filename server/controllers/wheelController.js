const db = require("../config/database");
const wheelService = require("../services/wheelService");

exports.getPrizes = async (req, res) => {
    try {
        const prizes = await wheelService.getPrizes();
        res.json({ success: true, prizes });
    } catch (err) {
        console.error("wheelController.getPrizes:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.spin = async (req, res) => {
    try {
        const { telegram_id } = req.body;
        if (!telegram_id) {
            return res.status(400).json({
                success: false,
                message: "telegram_id required"
            });
        }

        const prize = await wheelService.spin(String(telegram_id));
        res.json({ success: true, prize });
    } catch (err) {
        console.error("wheelController.spin:", err);
        res.status(400).json({
            success: false,
            message: err.message
        });
    }
};

exports.getInfo = async (req, res) => {
    try {
        const result = await db.query(
            `
            SELECT wheel_spins, last_spin
            FROM users
            WHERE telegram_id = $1
            `,
            [String(req.params.telegram_id)]
        );

        if (!result.rows.length) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const user = result.rows[0];
        const cooldownMs = 24 * 60 * 60 * 1000;
        const last = user.last_spin ? new Date(user.last_spin).getTime() : 0;
        const now = Date.now();

        const seconds = last
            ? Math.max(0, Math.floor((cooldownMs - (now - last)) / 1000))
            : 0;

        res.json({
            success: true,
            spins: Number(user.wheel_spins || 0),
            cooldown: seconds,
            last_spin: user.last_spin
        });
    } catch (err) {
        console.error("wheelController.getInfo:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getWheel = exports.getPrizes;

exports.buySpin = async (req, res) => {
    const client = await db.connect();
    const price = 20;

    try {
        const { telegram_id } = req.body;
        if (!telegram_id) {
            client.release();
            return res.status(400).json({
                success: false,
                message: "telegram_id required"
            });
        }

        await client.query("BEGIN");

        const userRes = await client.query(
            `
            SELECT balance, wheel_spins
            FROM users
            WHERE telegram_id = $1
            FOR UPDATE
            `,
            [String(telegram_id)]
        );

        if (!userRes.rows.length) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (Number(userRes.rows[0].balance || 0) < price) {
            await client.query("ROLLBACK");
            return res.json({
                success: false,
                message: "Недостаточно средств"
            });
        }

        const updated = await client.query(
            `
            UPDATE users
            SET balance = balance - $1,
                wheel_spins = wheel_spins + 1
            WHERE telegram_id = $2
            RETURNING balance, wheel_spins
            `,
            [price, String(telegram_id)]
        );

        await client.query("COMMIT");

        res.json({
            success: true,
            balance: updated.rows[0].balance,
            spins: updated.rows[0].wheel_spins
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("wheelController.buySpin:", err);
        res.status(500).json({ success: false, message: err.message });
    } finally {
        client.release();
    }
};

exports.getHistory = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                wh.*,
                u.username,
                u.first_name
            FROM wheel_history wh
            LEFT JOIN users u
                ON u.telegram_id = wh.telegram_id
            ORDER BY wh.created_at DESC
            LIMIT 100
        `);

        res.json({ success: true, history: result.rows });
    } catch (err) {
        console.error("wheelController.getHistory:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getPrizeStats = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                wp.id,
                wp.name,
                wp.type,
                wp.value,
                wp.chance,
                COUNT(wh.id)::int AS wins
            FROM wheel_prizes wp
            LEFT JOIN wheel_history wh
                ON wh.prize_id = wp.id
            GROUP BY wp.id
            ORDER BY wp.id
        `);

        res.json({ success: true, prizes: result.rows });
    } catch (err) {
        console.error("wheelController.getPrizeStats:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.adminGetPrizes = exports.getPrizeStats;

exports.adminAddPrize = async (req, res) => {
    try {
        const { name, type, value, chance, color } = req.body;

        await db.query(
            `
            INSERT INTO wheel_prizes (name, type, value, chance, color)
            VALUES ($1, $2, $3, $4, $5)
            `,
            [name, type, value, chance, color || "#ffffff"]
        );

        res.json({ success: true });
    } catch (err) {
        console.error("wheelController.adminAddPrize:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.adminDeletePrize = async (req, res) => {
    try {
        await db.query(
            `
            DELETE FROM wheel_prizes
            WHERE id = $1
            `,
            [req.params.id]
        );

        res.json({ success: true });
    } catch (err) {
        console.error("wheelController.adminDeletePrize:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};
