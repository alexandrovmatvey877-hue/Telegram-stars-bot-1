const db = require("../config/database");

// =====================================
// Получить баланс
// =====================================

exports.getBalance = async (req, res) => {

    try {

        const result = await db.query(

            `
            SELECT
                balance,
                total_spent,
                total_deposit
            FROM users
            WHERE telegram_id=$1
            `,

            [req.params.telegram_id]

        );

        if (!result.rows.length) {

            return res.status(404).json({
                success: false,
                message: "User not found"
            });

        }

        res.json({
            success: true,
            ...result.rows[0]
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false
        });

    }

};

// =====================================
// Пополнение
// =====================================

exports.deposit = async (req, res) => {

    try {

        const {

            telegram_id,
            amount

        } = req.body;

        if (!telegram_id || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid deposit"
            });
        }

        const result = await db.query(`

            UPDATE users

            SET

            balance = balance + $1,
            total_deposit = total_deposit + $1

            WHERE telegram_id=$2

        `, [

            Number(amount),
            telegram_id

        ]);
        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.json({
            success: true
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false
        });

    }

};

// =====================================
// Списание
// =====================================

exports.withdraw = async (req, res) => {

    try {

        const {

            telegram_id,
            amount

        } = req.body;

        if (!telegram_id || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid withdrawal"
            });
        }

        const result = await db.query(`

            UPDATE users

            SET

            balance = balance - $1,
            total_spent = total_spent + $1

            WHERE telegram_id=$2
            AND balance >= $1
            RETURNING balance

        `, [

            Number(amount),
            telegram_id

        ]);
        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found or insufficient balance"
            });
        }

        res.json({
            success: true
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false
        });

    }

};

// =====================================
// Установить баланс
// =====================================

exports.setBalance = async (req, res) => {

    try {

        const {

            telegram_id,
            balance

        } = req.body;

        if (!telegram_id || !Number.isFinite(Number(balance)) || Number(balance) < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid balance"
            });
        }

        const result = await db.query(`

            UPDATE users

            SET balance=$1

            WHERE telegram_id=$2

            RETURNING balance

        `, [

            Number(balance),
            telegram_id

        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.json({
            success: true
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false
        });

    }

};