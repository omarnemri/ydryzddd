import { Router, type IRouter } from "express";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { db, channelsTable, messagesTable, reactionsTable } from "@workspace/db";
import {
  ListMessagesParams,
  ListMessagesResponse,
  SearchMessagesParams,
  SearchMessagesQueryParams,
  SearchMessagesResponse,
  SearchAllMessagesQueryParams,
  SearchAllMessagesResponse,
  EditMessageParams,
  EditMessageBody,
  EditMessageResponse,
  DeleteMessageParams,
  TogglePinMessageParams,
  TogglePinMessageBody,
  TogglePinMessageResponse,
  ListPinnedMessagesParams,
  ListPinnedMessagesResponse,
} from "@workspace/api-zod";
import { getApprovedSessionUser } from "../lib/current-user";
import { hasPermission } from "../lib/permissions";

const router: IRouter = Router();

async function withReactions(rows: (typeof messagesTable.$inferSelect)[]) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const allReactions = await db.select().from(reactionsTable);
  const byMessage = new Map<number, Map<string, number[]>>();
  for (const r of allReactions) {
    if (!ids.includes(r.messageId)) continue;
    const emojiMap = byMessage.get(r.messageId) ?? new Map<string, number[]>();
    const userIds = emojiMap.get(r.emoji) ?? [];
    userIds.push(r.userId);
    emojiMap.set(r.emoji, userIds);
    byMessage.set(r.messageId, emojiMap);
  }
  return rows
    .filter((r) => !r.deletedAt)
    .map((row) => ({
      ...row,
      reactions: Array.from(byMessage.get(row.id)?.entries() ?? []).map(
        ([emoji, userIds]) => ({ emoji, userIds }),
      ),
    }));
}

router.get("/channels/:id/messages", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const params = ListMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [channel] = await db
    .select()
    .from(channelsTable)
    .where(eq(channelsTable.id, params.data.id));

  if (!channel) {
    res.status(404).json({ error: "Channel not found" });
    return;
  }

  const rows = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.channelId, params.data.id))
    .orderBy(asc(messagesTable.createdAt));

  res.json(ListMessagesResponse.parse(await withReactions(rows)));
});

router.get("/channels/:id/messages/search", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const params = SearchMessagesParams.safeParse(req.params);
  const query = SearchMessagesQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const rows = await db
    .select()
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.channelId, params.data.id),
        ilike(messagesTable.content, `%${query.data.q}%`),
      ),
    )
    .orderBy(desc(messagesTable.createdAt));

  res.json(SearchMessagesResponse.parse(await withReactions(rows)));
});

router.get("/messages/search", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const query = SearchAllMessagesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const rows = await db
    .select()
    .from(messagesTable)
    .where(ilike(messagesTable.content, `%${query.data.q}%`))
    .orderBy(desc(messagesTable.createdAt));

  res.json(SearchAllMessagesResponse.parse(await withReactions(rows)));
});

router.get("/channels/:id/pinned", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const params = ListPinnedMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const rows = await db
    .select()
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.channelId, params.data.id),
        eq(messagesTable.pinned, true),
      ),
    )
    .orderBy(desc(messagesTable.createdAt));

  res.json(ListPinnedMessagesResponse.parse(await withReactions(rows)));
});

router.patch("/messages/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const params = EditMessageParams.safeParse(req.params);
  const body = EditMessageBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const [existing] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.id));

  if (!existing || existing.deletedAt) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (existing.userId !== user.id) {
    res.status(403).json({ error: "You can only edit your own messages" });
    return;
  }

  const [updated] = await db
    .update(messagesTable)
    .set({ content: body.data.content, editedAt: new Date() })
    .where(eq(messagesTable.id, params.data.id))
    .returning();

  res.json(EditMessageResponse.parse((await withReactions([updated!]))[0]));
});

router.delete("/messages/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const params = DeleteMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.id));

  if (!existing || existing.deletedAt) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  const isAuthor = existing.userId === user.id;
  const canManage = await hasPermission(user, "manage_messages");
  if (!isAuthor && !canManage) {
    res.status(403).json({ error: "Not authorized to delete this message" });
    return;
  }

  await db
    .update(messagesTable)
    .set({ deletedAt: new Date(), content: "" })
    .where(eq(messagesTable.id, params.data.id));

  res.sendStatus(204);
});

router.patch("/messages/:id/pin", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "pin_messages"))) {
    res.status(403).json({ error: "pin_messages permission required" });
    return;
  }

  const params = TogglePinMessageParams.safeParse(req.params);
  const body = TogglePinMessageBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const [updated] = await db
    .update(messagesTable)
    .set({ pinned: body.data.pinned })
    .where(eq(messagesTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  res.json(TogglePinMessageResponse.parse((await withReactions([updated]))[0]));
});

export default router;
