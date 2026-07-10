import { Router, type IRouter } from "express";
import { asc, eq } from "drizzle-orm";
import { db, channelsTable } from "@workspace/db";
import {
  ListChannelsResponse,
  CreateChannelBody,
  CreateChannelResponse,
  UpdateChannelParams,
  UpdateChannelBody,
  UpdateChannelResponse,
  DeleteChannelParams,
} from "@workspace/api-zod";
import { getApprovedSessionUser } from "../lib/current-user";
import { hasPermission } from "../lib/permissions";

const router: IRouter = Router();

router.get("/channels", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }

  const rows = await db
    .select()
    .from(channelsTable)
    .orderBy(asc(channelsTable.position), asc(channelsTable.createdAt));

  res.json(ListChannelsResponse.parse(rows));
});

router.post("/channels", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_channels"))) {
    res.status(403).json({ error: "manage_channels permission required" });
    return;
  }

  const parsed = CreateChannelBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [channel] = await db
    .insert(channelsTable)
    .values(parsed.data)
    .returning();

  res.status(201).json(CreateChannelResponse.parse(channel));
});

router.patch("/channels/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_channels"))) {
    res.status(403).json({ error: "manage_channels permission required" });
    return;
  }

  const params = UpdateChannelParams.safeParse(req.params);
  const body = UpdateChannelBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res
      .status(400)
      .json({ error: params.error?.message ?? body.error?.message ?? "Invalid input" });
    return;
  }

  const [updated] = await db
    .update(channelsTable)
    .set(body.data)
    .where(eq(channelsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Channel not found" });
    return;
  }

  res.json(UpdateChannelResponse.parse(updated));
});

router.delete("/channels/:id", async (req, res): Promise<void> => {
  const user = await getApprovedSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in or not approved" });
    return;
  }
  if (!(await hasPermission(user, "manage_channels"))) {
    res.status(403).json({ error: "manage_channels permission required" });
    return;
  }

  const params = DeleteChannelParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(channelsTable)
    .where(eq(channelsTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Channel not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
