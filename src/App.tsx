import { useState, useRef, useEffect, useMemo } from 'react';
import { tables, reducers } from './module_bindings';
import { useSpacetimeDB, useTable, useReducer } from 'spacetimedb/react';
import type { Chat, Member, Message, User } from './module_bindings/types';

// ── Registration Screen ─────────────────────────────────────────────────

function RegisterScreen({ onRegister }: { onRegister: (u: string, e: string) => void }) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim() && email.trim()) onRegister(username.trim(), email.trim());
  };

  return (
    <div style={styles.registerContainer}>
      <div style={styles.registerCard}>
        <h1 style={{ margin: 0, fontSize: '1.5rem', color: '#111' }}>Welcome to Chat</h1>
        <p style={{ color: '#666', margin: '0.5rem 0 1.5rem' }}>Create your account to get started</p>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <input
            style={styles.input}
            placeholder="Username"
            value={username}
            onChange={e => setUsername(e.target.value)}
          />
          <input
            style={styles.input}
            placeholder="Email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
          <button type="submit" style={styles.primaryBtn}>Sign Up</button>
        </form>
      </div>
    </div>
  );
}

// ── Sidebar ─────────────────────────────────────────────────────────────

function Sidebar({
  chats,
  members,
  users,
  myIdentity,
  activeChatId,
  onSelectChat,
  onCreateChat,
}: {
  chats: readonly Chat[];
  members: readonly Member[];
  users: readonly User[];
  myIdentity: string;
  activeChatId: bigint | null;
  onSelectChat: (id: bigint) => void;
  onCreateChat: () => void;
}) {
  const myChats = useMemo(() => {
    const myChatIds = new Set(
      members.filter(m => m.userId.toHexString() === myIdentity).map(m => m.chatId)
    );
    return chats.filter(c => myChatIds.has(c.id));
  }, [chats, members, myIdentity]);

  return (
    <div style={styles.sidebar}>
      <div style={styles.sidebarHeader}>
        <h2 style={{ margin: 0, fontSize: '1.1rem', color: '#111' }}>Chats</h2>
        <button onClick={onCreateChat} style={styles.newChatBtn} title="New chat">+</button>
      </div>
      <div style={styles.chatList}>
        {myChats.length === 0 && (
          <p style={{ color: '#999', textAlign: 'center', padding: '2rem 1rem', fontSize: '0.85rem' }}>
            No chats yet. Click + to start one.
          </p>
        )}
        {myChats.map(chat => {
          const isActive = activeChatId === chat.id;
          const chatMembers = members.filter(m => m.chatId === chat.id);
          const memberCount = chatMembers.length;
          const displayName = chat.name || getChatDisplayName(chat, members, users, myIdentity);
          return (
            <div
              key={chat.id.toString()}
              onClick={() => onSelectChat(chat.id)}
              style={{
                ...styles.chatItem,
                backgroundColor: isActive ? '#e8f0fe' : 'transparent',
                borderLeft: isActive ? '3px solid #1a73e8' : '3px solid transparent',
              }}
            >
              <div style={styles.chatAvatar}>{chat.isGroup ? '👥' : '💬'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.chatName}>{displayName}</div>
                <div style={styles.chatMeta}>{memberCount} member{memberCount !== 1 ? 's' : ''}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getChatDisplayName(chat: Chat, members: readonly Member[], users: readonly User[], myIdentity: string): string {
  if (chat.name) return chat.name;
  if (!chat.isGroup) {
    const other = members.find(
      m => m.chatId === chat.id && m.userId.toHexString() !== myIdentity
    );
    if (other) {
      const user = users.find(u => u.identity.toHexString() === other.userId.toHexString());
      if (user) return user.username;
    }
  }
  return 'Unnamed Chat';
}

// ── Chat Window ─────────────────────────────────────────────────────────

function ChatWindow({
  chatId,
  messages,
  users,
  myIdentity,
  onSend,
}: {
  chatId: bigint;
  messages: readonly Message[];
  users: readonly User[];
  myIdentity: string;
  onSend: (content: string) => void;
}) {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const chatMessages = useMemo(
    () =>
      messages
        .filter(m => m.chatId === chatId)
        .sort((a, b) => {
          const aTime = a.createdAt.microsSinceUnixEpoch;
          const bTime = b.createdAt.microsSinceUnixEpoch;
          if (aTime < bTime) return -1;
          if (aTime > bTime) return 1;
          return 0;
        }),
    [messages, chatId]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSend(input.trim());
    setInput('');
  };

  const getUserName = (identity: { toHexString(): string }) => {
    const user = users.find(u => u.identity.toHexString() === identity.toHexString());
    return user?.username ?? 'Unknown';
  };

  const formatTime = (ts: { microsSinceUnixEpoch: bigint }) => {
    const date = new Date(Number(ts.microsSinceUnixEpoch / 1000n));
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={styles.chatWindow}>
      <div style={styles.messageArea}>
        {chatMessages.length === 0 && (
          <p style={{ color: '#999', textAlign: 'center', marginTop: '3rem' }}>
            No messages yet. Say hello!
          </p>
        )}
        {chatMessages.map(msg => {
          const isMine = msg.senderId.toHexString() === myIdentity;
          return (
            <div
              key={msg.id.toString()}
              style={{
                ...styles.messageBubbleRow,
                justifyContent: isMine ? 'flex-end' : 'flex-start',
              }}
            >
              <div
                style={{
                  ...styles.messageBubble,
                  backgroundColor: isMine ? '#1a73e8' : '#f1f3f4',
                  color: isMine ? '#fff' : '#111',
                }}
              >
                {!isMine && (
                  <div style={{ fontSize: '0.7rem', fontWeight: 600, marginBottom: '2px', color: '#1a73e8' }}>
                    {getUserName(msg.senderId)}
                  </div>
                )}
                <div>{msg.content}</div>
                <div
                  style={{
                    fontSize: '0.65rem',
                    textAlign: 'right',
                    marginTop: '4px',
                    opacity: 0.7,
                  }}
                >
                  {formatTime(msg.createdAt)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>
      <form onSubmit={handleSend} style={styles.inputBar}>
        <input
          style={styles.messageInput}
          placeholder="Type a message..."
          value={input}
          onChange={e => setInput(e.target.value)}
        />
        <button type="submit" style={styles.sendBtn}>Send</button>
      </form>
    </div>
  );
}

// ── New Chat Modal ──────────────────────────────────────────────────────

function NewChatModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string, isGroup: boolean) => void;
}) {
  const [chatName, setChatName] = useState('');
  const [isGroup, setIsGroup] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatName.trim()) return;
    onCreate(chatName.trim(), isGroup);
    onClose();
  };

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 1rem', color: '#111' }}>New Chat</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <input
            style={styles.input}
            placeholder="Chat name"
            value={chatName}
            onChange={e => setChatName(e.target.value)}
            autoFocus
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: '#333' }}>
            <input
              type="checkbox"
              checked={isGroup}
              onChange={e => setIsGroup(e.target.checked)}
            />
            Group chat
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} style={styles.secondaryBtn}>Cancel</button>
            <button type="submit" style={styles.primaryBtn}>Create</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Add Member Modal ────────────────────────────────────────────────────

function AddMemberModal({
  users,
  members,
  chatId,
  onClose,
  onAdd,
}: {
  users: readonly User[];
  members: readonly Member[];
  chatId: bigint;
  onClose: () => void;
  onAdd: (userId: string) => void;
}) {
  const chatMemberIds = useMemo(
    () => new Set(members.filter(m => m.chatId === chatId).map(m => m.userId.toHexString())),
    [members, chatId]
  );

  const availableUsers = users.filter(
    u => !chatMemberIds.has(u.identity.toHexString())
  );

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 1rem', color: '#111' }}>Add Member</h3>
        {availableUsers.length === 0 ? (
          <p style={{ color: '#666' }}>No available users to add.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto' }}>
            {availableUsers.map(user => (
              <div
                key={user.identity.toHexString()}
                style={styles.userItem}
                onClick={() => { onAdd(user.identity.toHexString()); onClose(); }}
              >
                <div style={styles.userAvatar}>{user.username[0]?.toUpperCase()}</div>
                <div>
                  <div style={{ fontWeight: 500, color: '#111' }}>{user.username}</div>
                  <div style={{ fontSize: '0.75rem', color: '#666' }}>{user.email}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button onClick={onClose} style={styles.secondaryBtn}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ── Main App ────────────────────────────────────────────────────────────

function App() {
  const conn = useSpacetimeDB();
  const { isActive: connected, identity } = conn;

  const [allUsers] = useTable(tables.user);
  const [allChats] = useTable(tables.chat);
  const [allMembers] = useTable(tables.member);
  const [allMessages] = useTable(tables.message);

  const registerUserReducer = useReducer(reducers.registerUser);
  const createChatReducer = useReducer(reducers.createChat);
  const sendMessageReducer = useReducer(reducers.sendMessage);
  const addMemberReducer = useReducer(reducers.addMember);

  const [activeChatId, setActiveChatId] = useState<bigint | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);

  const myIdentity = identity?.toHexString() ?? '';
  const currentUser = allUsers.find(u => u.identity.toHexString() === myIdentity);

  if (!connected) {
    return (
      <div style={styles.registerContainer}>
        <p style={{ color: '#666', fontSize: '1.1rem' }}>Connecting...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <RegisterScreen
        onRegister={(username, email) => registerUserReducer({ username, email })}
      />
    );
  }

  const activeChat = activeChatId !== null
    ? allChats.find(c => c.id === activeChatId)
    : null;

  return (
    <div style={styles.appContainer}>
      <Sidebar
        chats={allChats}
        members={allMembers}
        users={allUsers}
        myIdentity={myIdentity}
        activeChatId={activeChatId}
        onSelectChat={setActiveChatId}
        onCreateChat={() => setShowNewChat(true)}
      />

      <div style={styles.mainArea}>
        {activeChat ? (
          <>
            <div style={styles.chatHeader}>
              <div>
                <h3 style={{ margin: 0, color: '#111' }}>
                  {activeChat.name || getChatDisplayName(activeChat, allMembers, allUsers, myIdentity)}
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#666' }}>
                  {allMembers.filter(m => m.chatId === activeChatId).length} members
                </span>
              </div>
              <button onClick={() => setShowAddMember(true)} style={styles.secondaryBtn}>
                + Add Member
              </button>
            </div>
            <ChatWindow
              chatId={activeChatId!}
              messages={allMessages}
              users={allUsers}
              myIdentity={myIdentity}
              onSend={content => sendMessageReducer({ chatId: activeChatId!, content })}
            />
          </>
        ) : (
          <div style={styles.emptyState}>
            <div style={{ fontSize: '3rem' }}>💬</div>
            <h3 style={{ color: '#333', margin: '1rem 0 0.5rem' }}>Select a chat</h3>
            <p style={{ color: '#999' }}>Choose a conversation or start a new one</p>
          </div>
        )}
      </div>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onCreate={(name, isGroup) => createChatReducer({ name, isGroup })}
        />
      )}
      {showAddMember && activeChatId !== null && (
        <AddMemberModal
          users={allUsers}
          members={allMembers}
          chatId={activeChatId}
          onClose={() => setShowAddMember(false)}
          onAdd={userHex => {
            const user = allUsers.find(u => u.identity.toHexString() === userHex);
            if (user) addMemberReducer({ chatId: activeChatId, userId: user.identity });
          }}
        />
      )}
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  appContainer: {
    display: 'flex',
    height: '100vh',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    backgroundColor: '#fff',
    color: '#111',
  },

  // Sidebar
  sidebar: {
    width: '300px',
    minWidth: '300px',
    borderRight: '1px solid #e0e0e0',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#fafafa',
  },
  sidebarHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '1rem',
    borderBottom: '1px solid #e0e0e0',
  },
  newChatBtn: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    border: 'none',
    backgroundColor: '#1a73e8',
    color: '#fff',
    fontSize: '1.2rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatList: {
    flex: 1,
    overflowY: 'auto',
  },
  chatItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.75rem 1rem',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
  },
  chatAvatar: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    backgroundColor: '#e8f0fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '1.1rem',
    flexShrink: 0,
  },
  chatName: {
    fontWeight: 500,
    fontSize: '0.9rem',
    color: '#111',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  chatMeta: {
    fontSize: '0.75rem',
    color: '#888',
    marginTop: '2px',
  },

  // Main area
  mainArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  chatHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '0.75rem 1.25rem',
    borderBottom: '1px solid #e0e0e0',
    backgroundColor: '#fafafa',
  },
  chatWindow: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
  },
  messageArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '1rem 1.25rem',
  },
  messageBubbleRow: {
    display: 'flex',
    marginBottom: '0.5rem',
  },
  messageBubble: {
    maxWidth: '65%',
    padding: '0.5rem 0.75rem',
    borderRadius: '12px',
    fontSize: '0.9rem',
    lineHeight: 1.4,
    wordBreak: 'break-word',
  },
  inputBar: {
    display: 'flex',
    gap: '0.5rem',
    padding: '0.75rem 1.25rem',
    borderTop: '1px solid #e0e0e0',
    backgroundColor: '#fafafa',
  },
  messageInput: {
    flex: 1,
    padding: '0.6rem 0.75rem',
    borderRadius: '20px',
    border: '1px solid #ddd',
    fontSize: '0.9rem',
    outline: 'none',
    backgroundColor: '#fff',
  },
  sendBtn: {
    padding: '0.6rem 1.25rem',
    borderRadius: '20px',
    border: 'none',
    backgroundColor: '#1a73e8',
    color: '#fff',
    fontWeight: 500,
    cursor: 'pointer',
    fontSize: '0.85rem',
  },

  // Empty state
  emptyState: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Registration
  registerContainer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    backgroundColor: '#f5f5f5',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  registerCard: {
    backgroundColor: '#fff',
    padding: '2rem',
    borderRadius: '12px',
    boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
    width: '360px',
  },

  // Shared
  input: {
    padding: '0.6rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid #ddd',
    fontSize: '0.9rem',
    outline: 'none',
  },
  primaryBtn: {
    padding: '0.6rem 1.25rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#1a73e8',
    color: '#fff',
    fontWeight: 500,
    cursor: 'pointer',
    fontSize: '0.9rem',
  },
  secondaryBtn: {
    padding: '0.5rem 1rem',
    borderRadius: '8px',
    border: '1px solid #ddd',
    backgroundColor: '#fff',
    color: '#333',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },

  // Modal
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  modal: {
    backgroundColor: '#fff',
    padding: '1.5rem',
    borderRadius: '12px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
    width: '380px',
    maxHeight: '80vh',
    overflowY: 'auto',
  },

  // User item
  userItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.5rem 0.75rem',
    borderRadius: '8px',
    cursor: 'pointer',
    border: '1px solid #eee',
  },
  userAvatar: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    backgroundColor: '#e8f0fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
    color: '#1a73e8',
    fontSize: '0.85rem',
    flexShrink: 0,
  },
};

export default App;
