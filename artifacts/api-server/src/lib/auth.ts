import "express-session";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

export const ADMIN_EMAIL = "admin@securechat.local";
