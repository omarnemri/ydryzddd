import type { Request } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, type User } from "@workspace/db";

export async function getSessionUser(req: Request): Promise<User | null> {
  const userId = req.session.userId;
  if (!userId) return null;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId));

  return user ?? null;
}

export async function getApprovedSessionUser(req: Request): Promise<User | null> {
  const user = await getSessionUser(req);
  if (!user || user.status !== "approved") return null;
  return user;
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    roleId: user.roleId,
    presenceStatus: user.presenceStatus,
    statusMessage: user.statusMessage,
    createdAt: user.createdAt,
  };
}
