import { eq } from "drizzle-orm";
import { db, rolesTable, type User } from "@workspace/db";

export type Permission =
  | "manage_channels"
  | "manage_roles"
  | "kick_members"
  | "pin_messages"
  | "manage_messages";

export async function getUserPermissions(user: User): Promise<Set<Permission>> {
  // System admins (users.role === "admin") implicitly have every permission.
  if (user.role === "admin") {
    return new Set([
      "manage_channels",
      "manage_roles",
      "kick_members",
      "pin_messages",
      "manage_messages",
    ]);
  }

  if (!user.roleId) return new Set();

  const [role] = await db
    .select()
    .from(rolesTable)
    .where(eq(rolesTable.id, user.roleId));

  if (!role) return new Set();

  return new Set((role.permissions as Permission[]) ?? []);
}

export async function hasPermission(
  user: User,
  permission: Permission,
): Promise<boolean> {
  const permissions = await getUserPermissions(user);
  return permissions.has(permission);
}
