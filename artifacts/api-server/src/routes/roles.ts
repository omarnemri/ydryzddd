import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, rolesTable, usersTable } from "@workspace/db";
import {
  ListRolesResponse,
  CreateRoleBody,
  CreateRoleResponse,
  UpdateRoleParams,
  UpdateRoleBody,
  UpdateRoleResponse,
  DeleteRoleParams,
} from "@workspace/api-zod";
import { getApprovedSessionUser } from "../lib/current-user";
import { hasPermission } from "../lib/permissions";

const router: IRouter = Router();

router.get("/roles", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const rows = await db.select().from(rolesTable);
  res.json(ListRolesResponse.parse(rows));
});

router.post("/roles", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_roles"))) {
    res.status(403).json({ error: "manage_roles permission required" });
    return;
  }

  const parsed = CreateRoleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [role] = await db.insert(rolesTable).values(parsed.data).returning();
  res.status(201).json(CreateRoleResponse.parse(role));
});

router.patch("/roles/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_roles"))) {
    res.status(403).json({ error: "manage_roles permission required" });
    return;
  }

  const params = UpdateRoleParams.safeParse(req.params);
  const body = UpdateRoleBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res
      .status(400)
      .json({ error: params.error?.message ?? body.error?.message ?? "Invalid input" });
    return;
  }

  const [updated] = await db
    .update(rolesTable)
    .set(body.data)
    .where(eq(rolesTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Role not found" });
    return;
  }

  res.json(UpdateRoleResponse.parse(updated));
});

router.delete("/roles/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_roles"))) {
    res.status(403).json({ error: "manage_roles permission required" });
    return;
  }

  const params = DeleteRoleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .update(usersTable)
    .set({ roleId: null })
    .where(eq(usersTable.roleId, params.data.id));

  const [deleted] = await db
    .delete(rolesTable)
    .where(eq(rolesTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Role not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
