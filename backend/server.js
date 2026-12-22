"use strict";

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("path");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const { database, connectDatabase } = require("./database");

const {
    generatePDF,
    generateExcel
} = require("./backend/reports/reportGenerator");

const app = express();
const PORT = process.env.PORT || 5000;

// ==========================================
// SECURITY AND MIDDLEWARE
// ==========================================

app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is missing from .env");
}

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 8
    }
}));

app.use(express.static(path.join(__dirname, "public")));

// ==========================================
// AUTHENTICATION
// ==========================================

function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: "Please login first."
        });
    }

    next();
}

function requireBoss(req, res, next) {
    if (!req.session.user || req.session.user.role !== "BOSS") {
        return res.status(403).json({
            success: false,
            message: "Boss permission required."
        });
    }

    next();
}

function requireAccountant(req, res, next) {
    if (!req.session.user || req.session.user.role !== "ACCOUNTANT") {
        return res.status(403).json({
            success: false,
            message: "Accountant permission required."
        });
    }

    next();
}

// ==========================================
// VALIDATION HELPERS
// ==========================================

function validAmount(amount) {
    const value = Number(amount);

    return Number.isFinite(value) && value > 0;
}

function validCurrency(currency) {
    return ["USD", "LRD"].includes(currency);
}

function validText(value, maximum = 255) {
    return typeof value === "string" &&
        value.trim().length > 0 &&
        value.trim().length <= maximum;
}

function money(value) {
    return Number(Number(value || 0).toFixed(2));
}

function getUserId(req) {
    return req.session.user.user_id;
}

// ==========================================
// SYSTEM INFORMATION
// ==========================================

async function initializeSystemInformation() {
    await database.query(
        "CREATE TABLE IF NOT EXISTS system_information (" +
        "id INT PRIMARY KEY, " +
        "system_name VARCHAR(255) NOT NULL, " +
        "system_version VARCHAR(50) NOT NULL, " +
        "system_description TEXT, " +
        "business_name VARCHAR(255) NOT NULL, " +
        "business_phone VARCHAR(100), " +
        "business_email VARCHAR(255), " +
        "business_address TEXT)"
    );

    await database.query(
        "INSERT IGNORE INTO system_information (" +
        "id, system_name, system_version, system_description, " +
        "business_name, business_phone, business_email, business_address" +
        ") VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            1,
            "GABRIELYN D.T. FINANCIAL SYSTEM",
            "1.0.0",
            "Financial management system.",
            "Ma. Finda & Sons Printing Press",
            "",
            "",
            ""
        ]
    );
}

// ==========================================
// CURRENT USER
// ==========================================

app.get("/api/me", (req, res) => {
    if (!req.session.user) {
        return res.json({
            authenticated: false
        });
    }

    res.json({
        authenticated: true,
        user: req.session.user
    });
});

// ==========================================
// LOGIN
// ==========================================

app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Username and password are required."
            });
        }

        const [users] = await database.query(
            `SELECT user_id, full_name, username, password_hash, role
             FROM users
             WHERE username = ?
             LIMIT 1`,
            [username.trim()]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const user = users[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        req.session.user = {
            user_id: user.user_id,
            full_name: user.full_name,
            username: user.username,
            role: user.role
        };

        res.json({
            success: true,
            message: "Login successful.",
            user: req.session.user
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to login."
        });
    }
});

// ==========================================
// LOGOUT
// ==========================================

app.post("/api/logout", (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Unable to logout."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

// ==========================================
// SYSTEM SETTINGS
// ==========================================

app.get("/api/system-settings", requireLogin, async (req, res) => {
    try {
        const [rows] = await database.query(
            "SELECT * FROM system_information WHERE id = 1"
        );

        res.json({
            success: true,
            settings: rows[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load system settings."
        });
    }
});

app.put("/api/system-settings", requireBoss, async (req, res) => {
    try {
        const {
            system_name,
            system_version,
            system_description,
            business_name,
            business_phone,
            business_email,
            business_address
        } = req.body;

        if (
            !validText(system_name, 255) ||
            !validText(system_version, 50) ||
            typeof system_description !== "string" ||
            system_description.length > 5000 ||
            !validText(business_name, 255) ||
            typeof business_phone !== "string" ||
            typeof business_email !== "string" ||
            typeof business_address !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid system information."
            });
        }

        await database.query(`
            UPDATE system_information
            SET
                system_name = ?,
                system_version = ?,
                system_description = ?,
                business_name = ?,
                business_phone = ?,
                business_email = ?,
                business_address = ?
            WHERE id = 1
        `, [
            system_name.trim(),
            system_version.trim(),
            system_description.trim(),
            business_name.trim(),
            business_phone.trim(),
            business_email.trim(),
            business_address.trim()
        ]);

        res.json({
            success: true,
            message: "System information updated successfully."
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to update system information."
        });
    }
});

// ==========================================
// OPENING BALANCES
// ==========================================

app.get("/api/accounts/opening-balances", requireLogin, async (req, res) => {
    try {
        const [accounts] = await database.query(`
            SELECT currency, opening_balance, current_balance,
                   opening_balance_set
            FROM currency_accounts
            ORDER BY currency
        `);

        res.json({
            success: true,
            accounts
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load opening balances."
        });
    }
});

app.post("/api/accounts/opening-balances", requireBoss, async (req, res) => {
    const { USD, LRD } = req.body;

    if (
        USD === undefined ||
        LRD === undefined ||
        !Number.isFinite(Number(USD)) ||
        !Number.isFinite(Number(LRD)) ||
        Number(USD) < 0 ||
        Number(LRD) < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter valid opening balances."
        });
    }

    let connection;

    try {
        connection = await database.getConnection();

        await connection.beginTransaction();

        const [accounts] = await connection.query(`
            SELECT currency, opening_balance_set
            FROM currency_accounts
            FOR UPDATE
        `);

        if (accounts.length !== 2) {
            throw new Error("USD and LRD accounts must exist.");
        }

        if (accounts.some(account =>
            Number(account.opening_balance_set) === 1
        )) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Opening balances have already been set."
            });
        }

        await connection.query(`
            UPDATE currency_accounts
            SET opening_balance = ?,
                current_balance = ?,
                opening_balance_set = 1
            WHERE currency = 'USD'
        `, [money(USD), money(USD)]);

        await connection.query(`
            UPDATE currency_accounts
            SET opening_balance = ?,
                current_balance = ?,
                opening_balance_set = 1
            WHERE currency = 'LRD'
        `, [money(LRD), money(LRD)]);

        await connection.commit();

        res.json({
            success: true,
            message: "Opening balances saved successfully."
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Opening balances error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to save opening balances."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// ==========================================
// ACCOUNTANT: MONEY RECEIVED
// ==========================================

app.post(
    "/api/accountant/money-received",
    requireAccountant,
    async (req, res) => {
        try {
            const {
                amount,
                currency,
                customer_name,
                description,
                payment_method,
                reference_number
            } = req.body;

            if (!validAmount(amount) || !validCurrency(currency)) {
                return res.status(400).json({
                    success: false,
                    message: "Enter a valid amount and currency."
                });
            }

            if (!validText(description, 1000)) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a description."
                });
            }

            const [result] = await database.query(`
                INSERT INTO transactions (
                    transaction_type,
                    amount,
                    currency,
                    customer_name,
                    description,
                    payment_method,
                    reference_number,
                    recorded_by,
                    transaction_date,
                    approval_status
                )
                VALUES (
                    'INCOME', ?, ?, ?, ?, ?, ?, ?, NOW(), 'PENDING'
                )
            `, [
                money(amount),
                currency,
                customer_name || null,
                description.trim(),
                payment_method || null,
                reference_number || null,
                getUserId(req)
            ]);

            res.json({
                success: true,
                message: "Money received submitted for Boss approval.",
                transaction_id: result.insertId,
                approval_status: "PENDING"
            });

        } catch (error) {
            console.error("Money received error:", error);

            res.status(500).json({
                success: false,
                message: "Unable to record money received."
            });
        }
    }
);

// ==========================================
// ACCOUNTANT: MONEY USED
// ==========================================

app.post("/api/accountant/money-used", requireAccountant, async (req, res) => {
    try {
        const {
            amount,
            currency,
            purpose,
            recipient_name
        } = req.body;

        if (!validAmount(amount) || !validCurrency(currency)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid amount and currency."
            });
        }

        if (!validText(purpose, 1000)) {
            return res.status(400).json({
                success: false,
                message: "Please provide the purpose."
            });
        }

        const [result] = await database.query(`
            INSERT INTO money_requests (
                requested_by,
                amount,
                currency,
                purpose,
                recipient_name,
                status,
                requested_at
            )
            VALUES (?, ?, ?, ?, ?, 'PENDING', NOW())
        `, [
            getUserId(req),
            money(amount),
            currency,
            purpose.trim(),
            recipient_name || null
        ]);

        res.json({
            success: true,
            message: "Money request submitted successfully.",
            request_id: result.insertId
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to submit money request."
        });
    }
});

// ==========================================
// ACCOUNTANT: VIEW OWN RECORDS
// ==========================================

app.get("/api/accountant/records", requireAccountant, async (req, res) => {
    try {
        const [received] = await database.query(`
            SELECT *
            FROM transactions
            WHERE recorded_by = ?
              AND transaction_type = 'INCOME'
            ORDER BY transaction_date DESC
        `, [getUserId(req)]);

        const [used] = await database.query(`
            SELECT *
            FROM money_requests
            WHERE requested_by = ?
            ORDER BY requested_at DESC
        `, [getUserId(req)]);

        res.json({
            success: true,
            received,
            used
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load your records."
        });
    }
});

// ==========================================
// BOSS: VIEW APPROVALS
// ==========================================

app.get("/api/boss/approvals", requireBoss, async (req, res) => {
    try {
        const [income] = await database.query(`
            SELECT
                t.*,
                u.full_name AS recorded_by_name
            FROM transactions t
            LEFT JOIN users u ON t.recorded_by = u.user_id
            WHERE t.transaction_type = 'INCOME'
              AND t.approval_status = 'PENDING'
              AND (t.is_reversed = 0 OR t.is_reversed IS NULL)
            ORDER BY t.transaction_date DESC
        `);

        const [expenses] = await database.query(`
            SELECT
                r.*,
                u.full_name AS requested_by_name
            FROM money_requests r
            LEFT JOIN users u ON r.requested_by = u.user_id
            WHERE r.status = 'PENDING'
            ORDER BY r.requested_at DESC
        `);

        res.json({
            success: true,
            income,
            expenses
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load approvals."
        });
    }
});

// ==========================================
// BOSS: APPROVE OR REJECT INCOME
// ==========================================

app.post("/api/boss/income/:id/review", requireBoss, async (req, res) => {
    const connection = await database.getConnection();

    try {
        const transactionId = Number(req.params.id);
        const { decision, review_note } = req.body;

        if (
            !Number.isSafeInteger(transactionId) ||
            transactionId <= 0 ||
            !["APPROVED", "REJECTED"].includes(decision)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid review request."
            });
        }

        await connection.beginTransaction();

        const [rows] = await connection.query(`
            SELECT *
            FROM transactions
            WHERE transaction_id = ?
              AND transaction_type = 'INCOME'
            FOR UPDATE
        `, [transactionId]);

        if (rows.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Income record not found."
            });
        }

        const transaction = rows[0];

        if (transaction.approval_status !== "PENDING") {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "This record has already been reviewed."
            });
        }

        await connection.query(`
            UPDATE transactions
            SET approval_status = ?,
                reviewed_by = ?,
                review_note = ?,
                reviewed_at = NOW()
            WHERE transaction_id = ?
        `, [
            decision,
            getUserId(req),
            typeof review_note === "string" ? review_note.trim() : null,
            transactionId
        ]);

        if (decision === "APPROVED") {
            const [balanceResult] = await connection.query(`
                UPDATE currency_accounts
                SET current_balance = current_balance + ?
                WHERE currency = ?
            `, [transaction.amount, transaction.currency]);

            if (balanceResult.affectedRows !== 1) {
                throw new Error("Currency account was not found.");
            }
        }

        await connection.commit();

        res.json({
            success: true,
            message: `Income record ${decision.toLowerCase()} successfully.`
        });

    } catch (error) {
        await connection.rollback();
        console.error("Income review error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to review income record."
        });

    } finally {
        connection.release();
    }
});

// ==========================================
// BOSS: APPROVE OR REJECT EXPENSE
// ==========================================

app.post("/api/boss/expenses/:id/review", requireBoss, async (req, res) => {
    const connection = await database.getConnection();

    try {
        const requestId = Number(req.params.id);
        const { decision, review_note } = req.body;

        if (
            !Number.isSafeInteger(requestId) ||
            requestId <= 0 ||
            !["APPROVED", "REJECTED"].includes(decision)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid review request."
            });
        }

        await connection.beginTransaction();

        const [rows] = await connection.query(`
            SELECT *
            FROM money_requests
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        if (rows.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Money request not found."
            });
        }

        const request = rows[0];

        if (request.status !== "PENDING") {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "This request has already been reviewed."
            });
        }

        if (decision === "APPROVED") {
            const [accounts] = await connection.query(`
                SELECT current_balance
                FROM currency_accounts
                WHERE currency = ?
                FOR UPDATE
            `, [request.currency]);

            if (
                accounts.length === 0 ||
                Number(accounts[0].current_balance) < Number(request.amount)
            ) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Insufficient balance."
                });
            }

            await connection.query(`
                UPDATE currency_accounts
                SET current_balance = current_balance - ?
                WHERE currency = ?
            `, [request.amount, request.currency]);

            await connection.query(`
                INSERT INTO transactions (
                    transaction_type,
                    amount,
                    currency,
                    customer_name,
                    description,
                    recorded_by,
                    transaction_date,
                    approval_status
                )
                VALUES (
                    'APPROVED_EXPENSE', ?, ?, ?, ?, ?, NOW(), 'APPROVED'
                )
            `, [
                request.amount,
                request.currency,
                request.recipient_name || null,
                request.purpose,
                request.requested_by
            ]);
        }

        await connection.query(`
            UPDATE money_requests
            SET status = ?,
                reviewed_by = ?,
                review_note = ?,
                reviewed_at = NOW()
            WHERE request_id = ?
        `, [
            decision,
            getUserId(req),
            typeof review_note === "string" ? review_note.trim() : null,
            requestId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: `Money request ${decision.toLowerCase()} successfully.`
        });

    } catch (error) {
        await connection.rollback();
        console.error("Expense review error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to review money request."
        });

    } finally {
        connection.release();
    }
});

// ==========================================
// BOSS: ALL TRANSACTIONS
// ==========================================

app.get("/api/boss/transactions", requireBoss, async (req, res) => {
    try {
        const [transactions] = await database.query(`
            SELECT
                t.*,
                u.full_name AS recorded_by_name
            FROM transactions t
            LEFT JOIN users u ON t.recorded_by = u.user_id
            WHERE (t.is_reversed = 0 OR t.is_reversed IS NULL)
            ORDER BY t.transaction_date DESC
        `);

        const [requests] = await database.query(`
            SELECT
                r.*,
                u.full_name AS requested_by_name
            FROM money_requests r
            LEFT JOIN users u ON r.requested_by = u.user_id
            ORDER BY r.requested_at DESC
        `);

        res.json({
            success: true,
            transactions,
            requests
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load transactions."
        });
    }
});

// ==========================================
// DASHBOARD SUMMARY
// ==========================================

app.get("/api/dashboard/summary", requireLogin, async (req, res) => {
    try {
        const [accounts] = await database.query(`
            SELECT currency, opening_balance, current_balance
            FROM currency_accounts
            ORDER BY currency
        `);

        const [pending] = await database.query(`
            SELECT COUNT(*) AS total
            FROM money_requests
            WHERE status = 'PENDING'
        `);

        let pendingIncome = 0;

        if (req.session.user.role === "BOSS") {
            const [income] = await database.query(`
                SELECT COUNT(*) AS total
                FROM transactions
                WHERE transaction_type = 'INCOME'
                  AND approval_status = 'PENDING'
                  AND (is_reversed = 0 OR is_reversed IS NULL)
            `);

            pendingIncome = Number(income[0].total);
        }

        res.json({
            success: true,
            accounts,
            pending_requests: Number(pending[0].total) + pendingIncome
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to load dashboard summary."
        });
    }
});

// ==========================================
// BOSS: FINANCIAL REPORTS
// ==========================================

app.get("/api/boss/reports", requireBoss, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        if (!startDate || !endDate) {
            return res.status(400).json({
                success: false,
                message: "Select a reporting period."
            });
        }

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
            startDate > endDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid reporting dates."
            });
        }

        const [reports] = await database.query(`
            SELECT
                currency,
                transaction_type,
                SUM(amount) AS total_amount,
                COUNT(*) AS transaction_count
            FROM transactions
            WHERE DATE(transaction_date) BETWEEN ? AND ?
              AND approval_status = 'APPROVED'
              AND (is_reversed = 0 OR is_reversed IS NULL)
            GROUP BY currency, transaction_type
            ORDER BY currency, transaction_type
        `, [startDate, endDate]);

        res.json({
            success: true,
            startDate,
            endDate,
            reports
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Unable to generate financial report."
        });
    }
});

// ==========================================
// BOSS: PDF REPORT DOWNLOAD
// ==========================================

app.get("/api/boss/reports/pdf", requireBoss, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        if (
            !startDate ||
            !endDate ||
            !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
            startDate > endDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Please select valid reporting dates."
            });
        }

        // GET CURRENT USD AND LRD ACCOUNT BALANCES
        const [accounts] = await database.query(`
            SELECT
                currency,
                opening_balance,
                current_balance
            FROM currency_accounts
            WHERE currency IN ('USD', 'LRD')
            ORDER BY currency
        `);

        // GET APPROVED TRANSACTIONS FOR SELECTED PERIOD
        const [reports] = await database.query(`
            SELECT
                currency,
                transaction_type,
                SUM(amount) AS total_amount,
                COUNT(*) AS transaction_count
            FROM transactions
            WHERE DATE(transaction_date) BETWEEN ? AND ?
              AND approval_status = 'APPROVED'
              AND (is_reversed = 0 OR is_reversed IS NULL)
            GROUP BY currency, transaction_type
            ORDER BY currency, transaction_type
        `, [startDate, endDate]);

        // GENERATE PDF WITH ACCOUNT BALANCES
        await generatePDF(
            res,
            reports,
            accounts,
            startDate,
            endDate
        );

    } catch (error) {
        console.error("PDF report error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                message: "Unable to generate PDF report."
            });
        }
    }
});


// ==========================================
// BOSS: EXCEL REPORT DOWNLOAD
// ==========================================

app.get("/api/boss/reports/excel", requireBoss, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        if (
            !startDate ||
            !endDate ||
            !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
            startDate > endDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Please select valid reporting dates."
            });
        }

        // GET CURRENT USD AND LRD ACCOUNT BALANCES
        const [accounts] = await database.query(`
            SELECT
                currency,
                opening_balance,
                current_balance
            FROM currency_accounts
            WHERE currency IN ('USD', 'LRD')
            ORDER BY currency
        `);

        // GET APPROVED TRANSACTIONS FOR SELECTED PERIOD
        const [reports] = await database.query(`
            SELECT
                currency,
                transaction_type,
                SUM(amount) AS total_amount,
                COUNT(*) AS transaction_count
            FROM transactions
            WHERE DATE(transaction_date) BETWEEN ? AND ?
              AND approval_status = 'APPROVED'
              AND (is_reversed = 0 OR is_reversed IS NULL)
            GROUP BY currency, transaction_type
            ORDER BY currency, transaction_type
        `, [startDate, endDate]);

        // GENERATE EXCEL WITH ACCOUNT BALANCES
        await generateExcel(
            res,
            reports,
            accounts,
            startDate,
            endDate
        );

    } catch (error) {
        console.error("Excel report error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                message: "Unable to generate Excel report."
            });
        }
    }
});

// ==========================================
// BOSS: EXCEL REPORT DOWNLOAD
// ==========================================

app.get("/api/boss/reports/excel", requireBoss, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        if (
            !startDate ||
            !endDate ||
            !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
            startDate > endDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Please select valid reporting dates."
            });
        }

        const [reports] = await database.query(`
            SELECT
                currency,
                transaction_type,
                SUM(amount) AS total_amount,
                COUNT(*) AS transaction_count
            FROM transactions
            WHERE DATE(transaction_date) BETWEEN ? AND ?
              AND approval_status = 'APPROVED'
              AND (is_reversed = 0 OR is_reversed IS NULL)
            GROUP BY currency, transaction_type
            ORDER BY currency, transaction_type
        `, [startDate, endDate]);

        await generateExcel(res, reports, startDate, endDate);

    } catch (error) {
        console.error("Excel report error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                message: "Unable to generate Excel report."
            });
        }
    }
});

// ==========================================
// SERVER START
// ==========================================

async function startServer() {
    try {
        const connected = await connectDatabase();

        if (!connected) {
            throw new Error("Unable to connect to MySQL.");
        }

        await initializeSystemInformation();

        app.listen(PORT, () => {
            console.log("--------------------------------------");
            console.log("GABRIELYN D.T. FINANCIAL SYSTEM");
            console.log(`Server running at http://localhost:${PORT}`);
            console.log("Frontend: Connected");
            console.log("Database: Connected");
            console.log("Authentication: Ready");
            console.log("--------------------------------------");
        });

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}

startServer();