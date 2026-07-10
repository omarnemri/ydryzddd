import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  ListUsersQueryParams,
  ListUsersResponse,
  ApproveUserParams,
  ApproveUserResponse,
  RejectUserParams,
  RejectUserResponse,
  AssignUserRoleParams,
  AssignUserRoleBody,
  AssignUserRoleResponse,
} from "@workspace/api-zod";
import { getApprovedSessionUser, serializeUser } from "../lib/current-user";

const router: IRouter = Router();

router.get("/admin/users", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  if (user.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const query = ListUsersQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const rows = query.data.status
    ? await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.status, query.data.status))
    : await db.select().from(usersTable);

  res.json(ListUsersResponse.parse(rows.map(serializeUser)));
});

router.patch("/admin/users/:id/approve", async (req, res): Promise<void> => {
  const currentUser = await getApprovedSessionUser(req);
  if (!currentUser) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const params = ApproveUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ status: "approved" })
    .where(eq(usersTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(ApproveUserResponse.parse(serializeUser(updated)));
});

router.patch("/admin/users/:id/reject", async (req, res): Promise<void> => {
  const currentUser = await getApprovedSessionUser(req);
  if (!currentUser) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const params = RejectUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ status: "rejected" })
    .where(eq(usersTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(RejectUserResponse.parse(serializeUser(updated)));
});

router.patch("/admin/users/:id/role", async (req, res): Promise<void> => {
  const currentUser = await getApprovedSessionUser(req);
  if (!currentUser) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const params = AssignUserRoleParams.safeParse(req.params);
  const body = AssignUserRoleBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ roleId: body.data.roleId ?? null })
    .where(eq(usersTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(AssignUserRoleResponse.parse(serializeUser(updated)));
});

export default router;
