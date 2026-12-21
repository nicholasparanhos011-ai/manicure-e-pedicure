import "dotenv/config";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pg from "pg";
import { getAppointmentValidationError } from "./appointment-rules.js";
import { getReviewValidationError } from "./review-rules.js";

const { Pool } = pg;
const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const sessionCookie = "cantinho_session";
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const passwordLength = 64;
const usernamePattern = /^[a-zA-Z0-9._-]{3,30}$/;
const adminUsername = (process.env.ADMIN_USERNAME || "").trim().toLowerCase();
const scryptAsync = promisify(scrypt);
const dummySalt = Buffer.alloc(16, 1);
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000
});

app.set("trust proxy", isProduction ? 1 : false);
app.use(helmet({
    strictTransportSecurity: isProduction ? undefined : false
}));
app.use(express.json({ limit: "10kb" }));
app.use("/api/auth", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." });
    }
});

const appointmentLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).json({ error: "Muitos pedidos de agendamento. Aguarde alguns minutos e tente novamente." });
    }
});

const reviewLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).json({ error: "Muitas tentativas de avaliação. Aguarde alguns minutos e tente novamente." });
    }
});

function hashToken(token) {
    return createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password, salt) {
    return scryptAsync(password, salt, passwordLength, {
        N: 32768,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024
    });
}

function readSessionToken(req) {
    const cookieHeader = req.get("cookie") || "";
    for (const part of cookieHeader.split(";")) {
        const [name, ...valueParts] = part.trim().split("=");
        if (name === sessionCookie) {
            return valueParts.join("=");
        }
    }
    return "";
}

function setSessionCookie(res, token) {
    res.cookie(sessionCookie, token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict",
        path: "/",
        maxAge: sessionLifetimeMs
    });
}

function clearSessionCookie(res) {
    res.clearCookie(sessionCookie, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict",
        path: "/"
    });
}

function isSameOriginRequest(req) {
    if (req.get("sec-fetch-site") === "cross-site") {
        return false;
    }

    const origin = req.get("origin");
    if (!origin) {
        return true;
    }

    try {
        return new URL(origin).origin === `${req.protocol}://${req.get("host")}`;
    } catch {
        return false;
    }
}

function rejectCrossOrigin(req, res) {
    if (isSameOriginRequest(req)) {
        return false;
    }
    res.status(403).json({ error: "Solicitação não permitida." });
    return true;
}

function safeReturnPath(value) {
    if (typeof value !== "string") {
        return "/";
    }

    try {
        const target = new URL(value, "http://cantinho.local");
        const allowedPaths = new Set([
            "/",
            "/index.html",
            "/agendamento.html",
            "/avaliacao.html",
            "/recompensas.html",
            "/admin.html"
        ]);
        if (target.origin !== "http://cantinho.local" || !allowedPaths.has(target.pathname)) {
            return "/";
        }
        return `${target.pathname}${target.search}${target.hash}`;
    } catch {
        return "/";
    }
}

async function findAuthenticatedUser(req) {
    const token = readSessionToken(req);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
        return null;
    }

    const result = await pool.query(
        `SELECT users.id, users.username
         FROM site_sessions AS sessions
         JOIN site_users AS users ON users.id = sessions.user_id
         WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()`,
        [hashToken(token)]
    );
    return result.rows[0] || null;
}

async function requireAuthentication(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    const user = await findAuthenticatedUser(req);
    if (!user) {
        return res.redirect(`/login.html?next=${encodeURIComponent(req.originalUrl)}`);
    }
    req.user = user;
    next();
}

function isAdminUser(user) {
    return Boolean(adminUsername && user.username.toLowerCase() === adminUsername);
}

async function requireApiAuthentication(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    const user = await findAuthenticatedUser(req);
    if (!user) {
        return res.status(401).json({ error: "Sua sessão expirou. Entre novamente." });
    }
    req.user = user;
    next();
}

async function requireAdminPage(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    const user = await findAuthenticatedUser(req);
    if (!user) {
        return res.redirect(`/login.html?next=${encodeURIComponent(req.originalUrl)}`);
    }
    if (!isAdminUser(user)) {
        return res.status(403).send("Esta página é exclusiva da administração.");
    }
    req.user = user;
    next();
}

async function requireApiAdmin(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    const user = await findAuthenticatedUser(req);
    if (!user) {
        return res.status(401).json({ error: "Sua sessão expirou. Entre novamente." });
    }
    if (!isAdminUser(user)) {
        return res.status(403).json({ error: "Apenas a administração pode fazer isso." });
    }
    req.user = user;
    next();
}

function validateCredentials(username, password) {
    if (typeof username !== "string" || !usernamePattern.test(username.trim())) {
        return "O nome de usuário deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.";
    }
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
        return "A senha deve ter entre 12 e 128 caracteres.";
    }
    return "";
}

async function initializeDatabase() {
    if (!process.env.DATABASE_URL) {
        throw new Error("Configure DATABASE_URL antes de iniciar o servidor.");
    }

    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_users (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            username VARCHAR(30) NOT NULL,
            username_normalized VARCHAR(30) NOT NULL UNIQUE,
            password_salt BYTEA NOT NULL,
            password_hash BYTEA NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_sessions (
            token_hash CHAR(64) PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS site_sessions_user_id_idx ON site_sessions(user_id)");
    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_appointments (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
            request_type VARCHAR(24) NOT NULL DEFAULT 'scheduled',
            model VARCHAR(64),
            appointment_date DATE,
            appointment_time TIME,
            status VARCHAR(16) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'completed', 'cancelled')),
            is_reward_visit BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            completed_at TIMESTAMPTZ,
            completed_by_user_id BIGINT REFERENCES site_users(id) ON DELETE SET NULL,
            CONSTRAINT site_appointments_request_details_check CHECK (
                (request_type = 'scheduled' AND model IS NOT NULL AND appointment_date IS NOT NULL AND appointment_time IS NOT NULL)
                OR (request_type = 'whatsapp' AND model IS NULL AND appointment_date IS NULL AND appointment_time IS NULL)
            )
        )
    `);
    await pool.query("ALTER TABLE site_appointments ALTER COLUMN model DROP NOT NULL");
    await pool.query("ALTER TABLE site_appointments ALTER COLUMN appointment_date DROP NOT NULL");
    await pool.query("ALTER TABLE site_appointments ALTER COLUMN appointment_time DROP NOT NULL");
    await pool.query("ALTER TABLE site_appointments ADD COLUMN IF NOT EXISTS request_type VARCHAR(24) NOT NULL DEFAULT 'scheduled'");
    await pool.query(`
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM pg_constraint
                WHERE conrelid = 'site_appointments'::regclass
                  AND conname = 'site_appointments_request_details_check'
            ) THEN
                ALTER TABLE site_appointments
                ADD CONSTRAINT site_appointments_request_details_check CHECK (
                    (request_type = 'scheduled' AND model IS NOT NULL AND appointment_date IS NOT NULL AND appointment_time IS NOT NULL)
                    OR (request_type = 'whatsapp' AND model IS NULL AND appointment_date IS NULL AND appointment_time IS NULL)
                );
            END IF;
        END;
        $$;
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS site_appointments_user_date_idx ON site_appointments(user_id, appointment_date DESC)");
    await pool.query("CREATE INDEX IF NOT EXISTS site_appointments_status_date_idx ON site_appointments(status, appointment_date)");
    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_reviews (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            user_id BIGINT NOT NULL UNIQUE REFERENCES site_users(id) ON DELETE CASCADE,
            rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
            comment VARCHAR(1000) NOT NULL CHECK (length(trim(comment)) BETWEEN 3 AND 1000),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS site_reviews_updated_at_idx ON site_reviews(updated_at DESC)");
    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_manual_points (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
            awarded_by_user_id BIGINT REFERENCES site_users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS site_manual_points_user_id_idx ON site_manual_points(user_id)");
    await pool.query(`
        CREATE TABLE IF NOT EXISTS site_rewards (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
            earned_from_appointment_id BIGINT UNIQUE
                REFERENCES site_appointments(id) ON DELETE CASCADE,
            earned_from_manual_point_id BIGINT UNIQUE
                REFERENCES site_manual_points(id) ON DELETE CASCADE,
            earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            redeemed_at TIMESTAMPTZ,
            redeemed_by_user_id BIGINT REFERENCES site_users(id) ON DELETE SET NULL,
            redeemed_on_appointment_id BIGINT UNIQUE
                REFERENCES site_appointments(id) ON DELETE SET NULL,
            CONSTRAINT site_rewards_single_source_check CHECK (
                (earned_from_appointment_id IS NOT NULL AND earned_from_manual_point_id IS NULL)
                OR (earned_from_appointment_id IS NULL AND earned_from_manual_point_id IS NOT NULL)
            )
        )
    `);
    await pool.query("ALTER TABLE site_rewards ALTER COLUMN earned_from_appointment_id DROP NOT NULL");
    await pool.query(`
        ALTER TABLE site_rewards
        ADD COLUMN IF NOT EXISTS earned_from_manual_point_id BIGINT UNIQUE
            REFERENCES site_manual_points(id) ON DELETE CASCADE
    `);
    await pool.query(`
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM pg_constraint
                WHERE conrelid = 'site_rewards'::regclass
                  AND conname = 'site_rewards_single_source_check'
            ) THEN
                ALTER TABLE site_rewards
                ADD CONSTRAINT site_rewards_single_source_check CHECK (
                    (earned_from_appointment_id IS NOT NULL AND earned_from_manual_point_id IS NULL)
                    OR (earned_from_appointment_id IS NULL AND earned_from_manual_point_id IS NOT NULL)
                );
            END IF;
        END;
        $$;
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS site_rewards_user_redeemed_idx ON site_rewards(user_id, redeemed_at)");
    await pool.query("DELETE FROM site_sessions WHERE expires_at <= NOW()");
}

app.post("/api/auth/register", authLimiter, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = body.password;
    const validationError = validateCredentials(username, password);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const salt = randomBytes(16);
    const passwordHash = await hashPassword(password, salt);
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        const userResult = await client.query(
            `INSERT INTO site_users (username, username_normalized, password_salt, password_hash)
             VALUES ($1, $2, $3, $4)
             RETURNING id, username`,
            [username, username.toLowerCase(), salt, passwordHash]
        );
        const token = randomBytes(32).toString("base64url");
        const expiresAt = new Date(Date.now() + sessionLifetimeMs);
        await client.query(
            "INSERT INTO site_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
            [hashToken(token), userResult.rows[0].id, expiresAt]
        );
        await client.query("COMMIT");
        setSessionCookie(res, token);
        res.status(201).json({ username: userResult.rows[0].username });
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Falha ao desfazer cadastro:", rollbackError.message);
        }
        if (error.code === "23505") {
            return res.status(409).json({ error: "Esse nome de usuário já está em uso." });
        }
        throw error;
    } finally {
        client.release();
    }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = body.password;
    if (typeof password !== "string" || password.length === 0 || password.length > 128) {
        return res.status(400).json({ error: "Informe o nome de usuário e a senha." });
    }

    const result = usernamePattern.test(username)
        ? await pool.query(
            "SELECT id, username, password_salt, password_hash FROM site_users WHERE username_normalized = $1",
            [username.toLowerCase()]
        )
        : { rows: [] };
    const user = result.rows[0];
    const passwordHash = await hashPassword(password, user?.password_salt || dummySalt);
    const passwordMatches = Boolean(
        user && timingSafeEqual(passwordHash, user.password_hash)
    );

    if (!passwordMatches) {
        return res.status(401).json({ error: "Nome de usuário ou senha incorretos." });
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + sessionLifetimeMs);
    await pool.query(
        "INSERT INTO site_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
        [hashToken(token), user.id, expiresAt]
    );
    setSessionCookie(res, token);
    res.json({ username: user.username });
});

app.get("/api/auth/me", async (req, res) => {
    const user = await findAuthenticatedUser(req);
    if (!user) {
        return res.sendStatus(401);
    }
    res.json({ username: user.username, isAdmin: isAdminUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const token = readSessionToken(req);
    if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
        pool.query("DELETE FROM site_sessions WHERE token_hash = $1", [hashToken(token)])
            .then(() => {
                clearSessionCookie(res);
                res.redirect(303, "/login.html");
            })
            .catch((error) => {
                console.error("Falha ao encerrar sessão:", error.message);
                res.status(500).send("Não foi possível encerrar a sessão. Tente novamente.");
            });
        return;
    }

    clearSessionCookie(res);
    res.redirect(303, "/login.html");
});

app.post("/api/appointments", appointmentLimiter, requireApiAuthentication, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const appointment = {
        model: body.model,
        date: body.date,
        time: body.time
    };
    const validationError = getAppointmentValidationError(appointment);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const result = await pool.query(
        `INSERT INTO site_appointments (user_id, model, appointment_date, appointment_time)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [req.user.id, appointment.model, appointment.date, appointment.time]
    );
    res.status(201).json({ id: result.rows[0].id, username: req.user.username });
});

app.post("/api/appointments/whatsapp", appointmentLimiter, requireApiAuthentication, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const result = await pool.query(
        `INSERT INTO site_appointments (user_id, request_type)
         VALUES ($1, 'whatsapp')
         RETURNING id`,
        [req.user.id]
    );
    res.status(201).json({ id: result.rows[0].id });
});

app.get("/api/appointments", requireApiAuthentication, async (req, res) => {
    const [appointmentsResult, progressResult] = await Promise.all([
        pool.query(
            `SELECT id, request_type, model, appointment_date, appointment_time, status, is_reward_visit, created_at
             FROM site_appointments
             WHERE user_id = $1
             ORDER BY appointment_date DESC NULLS FIRST, appointment_time DESC NULLS FIRST, id DESC`,
            [req.user.id]
        ),
        pool.query(
            `SELECT
                (
                    (SELECT COUNT(*)::int
                     FROM site_appointments
                     WHERE user_id = $1 AND status = 'completed' AND is_reward_visit = FALSE)
                    +
                    (SELECT COUNT(*)::int
                     FROM site_manual_points
                     WHERE user_id = $1)
                ) AS completed_count,
                (SELECT COUNT(*)::int FROM site_rewards WHERE user_id = $1 AND redeemed_at IS NULL) AS rewards_available
             `,
            [req.user.id]
        )
    ]);

    const completedCount = progressResult.rows[0].completed_count;
    res.json({
        appointments: appointmentsResult.rows,
        loyalty: {
            completedCount,
            points: completedCount % 10,
            pointsToNextReward: 10 - (completedCount % 10),
            rewardsAvailable: progressResult.rows[0].rewards_available
        }
    });
});

app.get("/api/review", requireApiAuthentication, async (req, res) => {
    const result = await pool.query(
        "SELECT rating, comment FROM site_reviews WHERE user_id = $1",
        [req.user.id]
    );
    res.json({ review: result.rows[0] || null });
});

app.post("/api/review", reviewLimiter, requireApiAuthentication, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const rating = body.rating;
    const comment = body.comment;
    const validationError = getReviewValidationError(rating, comment);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const result = await pool.query(
        `INSERT INTO site_reviews (user_id, rating, comment)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE
         SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = NOW()
         RETURNING rating, comment, created_at, updated_at`,
        [req.user.id, rating, comment.trim()]
    );
    res.json({ review: result.rows[0] });
});

app.get("/api/admin/appointments", requireApiAdmin, async (_req, res) => {
    const [appointmentsResult, customersResult, reviewsResult] = await Promise.all([
        pool.query(
            `SELECT appointments.id, appointments.user_id, users.username, appointments.request_type, appointments.model,
                    appointments.appointment_date, appointments.appointment_time, appointments.status,
                    appointments.is_reward_visit, appointments.created_at
             FROM site_appointments AS appointments
             JOIN site_users AS users ON users.id = appointments.user_id
             WHERE appointments.status = 'pending'
             ORDER BY
                appointments.appointment_date ASC NULLS LAST,
                appointments.appointment_time ASC NULLS LAST,
                appointments.created_at DESC,
                appointments.id ASC`
        ),
        pool.query(
            `SELECT users.id, users.username, users.created_at,
                    (COALESCE(appointments.completed_count, 0)
                        + COALESCE(manual_points.point_count, 0))::int AS completed_count,
                    COALESCE(rewards.available_count, 0)::int AS rewards_available
             FROM site_users AS users
             LEFT JOIN (
                SELECT user_id, COUNT(*)::int AS completed_count
                FROM site_appointments
                WHERE status = 'completed' AND is_reward_visit = FALSE
                GROUP BY user_id
             ) AS appointments ON appointments.user_id = users.id
             LEFT JOIN (
                SELECT user_id, COUNT(*)::int AS point_count
                FROM site_manual_points
                GROUP BY user_id
             ) AS manual_points ON manual_points.user_id = users.id
             LEFT JOIN (
                SELECT user_id, COUNT(*)::int AS available_count
                FROM site_rewards
                WHERE redeemed_at IS NULL
                GROUP BY user_id
             ) AS rewards ON rewards.user_id = users.id
             ORDER BY users.username_normalized`
        ),
        pool.query(
            `SELECT reviews.rating, reviews.comment, reviews.updated_at, users.username
             FROM site_reviews AS reviews
             JOIN site_users AS users ON users.id = reviews.user_id
             ORDER BY reviews.updated_at DESC, reviews.id DESC`
        )
    ]);

    res.json({
        appointments: appointmentsResult.rows,
        customers: customersResult.rows,
        reviews: reviewsResult.rows
    });
});

app.patch("/api/admin/appointments/:id", requireApiAdmin, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const appointmentId = req.params.id;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const nextStatus = body.status;
    const useReward = body.useReward === true;
    if (!/^[1-9]\d*$/.test(appointmentId) || !["completed", "cancelled"].includes(nextStatus)) {
        return res.status(400).json({ error: "Ação de agendamento inválida." });
    }
    if (useReward && nextStatus !== "completed") {
        return res.status(400).json({ error: "A cortesia só pode ser usada ao concluir um atendimento." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const appointmentResult = await client.query(
            "SELECT id, user_id, model, status FROM site_appointments WHERE id = $1 FOR UPDATE",
            [appointmentId]
        );
        const appointment = appointmentResult.rows[0];
        if (!appointment) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Agendamento não encontrado." });
        }
        if (appointment.status !== "pending") {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Este agendamento já foi atualizado." });
        }

        await client.query(
            "SELECT id FROM site_users WHERE id = $1 FOR UPDATE",
            [appointment.user_id]
        );

        if (useReward && appointment.model !== "mao-e-pe") {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "A cortesia cobre o serviço de mão e pé juntos." });
        }

        let rewardEarned = false;
        if (useReward) {
            const rewardResult = await client.query(
                `SELECT id
                 FROM site_rewards
                 WHERE user_id = $1 AND redeemed_at IS NULL
                 ORDER BY earned_at, id
                 FOR UPDATE`,
                [appointment.user_id]
            );
            const reward = rewardResult.rows[0];
            if (!reward) {
                await client.query("ROLLBACK");
                return res.status(409).json({ error: "Essa pessoa ainda não tem uma cortesia disponível." });
            }
            await client.query(
                `UPDATE site_rewards
                 SET redeemed_at = NOW(), redeemed_by_user_id = $1::bigint, redeemed_on_appointment_id = $2
                 WHERE id = $3`,
                [req.user.id, appointment.id, reward.id]
            );
        }

        await client.query(
            `UPDATE site_appointments
             SET status = $1,
                 is_reward_visit = $2,
                 completed_at = CASE WHEN $5 THEN NOW() ELSE NULL END,
                 completed_by_user_id = CASE WHEN $5 THEN $3::bigint ELSE NULL END
             WHERE id = $4`,
            [nextStatus, useReward, req.user.id, appointment.id, nextStatus === "completed"]
        );

        let completedCount = 0;
        if (nextStatus === "completed" && !useReward) {
            const countResult = await client.query(
                `SELECT
                    (
                        (SELECT COUNT(*)::int
                         FROM site_appointments
                         WHERE user_id = $1 AND status = 'completed' AND is_reward_visit = FALSE)
                        +
                        (SELECT COUNT(*)::int
                         FROM site_manual_points
                         WHERE user_id = $1)
                    ) AS completed_count`,
                [appointment.user_id]
            );
            completedCount = countResult.rows[0].completed_count;
            if (completedCount % 10 === 0) {
                await client.query(
                    `INSERT INTO site_rewards (user_id, earned_from_appointment_id)
                     VALUES ($1, $2)
                     ON CONFLICT (earned_from_appointment_id) DO NOTHING`,
                    [appointment.user_id, appointment.id]
                );
                rewardEarned = true;
            }
        }

        await client.query("COMMIT");
        res.json({
            status: nextStatus,
            isRewardVisit: useReward,
            completedCount,
            rewardEarned
        });
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Falha ao desfazer atualização do agendamento:", rollbackError.message);
        }
        throw error;
    } finally {
        client.release();
    }
});

app.post("/api/admin/customers/:id/points", requireApiAdmin, async (req, res) => {
    if (rejectCrossOrigin(req, res)) {
        return;
    }

    const userId = req.params.id;
    if (!/^[1-9]\d*$/.test(userId)) {
        return res.status(400).json({ error: "Conta inválida." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const userResult = await client.query(
            "SELECT id FROM site_users WHERE id = $1 FOR UPDATE",
            [userId]
        );
        if (!userResult.rows[0]) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Conta não encontrada." });
        }

        const pointResult = await client.query(
            `INSERT INTO site_manual_points (user_id, awarded_by_user_id)
             VALUES ($1, $2)
             RETURNING id`,
            [userId, req.user.id]
        );
        const countResult = await client.query(
            `SELECT
                (
                    (SELECT COUNT(*)::int
                     FROM site_appointments
                     WHERE user_id = $1 AND status = 'completed' AND is_reward_visit = FALSE)
                    +
                    (SELECT COUNT(*)::int
                     FROM site_manual_points
                     WHERE user_id = $1)
                ) AS completed_count`,
            [userId]
        );
        const completedCount = countResult.rows[0].completed_count;
        let rewardEarned = false;
        if (completedCount % 10 === 0) {
            const rewardResult = await client.query(
                `INSERT INTO site_rewards (user_id, earned_from_manual_point_id)
                 VALUES ($1, $2)
                 ON CONFLICT (earned_from_manual_point_id) DO NOTHING
                 RETURNING id`,
                [userId, pointResult.rows[0].id]
            );
            rewardEarned = rewardResult.rowCount > 0;
        }

        await client.query("COMMIT");
        res.json({
            completedCount,
            points: completedCount % 10,
            rewardEarned
        });
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Falha ao desfazer ponto manual:", rollbackError.message);
        }
        throw error;
    } finally {
        client.release();
    }
});

app.get("/login.html", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await findAuthenticatedUser(req);
    if (user) {
        return res.redirect(safeReturnPath(req.query.next));
    }
    res.sendFile(path.join(root, "login.html"));
});

app.get(["/", "/index.html"], requireAuthentication, (_req, res) => {
    res.sendFile(path.join(root, "index.html"));
});

app.get("/agendamento.html", requireAuthentication, (_req, res) => {
    res.sendFile(path.join(root, "agendamento.html"));
});

app.get("/avaliacao.html", requireAuthentication, (_req, res) => {
    res.sendFile(path.join(root, "avaliacao.html"));
});

app.get("/recompensas.html", requireAuthentication, (_req, res) => {
    res.sendFile(path.join(root, "recompensas.html"));
});

app.get("/admin.html", requireAdminPage, (_req, res) => {
    res.sendFile(path.join(root, "admin.html"));
});

for (const filename of [
    "styles.css",
    "script.js",
    "agendamento.js",
    "avaliacao.js",
    "auth-ui.js",
    "appointment-rules.js",
    "review-rules.js",
    "recompensas.js",
    "admin.js",
    "site-nav.js"
]) {
    app.get(`/${filename}`, (_req, res) => {
        res.sendFile(path.join(root, filename));
    });
}

app.get("/:filename", (req, res, next) => {
    const filename = req.params.filename;
    if (!/^[^/\\]+\.(?:jpe?g|png|webp|gif)$/i.test(filename)) {
        return next();
    }
    res.sendFile(path.join(root, filename), (error) => {
        if (error) {
            next(error);
        }
    });
});

app.use((_req, res) => {
    res.sendStatus(404);
});

app.use((error, req, res, next) => {
    console.error("Erro no servidor:", error.message);
    if (res.headersSent) {
        return next(error);
    }
    if (req.path.startsWith("/api/")) {
        return res.status(500).json({ error: "Erro interno. Tente novamente mais tarde." });
    }
    res.status(500).send("Erro interno. Tente novamente mais tarde.");
});

async function startServer() {
    await initializeDatabase();
    app.listen(port, () => {
        console.log(`Site disponível em http://localhost:${port}`);
    });
}

startServer().catch((error) => {
    console.error("Não foi possível iniciar o servidor:", error.message);
    process.exitCode = 1;
});
