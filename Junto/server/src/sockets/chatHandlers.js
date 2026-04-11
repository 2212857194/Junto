// server/src/sockets/chatHandlers.js
import TebiStorageService from "../services/tebiStorageService.js";
import * as messageDedup from "../services/messageDedupService.js";
import RoomsRepository from "../infra/drizzle/repositories/RoomsRepository.js";
import ChatsRepository from "../infra/drizzle/repositories/ChatsRepository.js";
import PersonalRoomsRepository from "../infra/drizzle/repositories/PersonalRoomsRepository.js";
import MessagesRepository from "../infra/drizzle/repositories/MessagesRepository.js";
import UserProfileRepository from "../infra/drizzle/repositories/UserProfileRepository.js";
import DirectMessagesRepository from "../infra/drizzle/repositories/DirectMessagesRepository.js";

/**
 * Ensure a chat_id exists for a given room slug/id and create it if missing.
 */
async function ensureChatIdExists(roomIdOrSlug) {
  let roomRecord = null;
  let roomId = roomIdOrSlug;

  // If the identifier looks like a UUID, try to load by id
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      roomIdOrSlug,
    )
  ) {
    const data = await RoomsRepository.findById(roomIdOrSlug);
    if (data) {
      roomRecord = data;
      roomId = data.room_id;
    }
  }

  if (!roomRecord) {
    const data = await RoomsRepository.findBySlug(roomIdOrSlug);
    if (data) {
      roomRecord = data;
      roomId = data.room_id;
    }
  }

  if (!roomRecord) return roomIdOrSlug;

  if (roomRecord.chat_id) return roomRecord.chat_id;

  const roomData = await RoomsRepository.findById(roomId);
  if (!roomData) throw new Error("Room not found");

  const chatName = roomData.title || `Chat for Room ${roomId.substring(0, 8)}`;

  const newChat = await ChatsRepository.create({
    chat_type: "room",
    name: chatName,
    chat_identifier: `ROOM_${roomId}`,
    created_by: roomData.created_by,
    created_at: new Date(),
    updated_at: new Date(),
  });

  const newChatId = Array.isArray(newChat)
    ? newChat[0]?.chat_id
    : newChat?.chat_id;
  if (newChatId) {
    try {
      await RoomsRepository.update(roomId, { chat_id: newChatId });
    } catch (e) {
      console.warn(
        "ensureChatIdExists: failed to persist chat_id",
        e?.message || e,
      );
    }
    return newChatId;
  }

  throw new Error("Failed to create chat");
}

async function resolveRoomUuid(roomId) {
  if (!roomId || typeof roomId !== "string") return roomId;
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      roomId,
    )
  )
    return roomId;

  const roomBySlug = await RoomsRepository.findBySlug(roomId);
  if (roomBySlug) return roomBySlug.chat_id || roomBySlug.room_id;

  const roomById = await RoomsRepository.findById(roomId);
  if (roomById) return roomById.chat_id || roomById.room_id;

  const personalRoom = await PersonalRoomsRepository.findByRoomSlug(roomId);
  if (personalRoom) return personalRoom.id;

  return roomId;
}

const chatHandlers = (io) => {
  io.on("connection", (socket) => {
    console.log(`💬 [chatHandlers] new connection: ${socket.id}`);
    try {
      if (socket.userId) {
        socket.join(`user:${socket.userId}`);
        console.log(
          `[chatHandlers] socket ${socket.id} auto-joined user:${socket.userId}`,
        );
      }
    } catch (e) {
      console.warn(
        `[chatHandlers] failed to auto-join user room for socket ${socket.id}:`,
        e?.message || e,
      );
    }

    socket.on("send-message", async (data) => {
      try {
        const resolvedRoomId = await resolveRoomUuid(data.roomId);
        const chatId = await ensureChatIdExists(resolvedRoomId);

        const senderId = socket.userId || null;
        if (!senderId) {
          console.warn(
            "[send-message] unauthenticated socket tried to send message",
            socket.id,
          );
          return;
        }

        const saved = await MessagesRepository.create({
          chat_id: chatId,
          sender_id: senderId,
          message_text: data.message,
          message_type: data.messageType || "public",
          created_at: new Date(),
          updated_at: new Date(),
        });

        const inserted = Array.isArray(saved) ? saved[0] : saved;
        const userProfile = await UserProfileRepository.findByUserId(senderId);
        const payload = { ...inserted, user_profile: userProfile || null };

        io.to(resolvedRoomId).emit("receive-message", {
          ...payload,
          user_name: payload.user_profile?.full_name,
          avatar_url: payload.user_profile?.avatar_url,
        });
      } catch (error) {
        console.error("[send-message] error:", error);
      }
    });

    socket.on("send-private-message", (targetSocketId, messageData) => {
      try {
        io.to(targetSocketId).emit("receive-private-message", {
          ...messageData,
          timestamp: new Date(),
        });
      } catch (error) {
        console.error("[send-private-message] error:", error);
      }
    });

    socket.on("message-reaction", async (roomId, messageId, emoji) => {
      const actorId = socket.userId || null;
      if (!actorId) return;
      try {
        const resolvedChatId = await resolveRoomUuid(roomId);

        // Try to persist reaction on direct_messages first, then messages table
        let reacted = false;
        try {
          const dm = await DirectMessagesRepository.findById(messageId);
          if (dm) {
            const reactions = dm.reactions || [];
            // prevent duplicate
            if (
              !reactions.find((r) => r.user_id === actorId && r.emoji === emoji)
            ) {
              reactions.push({
                emoji,
                user_id: actorId,
                created_at: new Date(),
              });
              await DirectMessagesRepository.update(messageId, { reactions });
            }
            reacted = true;
          }
        } catch (e) {}

        if (!reacted) {
          try {
            const msg = await MessagesRepository.findById(messageId);
            if (msg) {
              const reactions = msg.reactions || [];
              if (
                !reactions.find(
                  (r) => r.user_id === actorId && r.emoji === emoji,
                )
              ) {
                reactions.push({
                  emoji,
                  user_id: actorId,
                  created_at: new Date(),
                });
                await MessagesRepository.update(messageId, { reactions });
              }
            }
          } catch (e) {}
        }

        io.to(resolvedChatId).emit("message-reaction-added", {
          messageId,
          emoji,
          userId: actorId,
          timestamp: new Date(),
        });
      } catch (error) {
        console.error("[message-reaction] error:", error);
      }
    });

    socket.on("load-chat-history", async (roomId, callback) => {
      try {
        const resolvedRoomId = await resolveRoomUuid(roomId);
        const chatId = await ensureChatIdExists(resolvedRoomId);

        let messages = await MessagesRepository.findMany({
          where: { chat_id: chatId },
          limit: 100,
          orderBy: { created_at: "asc" },
        });

        const messagesWithProfiles = await Promise.all(
          (messages || []).map(async (m) => {
            const profile = await UserProfileRepository.findByUserId(
              m.sender_id,
            );
            return { ...m, user_profile: profile || null };
          }),
        );

        const formattedMessages = messagesWithProfiles.map((msg) => ({
          ...msg,
          user_name: msg.user_profile?.full_name,
          avatar_url: msg.user_profile?.avatar_url,
        }));

        callback({ success: true, messages: formattedMessages });
      } catch (error) {
        console.error("[load-chat-history] error:", error);
        callback({ success: false, error: error.message });
      }
    });

    socket.on("share-file", async (data) => {
      try {
        const { roomId, fileData, userId } = data;
        const resolvedRoomId = await resolveRoomUuid(roomId);
        const chatId = await ensureChatIdExists(resolvedRoomId);

        const tebiService = new TebiStorageService();
        const fileUrl = await tebiService.uploadFile(fileData);

        const saved = await MessagesRepository.create({
          chat_id: chatId,
          sender_id: userId,
          message_text: `Shared file: ${fileData.name}`,
          message_type: "file",
          has_attachments: true,
          attachments: {
            file_url: fileUrl,
            file_name: fileData.name,
            file_type: fileData.type,
            file_size: fileData.size,
          },
          created_at: new Date(),
          updated_at: new Date(),
        });

        const userProfile = await UserProfileRepository.findByUserId(userId);
        io.to(resolvedRoomId).emit("file-shared", {
          fileUrl,
          fileName: fileData.name,
          sharedBy: userId,
          timestamp: new Date(),
          message: {
            ...saved,
            user_name: userProfile?.full_name,
            avatar_url: userProfile?.avatar_url,
          },
        });
      } catch (error) {
        console.error("[share-file] error:", error);
      }
    });

    socket.on("dm:join", ({ chatId, userId }) => {
      if (chatId && userId) socket.join(`dm:${chatId}`);
    });

    socket.on(
      "dm:send_message",
      async ({
        chatId,
        senderId,
        recipientId,
        messageText,
        clientMessageId,
        reply_to_message_id = null,
        attachments = null,
        mentioned_users = null,
      }) => {
        try {
          if (messageDedup.hasRecent(clientMessageId)) return;
          const chatIdentifier = chatId.replace("DM_", "");
          const chats = await ChatsRepository.findMany({
            where: { chat_type: "direct", chat_identifier: chatIdentifier },
            limit: 1,
          });
          const chat = chats && chats[0];
          if (!chat) throw new Error("Chat not found");

          // Build create payload including optional fields for parity with workspace messages
          const createData = {
            chat_id: chat.chat_id,
            sender_id: senderId,
            recipient_id: recipientId,
            message_text: messageText,
            created_at: new Date(),
            updated_at: new Date(),
          };
          if (reply_to_message_id)
            createData.reply_to_message_id = reply_to_message_id;
          if (attachments) createData.attachments = attachments;
          if (mentioned_users) createData.mentioned_users = mentioned_users;

          const saved = await DirectMessagesRepository.create(createData);

          // normalize drizzle returning() shape (may be array)
          const inserted = Array.isArray(saved) ? saved[0] : saved;

          messageDedup.setRecent(clientMessageId, inserted);

          const senderProfile =
            await UserProfileRepository.findByUserId(senderId);

          const fullMessage = {
            ...inserted,
            sender: senderProfile || null,
            user_name: senderProfile?.full_name || "User",
            avatar_url:
              senderProfile?.avatar_url || "/assets/images/avatars/default.svg",
            client_message_id: clientMessageId,
          };

          // If this message is a reply, attach the referenced message details
          if (reply_to_message_id) {
            try {
              const ref =
                await DirectMessagesRepository.findById(reply_to_message_id);
              if (ref) {
                const refProfile = await UserProfileRepository.findByUserId(
                  ref.sender_id,
                );
                fullMessage.reply_to = {
                  ...ref,
                  sender: refProfile || null,
                  user_name: refProfile?.full_name || null,
                };
              }
            } catch (e) {
              // ignore attach failure; reply_to is optional
            }
          }

          io.to(`dm:${chatId}`).emit("dm:new_message", fullMessage);
        } catch (e) {
          console.error("[dm:send_message] error:", e);
        }
      },
    );

    socket.on("dm:mark_read", async ({ chatId, userId }) => {
      try {
        const chatIdentifier = chatId.replace("DM_", "");
        const chats = await ChatsRepository.findMany({
          where: { chat_type: "direct", chat_identifier: chatIdentifier },
          limit: 1,
        });
        const chat = chats && chats[0];
        if (!chat) return;

        const unread = await DirectMessagesRepository.findMany({
          where: {
            chat_id: chat.chat_id,
            recipient_id: userId,
            is_read: false,
          },
        });
        for (const m of unread)
          await DirectMessagesRepository.update(m.message_id, {
            is_read: true,
            read_at: new Date(),
          });

        io.to(`dm:${chatId}`).emit("dm:read_receipt", {
          chatId,
          readerId: userId,
        });
      } catch (e) {
        console.error("[dm:mark_read] error:", e);
      }
    });
  });
};

export default chatHandlers;
