import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  ListAllUsersResponse,
  UpdateMyStatusBody,
  UpdateMyStatusResponse,
} from "@workspace/api-zod";
import { getApprovedSessionUser, serializeUser } from "../lib/current-user";

const router: IRouter = Router();

router.get("/users", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const rows = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.status, "approved"));

  res.json(ListAllUsersResponse.parse(rows.map(serializeUser)));
});

router.patch("/users/me/status", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const parsed = UpdateMyStatusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set(parsed.data)
    .where(eq(usersTable.id, user.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(UpdateMyStatusResponse.parse(serializeUser(updated)));
});

export default router;
