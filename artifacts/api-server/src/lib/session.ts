import session, { type SessionOptions } from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";

import { logger } from "./logger";

const PgSession = connectPgSimple(session);

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error(
    "SESSION_SECRET environment variable is required but was not provided.",
  );
}

const pgSessionStore = new PgSession({
  pool,
  tableName: "user_sessions",
  createTableIfMissing: false,
});

pgSessionStore.on("error", (err) => {
  logger.error({ err }, "Session store error");
});

pgSessionStore.on("connect", () => {
  logger.info("Session store connected");
});

const sessionOptions: SessionOptions = {
  store: pgSessionStore,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  name: "securechat.sid",
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 30,
  },
};

export const sessionMiddleware = session(sessionOptions);
