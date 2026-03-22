import { schema, table, t, SenderError } from 'spacetimedb/server';

// ── Tables ──────────────────────────────────────────────────────────────

const spacetimedb = schema({
  user: table(
    { name: 'user', public: true },
    {
      identity: t.identity().primaryKey(),
      username: t.string().unique(),
      email: t.string().unique(),
      createdAt: t.timestamp(),
    }
  ),

  chat: table(
    {
      name: 'chat',
      public: true,
      indexes: [
        { accessor: 'chat_created_by', algorithm: 'btree', columns: ['createdBy'] },
      ],
    },
    {
      id: t.u64().primaryKey().autoInc(),
      isGroup: t.bool(),
      name: t.string(),
      createdBy: t.identity(),
      createdAt: t.timestamp(),
    }
  ),

  member: table(
    {
      name: 'member',
      public: true,
      indexes: [
        { accessor: 'member_chat_id', algorithm: 'btree', columns: ['chatId'] },
        { accessor: 'member_user_id', algorithm: 'btree', columns: ['userId'] },
      ],
    },
    {
      id: t.u64().primaryKey().autoInc(),
      chatId: t.u64(),
      userId: t.identity(),
      joinedAt: t.timestamp(),
    }
  ),

  message: table(
    {
      name: 'message',
      public: true,
      indexes: [
        { accessor: 'message_chat_id', algorithm: 'btree', columns: ['chatId'] },
        { accessor: 'message_sender_id', algorithm: 'btree', columns: ['senderId'] },
      ],
    },
    {
      id: t.u64().primaryKey().autoInc(),
      chatId: t.u64(),
      senderId: t.identity(),
      content: t.string(),
      createdAt: t.timestamp(),
    }
  ),
});

export default spacetimedb;

// ── Lifecycle ───────────────────────────────────────────────────────────

export const onConnect = spacetimedb.clientConnected(_ctx => {});
export const onDisconnect = spacetimedb.clientDisconnected(_ctx => {});

// ── Reducers ────────────────────────────────────────────────────────────

/** Register a new user */
export const registerUser = spacetimedb.reducer(
  { username: t.string(), email: t.string() },
  (ctx, { username, email }) => {
    if (ctx.db.user.identity.find(ctx.sender)) {
      throw new SenderError('Already registered');
    }
    ctx.db.user.insert({
      identity: ctx.sender,
      username,
      email,
      createdAt: ctx.timestamp,
    });
  }
);

/** Create a chat (1-on-1 or group). Creator is auto-added as member. */
export const createChat = spacetimedb.reducer(
  { isGroup: t.bool(), name: t.string() },
  (ctx, { isGroup, name }) => {
    if (!ctx.db.user.identity.find(ctx.sender)) throw new SenderError('You must register first');
    const chat = ctx.db.chat.insert({
      id: 0n,
      isGroup,
      name,
      createdBy: ctx.sender,
      createdAt: ctx.timestamp,
    });
    // Auto-add creator as member
    ctx.db.member.insert({
      id: 0n,
      chatId: chat.id,
      userId: ctx.sender,
      joinedAt: ctx.timestamp,
    });
  }
);

/** Add a user to a chat (only existing members can add) */
export const addMember = spacetimedb.reducer(
  { chatId: t.u64(), userId: t.identity() },
  (ctx, { chatId, userId }) => {
    if (!ctx.db.user.identity.find(ctx.sender)) throw new SenderError('You must register first');
    const chat = ctx.db.chat.id.find(chatId);
    if (!chat) throw new SenderError('Chat not found');
    let senderIsMember = false;
    let targetIsMember = false;
    for (const m of ctx.db.member.member_chat_id.filter(chatId)) {
      if (m.userId.toHexString() === ctx.sender.toHexString()) senderIsMember = true;
      if (m.userId.toHexString() === userId.toHexString()) targetIsMember = true;
    }
    if (!senderIsMember) throw new SenderError('You are not a member of this chat');
    if (targetIsMember) throw new SenderError('User is already a member');
    if (!ctx.db.user.identity.find(userId)) throw new SenderError('Target user not found');
    ctx.db.member.insert({
      id: 0n,
      chatId,
      userId,
      joinedAt: ctx.timestamp,
    });
  }
);

/** Leave a chat */
export const leaveChat = spacetimedb.reducer(
  { chatId: t.u64() },
  (ctx, { chatId }) => {
    if (!ctx.db.user.identity.find(ctx.sender)) throw new SenderError('You must register first');
    for (const m of ctx.db.member.member_chat_id.filter(chatId)) {
      if (m.userId.toHexString() === ctx.sender.toHexString()) {
        ctx.db.member.id.delete(m.id);
        return;
      }
    }
    throw new SenderError('You are not a member of this chat');
  }
);

/** Send a message to a chat */
export const sendMessage = spacetimedb.reducer(
  { chatId: t.u64(), content: t.string() },
  (ctx, { chatId, content }) => {
    if (!ctx.db.user.identity.find(ctx.sender)) throw new SenderError('You must register first');
    if (!ctx.db.chat.id.find(chatId)) throw new SenderError('Chat not found');
    let senderIsMember = false;
    for (const m of ctx.db.member.member_chat_id.filter(chatId)) {
      if (m.userId.toHexString() === ctx.sender.toHexString()) { senderIsMember = true; break; }
    }
    if (!senderIsMember) {
      throw new SenderError('You are not a member of this chat');
    }
    if (!content.trim()) {
      throw new SenderError('Message cannot be empty');
    }
    ctx.db.message.insert({
      id: 0n,
      chatId,
      senderId: ctx.sender,
      content: content.trim(),
      createdAt: ctx.timestamp,
    });
  }
);
