import type { Server as HttpServer } from "node:http";
import type { Request, Response, NextFunction } from "express";
import { Server as SocketIoServer } from "socket.io";
import { and, eq } from "drizzle-orm";
import {
  db,
  messagesTable,
  usersTable,
  rolesTable,
  reactionsTable,
} from "@workspace/db";
import { sessionMiddleware } from "./session";
import { logger } from "./logger";

declare module "socket.io" {
  interface SocketData {
    userId: number;
    userName: string;
    voiceChannelId?: number;
  }
}

// Tracks how many live sockets each user currently has open, so presence can
// be derived from connection count rather than a single fragile flag.
const connectionCounts = new Map<number, number>();

export function setupSocketIo(httpServer: HttpServer): SocketIoServer {
  const io = new SocketIoServer(httpServer, {
    path: "/socket.io",
    cors: { origin: true, credentials: true },
  });

  // Share the Express session (and its cookie) with each socket connection.
  io.engine.use((req: Request, res: Response, next: NextFunction) => {
    sessionMiddleware(req, res, next);
  });

  io.use(async (socket, next) => {
    const req = socket.request as unknown as { session?: { userId?: number } };
    const userId = req.session?.userId;

    if (!userId) {
      next(new Error("unauthenticated"));
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId));

    if (!user || user.status !== "approved") {
      next(new Error("unauthenticated"));
      return;
    }

    socket.data = { userId: user.id, userName: user.name };
    next();
  });

  async function isStillApproved(userId: number): Promise<boolean> {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId));
    return user?.status === "approved";
  }

  async function withReactions(message: typeof messagesTable.$inferSelect) {
    const rows = await db
      .select()
      .from(reactionsTable)
      .where(eq(reactionsTable.messageId, message.id));
    const byEmoji = new Map<string, number[]>();
    for (const r of rows) {
      const list = byEmoji.get(r.emoji) ?? [];
      list.push(r.userId);
      byEmoji.set(r.emoji, list);
    }
    return {
      ...message,
      reactions: Array.from(byEmoji.entries()).map(([emoji, userIds]) => ({
        emoji,
        userIds,
      })),
    };
  }

  function parseMentions(content: string): {
    mentionsEveryone: boolean;
    mentionedUserIds: number[];
  } {
    const mentionsEveryone = /@everyone\b/.test(content);
    const mentionedUserIds = Array.from(
      new Set(
        Array.from(content.matchAll(/@user:(\d+)/g)).map((m) => Number(m[1])),
      ),
    );
    return { mentionsEveryone, mentionedUserIds };
  }

  async function broadcastPresence(userId: number, io: SocketIoServer) {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId));
    if (!user) return;
    const online = (connectionCounts.get(userId) ?? 0) > 0;
    io.emit("presence:update", {
      userId,
      presenceStatus: online ? user.presenceStatus : "offline",
      statusMessage: user.statusMessage,
    });
  }

  io.on("connection", (socket) => {
    const { userId } = socket.data;
    connectionCounts.set(userId, (connectionCounts.get(userId) ?? 0) + 1);
    void broadcastPresence(userId, io);

    socket.on("disconnect", () => {
      const next = (connectionCounts.get(userId) ?? 1) - 1;
      if (next <= 0) {
        connectionCounts.delete(userId);
      } else {
        connectionCounts.set(userId, next);
      }
      void broadcastPresence(userId, io);

      if (socket.data.voiceChannelId) {
        io.to(`voice:${socket.data.voiceChannelId}`).emit("voice:peer-left", {
          socketId: socket.id,
        });
      }
    });

    socket.on("channel:join", async (payload: { channelId?: number }) => {
      const channelId = Number(payload?.channelId);
      if (!Number.isInteger(channelId)) return;

      if (!(await isStillApproved(socket.data.userId))) {
        socket.disconnect(true);
        return;
      }

      socket.join(`channel:${channelId}`);
    });

    socket.on(
      "message:send",
      async (payload: {
        channelId?: number;
        content?: string;
        replyToId?: number | null;
        attachmentUrl?: string | null;
        attachmentName?: string | null;
        attachmentType?: string | null;
        attachmentSize?: number | null;
      }) => {
        const channelId = Number(payload?.channelId);
        const content =
          typeof payload?.content === "string" ? payload.content.trim() : "";

        if (!Number.isInteger(channelId) || (content === "" && !payload?.attachmentUrl)) return;

        if (!(await isStillApproved(socket.data.userId))) {
          socket.disconnect(true);
          return;
        }

        const { mentionsEveryone, mentionedUserIds } = parseMentions(content);

        try {
          const [message] = await db
            .insert(messagesTable)
            .values({
              channelId,
              userId: socket.data.userId,
              userName: socket.data.userName,
              content,
              replyToId: payload?.replyToId ?? null,
              mentionsEveryone,
              mentionedUserIds,
              attachmentUrl: payload?.attachmentUrl ?? null,
              attachmentName: payload?.attachmentName ?? null,
              attachmentType: payload?.attachmentType ?? null,
              attachmentSize: payload?.attachmentSize ?? null,
            })
            .returning();

          if (!message) return;

          io.to(`channel:${channelId}`).emit(
            "message:new",
            await withReactions(message),
          );
        } catch (err) {
          logger.error({ err }, "Failed to persist chat message");
        }
      },
    );

    socket.on(
      "message:edit",
      async (payload: { messageId?: number; content?: string }) => {
        const messageId = Number(payload?.messageId);
        const content =
          typeof payload?.content === "string" ? payload.content.trim() : "";
        if (!Number.isInteger(messageId) || content === "") return;

        const [existing] = await db
          .select()
          .from(messagesTable)
          .where(eq(messagesTable.id, messageId));
        if (!existing || existing.deletedAt) return;
        if (existing.userId !== socket.data.userId) return;

        const [updated] = await db
          .update(messagesTable)
          .set({ content, editedAt: new Date() })
          .where(eq(messagesTable.id, messageId))
          .returning();
        if (!updated) return;

        io.to(`channel:${updated.channelId}`).emit(
          "message:edit",
          await withReactions(updated),
        );
      },
    );

    socket.on(
      "message:delete",
      async (payload: { messageId?: number }) => {
        const messageId = Number(payload?.messageId);
        if (!Number.isInteger(messageId)) return;

        const [existing] = await db
          .select()
          .from(messagesTable)
          .where(eq(messagesTable.id, messageId));
        if (!existing || existing.deletedAt) return;

        const [user] = await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.id, socket.data.userId));
        if (!user) return;

        const isAuthor = existing.userId === socket.data.userId;
        const isAdmin = user.role === "admin";
        if (!isAuthor && !isAdmin) return;

        await db
          .update(messagesTable)
          .set({ deletedAt: new Date(), content: "" })
          .where(eq(messagesTable.id, messageId));

        io.to(`channel:${existing.channelId}`).emit("message:delete", {
          id: messageId,
          channelId: existing.channelId,
        });
      },
    );

    socket.on(
      "message:pin",
      async (payload: { messageId?: number; pinned?: boolean }) => {
        const messageId = Number(payload?.messageId);
        if (!Number.isInteger(messageId)) return;

        // Authorization: admin OR role with pin_messages permission
        const [user] = await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.id, socket.data.userId));
        if (!user) return;

        const isAdmin = user.role === "admin";
        if (!isAdmin) {
          let canPin = false;
          if (user.roleId) {
            const [role] = await db
              .select()
              .from(rolesTable)
              .where(eq(rolesTable.id, user.roleId));
            canPin = Array.isArray(role?.permissions) && role.permissions.includes("pin_messages");
          }
          if (!canPin) return;
        }

        const [updated] = await db
          .update(messagesTable)
          .set({ pinned: Boolean(payload?.pinned) })
          .where(eq(messagesTable.id, messageId))
          .returning();
        if (!updated) return;

        io.to(`channel:${updated.channelId}`).emit(
          "message:pin",
          await withReactions(updated),
        );
      },
    );

    socket.on(
      "reaction:add",
      async (payload: { messageId?: number; emoji?: string }) => {
        const messageId = Number(payload?.messageId);
        const emoji = typeof payload?.emoji === "string" ? payload.emoji : "";
        if (!Number.isInteger(messageId) || emoji === "") return;

        const [message] = await db
          .select()
          .from(messagesTable)
          .where(eq(messagesTable.id, messageId));
        if (!message) return;

        await db
          .insert(reactionsTable)
          .values({ messageId, userId: socket.data.userId, emoji })
          .onConflictDoNothing();

        io.to(`channel:${message.channelId}`).emit(
          "message:reactions",
          await withReactions(message),
        );
      },
    );

    socket.on(
      "reaction:remove",
      async (payload: { messageId?: number; emoji?: string }) => {
        const messageId = Number(payload?.messageId);
        const emoji = typeof payload?.emoji === "string" ? payload.emoji : "";
        if (!Number.isInteger(messageId) || emoji === "") return;

        const [message] = await db
          .select()
          .from(messagesTable)
          .where(eq(messagesTable.id, messageId));
        if (!message) return;

        await db
          .delete(reactionsTable)
          .where(
            and(
              eq(reactionsTable.messageId, messageId),
              eq(reactionsTable.userId, socket.data.userId),
              eq(reactionsTable.emoji, emoji),
            ),
          );

        io.to(`channel:${message.channelId}`).emit(
          "message:reactions",
          await withReactions(message),
        );
      },
    );

    // --- Voice channel signaling (mesh WebRTC; server just relays) ---
    socket.on("voice:join", (payload: { channelId?: number }) => {
      const channelId = Number(payload?.channelId);
      if (!Number.isInteger(channelId)) return;

      const room = `voice:${channelId}`;
      const existing = Array.from(io.sockets.adapter.rooms.get(room) ?? []);
      const participants = existing
        .map((id) => io.sockets.sockets.get(id))
        .filter((s): s is typeof socket => !!s)
        .map((s) => ({ socketId: s.id, userId: s.data.userId, userName: s.data.userName }));

      socket.join(room);
      socket.data.voiceChannelId = channelId;

      socket.to(room).emit("voice:peer-joined", {
        socketId: socket.id,
        userId: socket.data.userId,
        userName: socket.data.userName,
      });
      socket.emit("voice:participants", { channelId, participants });
    });

    socket.on("voice:leave", (payload: { channelId?: number }) => {
      const channelId = Number(payload?.channelId);
      if (!Number.isInteger(channelId)) return;
      const room = `voice:${channelId}`;
      socket.leave(room);
      socket.data.voiceChannelId = undefined;
      socket.to(room).emit("voice:peer-left", { socketId: socket.id });
    });

    socket.on(
      "voice:signal",
      (payload: { to?: string; data?: unknown }) => {
        if (typeof payload?.to !== "string") return;
        io.to(payload.to).emit("voice:signal", {
          from: socket.id,
          userId: socket.data.userId,
          userName: socket.data.userName,
          data: payload.data,
        });
      },
    );

    socket.on(
      "presence:set",
      async (payload: { presenceStatus?: string; statusMessage?: string | null }) => {
        const allowed = ["online", "idle", "dnd", "invisible"];
        if (
          typeof payload?.presenceStatus === "string" &&
          allowed.includes(payload.presenceStatus)
        ) {
          await db
            .update(usersTable)
            .set({
              presenceStatus: payload.presenceStatus as
                | "online"
                | "idle"
                | "dnd"
                | "invisible",
              ...(payload.statusMessage !== undefined
                ? { statusMessage: payload.statusMessage }
                : {}),
            })
            .where(eq(usersTable.id, socket.data.userId));
        }
        void broadcastPresence(socket.data.userId, io);
      },
    );
  });

  return io;
}
