import { pgTable, text, serial, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const PERMISSIONS = [
  "manage_channels",
  "manage_roles",
  "kick_members",
  "pin_messages",
  "manage_messages",
] as const;

export const rolesTable = pgTable("roles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#99AAB5"),
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  position: integer("position").notNull().default(0),
  isDefault: boolean("is_default").notNull().default(false),
});

export const insertRoleSchema = createInsertSchema(rolesTable).omit({
  id: true,
});
export type InsertRole = z.infer<typeof insertRoleSchema>;
export type Role = typeof rolesTable.$inferSelect;
