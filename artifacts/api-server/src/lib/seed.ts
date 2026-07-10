import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, usersTable, channelsTable, rolesTable } from "@workspace/db";
import { logger } from "./logger";
import { ADMIN_EMAIL } from "./auth";

export async function seedDatabase(): Promise<void> {
  const [existingAdmin] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, ADMIN_EMAIL));

  if (!existingAdmin) {
    const generatedPassword = randomBytes(12).toString("base64url");
    const passwordHash = await bcrypt.hash(generatedPassword, 10);
    await db.insert(usersTable).values({
      name: "Administrator",
      email: ADMIN_EMAIL,
      passwordHash,
      role: "admin",
      status: "approved",
    });
    logger.warn(
      { email: ADMIN_EMAIL, password: generatedPassword },
      "Seeded default admin account with a generated password. Copy it now from this log " +
        "and change it after first login -- it will not be shown again.",
    );
  }

  const existingChannels = await db.select().from(channelsTable);
  if (existingChannels.length === 0) {
    await db
      .insert(channelsTable)
      .values([
        { name: "general", position: 0 },
        { name: "announcements", position: 1 },
        { name: "random", position: 2 },
      ]);
    logger.info("Seeded default channels");
  }

  const existingRoles = await db.select().from(rolesTable);
  if (existingRoles.length === 0) {
    await db.insert(rolesTable).values([
      {
        name: "Owner",
        color: "#F04747",
        permissions: [
          "manage_channels",
          "manage_roles",
          "kick_members",
          "pin_messages",
          "manage_messages",
        ],
        position: 3,
        isDefault: false,
      },
      {
        name: "Moderator",
        color: "#7289DA",
        permissions: ["pin_messages", "manage_messages", "kick_members"],
        position: 2,
        isDefault: false,
      },
      {
        name: "Member",
        color: "#99AAB5",
        permissions: [],
        position: 1,
        isDefault: true,
      },
    ]);
    logger.info("Seeded default roles");
  }
}
