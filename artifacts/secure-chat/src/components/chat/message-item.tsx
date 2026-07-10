import { useState } from "react"
import { format } from "date-fns"
import { useSocket } from "@/lib/socket"
import { Reply, Pencil, Trash2, Pin, Smile, Check, X, Paperclip } from "lucide-react"
import type { Message, User, Role } from "@workspace/api-client-react"

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "😡", "🎉", "🔥", "👀", "💯", "✅", "🚀"]

export function renderContent(content: string, allUsers: User[]): React.ReactNode {
  if (!content) return null
  const parts = content.split(/(@user:\d+|@everyone)/g)
  return parts.map((part, i) => {
    if (part === "@everyone") {
      return (
        <span key={i} className="bg-yellow-900/30 text-yellow-400 px-0.5 rounded-sm font-semibold">
          @everyone
        </span>
      )
    }
    const m = part.match(/^@user:(\d+)$/)
    if (m) {
      const u = allUsers.find(u => u.id === Number(m[1]))
      return (
        <span key={i} className="bg-indigo-900/30 text-indigo-400 px-0.5 rounded-sm font-semibold">
          @{u?.name ?? `user:${m[1]}`}
        </span>
      )
    }
    return <span key={i}>{part}</span>
  })
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}

interface Props {
  msg: Message
  replyToMsg?: Message | null
  isConsecutive: boolean
  isOwn: boolean
  canDelete: boolean
  canPin: boolean
  currentUserId: number
  allUsers: User[]
  roles: Role[]
  onReply: (msg: Message) => void
  onMessageUpdate: (msg: Message) => void
  onMessageDelete: (msgId: number) => void
}

export function MessageItem({
  msg, replyToMsg, isConsecutive, isOwn, canDelete, canPin,
  currentUserId, allUsers, roles, onReply, onMessageUpdate, onMessageDelete
}: Props) {
  const { socket } = useSocket()
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState(msg.content)
  const [showEmoji, setShowEmoji] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(false)

  const authorUser = allUsers.find(u => u.id === msg.userId)
  const authorRole = authorUser?.roleId ? roles.find(r => r.id === authorUser.roleId) : null

  const hasReacted = (emoji: string) =>
    msg.reactions?.find(r => r.emoji === emoji)?.userIds.includes(currentUserId) ?? false

  const handleReaction = (emoji: string) => {
    if (!socket) return
    const event = hasReacted(emoji) ? "reaction:remove" : "reaction:add"
    socket.emit(event, { messageId: msg.id, emoji })
    setShowEmoji(false)
  }

  const handleSaveEdit = () => {
    if (!socket || !editContent.trim()) return
    socket.emit("message:edit", { messageId: msg.id, content: editContent.trim() })
    setEditing(false)
  }

  const handleDelete = () => {
    if (!socket) return
    if (pendingDelete) {
      socket.emit("message:delete", { messageId: msg.id })
      onMessageDelete(msg.id)
    } else {
      setPendingDelete(true)
      setTimeout(() => setPendingDelete(false), 3000)
    }
  }

  const handlePin = () => {
    if (!socket) return
    socket.emit("message:pin", { messageId: msg.id, pinned: !msg.pinned })
  }

  const isImage = msg.attachmentType?.startsWith("image/")

  return (
    <div className={`group relative hover:bg-white/[0.025] transition-colors ${isConsecutive ? "py-0.5" : "pt-4 pb-0.5"} px-4`}>
      {/* Reply preview */}
      {replyToMsg && (
        <div className="flex items-center gap-1.5 ml-10 mb-1 text-xs text-muted-foreground pl-2 border-l-2 border-muted-foreground/30">
          <Reply className="w-3 h-3 flex-shrink-0" />
          <span className="font-bold truncate max-w-[80px]">{replyToMsg.userName}</span>
          <span className="truncate opacity-70">{replyToMsg.content || "[attachment]"}</span>
        </div>
      )}

      <div className="flex items-start gap-3">
        {/* Avatar */}
        <div className={`w-8 flex-shrink-0 ${isConsecutive ? "opacity-0 group-hover:opacity-100" : ""}`}>
          {!isConsecutive && (
            <div
              className="w-8 h-8 flex items-center justify-center text-[10px] font-bold font-mono bg-muted text-muted-foreground select-none"
              style={authorRole?.color ? { backgroundColor: `${authorRole.color}22`, color: authorRole.color } : undefined}
            >
              {msg.userName.slice(0, 2).toUpperCase()}
            </div>
          )}
          {isConsecutive && (
            <span className="text-[10px] text-muted-foreground font-mono leading-8 hidden group-hover:block">
              {format(new Date(msg.createdAt), "HH:mm")}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          {/* Header */}
          {!isConsecutive && (
            <div className="flex items-baseline gap-2 mb-0.5 flex-wrap">
              <span
                className="font-bold text-sm"
                style={authorRole?.color ? { color: authorRole.color } : undefined}
              >
                {msg.userName}
              </span>
              {authorRole && (
                <span
                  className="text-[9px] px-1 py-0 border rounded-sm font-mono uppercase tracking-wider leading-4"
                  style={{ color: authorRole.color, borderColor: `${authorRole.color}50` }}
                >
                  {authorRole.name}
                </span>
              )}
              <span className="text-[11px] text-muted-foreground font-mono">
                {format(new Date(msg.createdAt), "HH:mm")}
              </span>
              {msg.editedAt && (
                <span className="text-[10px] text-muted-foreground italic">(edited)</span>
              )}
              {msg.pinned && (
                <Pin className="w-3 h-3 text-yellow-500/70 inline-block" />
              )}
            </div>
          )}

          {/* Content */}
          {editing ? (
            <div className="flex flex-col gap-1.5 mt-1">
              <textarea
                autoFocus
                className="w-full bg-card border border-border p-2 text-sm font-sans resize-none focus:outline-none focus:ring-1 focus:ring-foreground rounded-none min-h-[60px]"
                value={editContent}
                onChange={e => setEditContent(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSaveEdit() }
                  if (e.key === "Escape") { setEditing(false); setEditContent(msg.content) }
                }}
              />
              <div className="flex items-center gap-3 text-xs font-mono">
                <button onClick={handleSaveEdit} className="flex items-center gap-1 hover:text-foreground text-muted-foreground">
                  <Check className="w-3 h-3" /> SAVE
                </button>
                <button onClick={() => { setEditing(false); setEditContent(msg.content) }} className="flex items-center gap-1 hover:text-foreground text-muted-foreground">
                  <X className="w-3 h-3" /> CANCEL
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm leading-relaxed whitespace-pre-wrap break-words text-foreground/90">
              {renderContent(msg.content, allUsers)}
            </div>
          )}

          {/* Attachment */}
          {msg.attachmentUrl && (
            <div className="mt-2">
              {isImage ? (
                <img
                  src={msg.attachmentUrl}
                  alt={msg.attachmentName ?? "attachment"}
                  className="max-w-sm max-h-64 object-contain border border-border cursor-pointer hover:opacity-90 transition-opacity"
                  onClick={() => window.open(msg.attachmentUrl!, "_blank")}
                />
              ) : (
                <a
                  href={msg.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={msg.attachmentName ?? true}
                  className="inline-flex items-center gap-2 text-xs font-mono border border-border px-3 py-2 hover:bg-muted transition-colors max-w-xs"
                >
                  <Paperclip className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{msg.attachmentName ?? "file"}</span>
                  {msg.attachmentSize != null && (
                    <span className="text-muted-foreground flex-shrink-0">({formatBytes(msg.attachmentSize)})</span>
                  )}
                </a>
              )}
            </div>
          )}

          {/* Reactions */}
          {msg.reactions && msg.reactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {msg.reactions.map(r => (
                <button
                  key={r.emoji}
                  onClick={() => handleReaction(r.emoji)}
                  className={`flex items-center gap-1 px-1.5 py-0.5 text-xs border transition-colors ${
                    hasReacted(r.emoji)
                      ? "border-indigo-500/50 bg-indigo-500/15 text-foreground"
                      : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                  }`}
                >
                  <span>{r.emoji}</span>
                  <span className="font-mono text-[10px] leading-none">{r.userIds.length}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hover toolbar */}
      <div className="absolute right-4 -top-3 invisible group-hover:visible flex items-center bg-card border border-border shadow-lg z-10">
        <button
          onClick={() => onReply(msg)}
          className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          title="Reply"
        >
          <Reply className="w-3.5 h-3.5" />
        </button>

        <div className="relative">
          <button
            onClick={() => setShowEmoji(p => !p)}
            className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Add reaction"
          >
            <Smile className="w-3.5 h-3.5" />
          </button>
          {showEmoji && (
            <div className="absolute right-0 top-full mt-1 bg-card border border-border p-1.5 grid grid-cols-6 gap-0.5 z-20 shadow-xl">
              {QUICK_EMOJIS.map(e => (
                <button
                  key={e}
                  onClick={() => handleReaction(e)}
                  className="text-base p-1 hover:bg-muted transition-colors rounded-sm w-8 h-8 flex items-center justify-center"
                >
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>

        {canPin && (
          <button
            onClick={handlePin}
            className={`p-1.5 hover:bg-muted transition-colors ${msg.pinned ? "text-yellow-400" : "text-muted-foreground hover:text-foreground"}`}
            title={msg.pinned ? "Unpin" : "Pin"}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
        )}

        {isOwn && !editing && (
          <button
            onClick={() => { setEditing(true); setEditContent(msg.content) }}
            className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Edit"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}

        {canDelete && (
          <button
            onClick={handleDelete}
            className={`p-1.5 hover:bg-muted transition-colors ${pendingDelete ? "text-red-500" : "text-muted-foreground hover:text-red-400"}`}
            title={pendingDelete ? "Click again to confirm" : "Delete"}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
