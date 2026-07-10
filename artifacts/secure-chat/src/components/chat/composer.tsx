import { useState, useRef, useCallback, useEffect } from "react"
import { useSocket } from "@/lib/socket"
import { Send, Paperclip, X } from "lucide-react"
import { useRequestUploadUrl } from "@workspace/api-client-react"
import type { Channel, Message, User } from "@workspace/api-client-react"

interface PendingAttachment {
  url: string
  name: string
  type: string
  size: number
}

interface Props {
  activeChannel: Channel | undefined
  isConnected: boolean
  replyTo: Message | null
  onClearReply: () => void
  allUsers: User[]
}

export function Composer({ activeChannel, isConnected, replyTo, onClearReply, allUsers }: Props) {
  const { socket } = useSocket()
  const [text, setText] = useState("")
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { mutateAsync: requestUploadUrl } = useRequestUploadUrl()

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  const filteredUsers = mentionQuery !== null
    ? allUsers.filter(u => u.name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 8)
    : []

  const detectMention = useCallback((value: string, cursorPos: number) => {
    const textBeforeCursor = value.slice(0, cursorPos)
    const match = textBeforeCursor.match(/@(\w*)$/)
    if (match) {
      setMentionQuery(match[1])
      setMentionIndex(0)
    } else {
      setMentionQuery(null)
    }
  }, [])

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value)
    detectMention(e.target.value, e.target.selectionStart)
  }

  const insertMention = (user: User) => {
    const el = textareaRef.current
    if (!el) return
    const cursorPos = el.selectionStart
    const textBeforeCursor = text.slice(0, cursorPos)
    const match = textBeforeCursor.match(/@(\w*)$/)
    if (!match) return

    const before = text.slice(0, cursorPos - match[0].length)
    const after = text.slice(cursorPos)
    const newText = `${before}@user:${user.id} ${after}`
    setText(newText)
    setMentionQuery(null)

    // Move cursor after inserted mention
    setTimeout(() => {
      const newPos = before.length + `@user:${user.id} `.length
      el.setSelectionRange(newPos, newPos)
      el.focus()
    }, 0)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery !== null && filteredUsers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setMentionIndex(i => (i + 1) % filteredUsers.length)
        return
      }
      if (e.key === "ArrowUp") {
        e.preventDefault()
        setMentionIndex(i => (i - 1 + filteredUsers.length) % filteredUsers.length)
        return
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault()
        insertMention(filteredUsers[mentionIndex])
        return
      }
      if (e.key === "Escape") {
        setMentionQuery(null)
        return
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
    if (e.key === "Escape" && replyTo) {
      onClearReply()
    }
  }

  const handleSend = () => {
    if (!socket || !isConnected || !activeChannel) return
    const content = text.trim()
    if (!content && !pendingAttachment) return

    socket.emit("message:send", {
      channelId: activeChannel.id,
      content,
      replyToId: replyTo?.id ?? null,
      attachmentUrl: pendingAttachment?.url ?? null,
      attachmentName: pendingAttachment?.name ?? null,
      attachmentType: pendingAttachment?.type ?? null,
      attachmentSize: pendingAttachment?.size ?? null,
    })
    setText("")
    setPendingAttachment(null)
    setUploadError(null)
    onClearReply()
    setTimeout(() => {
      const el = textareaRef.current
      if (el) { el.style.height = "auto" }
    }, 0)
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!fileInputRef.current) return
    fileInputRef.current.value = ""
    if (!file) return

    setUploading(true)
    setUploadError(null)
    try {
      const resp = await requestUploadUrl({
        data: { name: file.name, size: file.size, contentType: file.type || "application/octet-stream" }
      })
      await fetch(resp.uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type || "application/octet-stream" },
      })
      // objectPath = "/objects/uploads/uuid" → served at /api/storage/objects/uploads/uuid
      const servePath = `/api/storage/objects${resp.objectPath.slice("/objects".length)}`
      setPendingAttachment({ url: servePath, name: file.name, type: file.type, size: file.size })
    } catch {
      setUploadError("File upload unavailable — Object Storage not configured.")
    } finally {
      setUploading(false)
    }
  }

  const canSend = isConnected && !!activeChannel && (text.trim().length > 0 || !!pendingAttachment) && !uploading

  return (
    <div className="flex-shrink-0 px-4 pb-4 pt-2">
      {/* Reply bar */}
      {replyTo && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50 border border-border border-b-0 text-xs font-mono">
          <span className="text-muted-foreground">
            Replying to <span className="text-foreground font-bold">{replyTo.userName}</span>
          </span>
          <button onClick={onClearReply} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Attachment preview */}
      {pendingAttachment && (
        <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 border border-border border-b-0 text-xs font-mono">
          <Paperclip className="w-3 h-3 flex-shrink-0 text-muted-foreground" />
          <span className="truncate text-foreground">{pendingAttachment.name}</span>
          <button onClick={() => setPendingAttachment(null)} className="ml-auto text-muted-foreground hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload error */}
      {uploadError && (
        <div className="px-3 py-1.5 bg-destructive/10 border border-destructive/30 border-b-0 text-xs font-mono text-destructive">
          {uploadError}
        </div>
      )}

      {/* @mention dropdown */}
      {mentionQuery !== null && filteredUsers.length > 0 && (
        <div className="border border-border bg-card shadow-lg mb-0">
          {filteredUsers.map((u, i) => (
            <button
              key={u.id}
              onMouseDown={e => { e.preventDefault(); insertMention(u) }}
              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs font-mono text-left transition-colors ${
                i === mentionIndex ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              <span className="font-bold">{u.name}</span>
              <span className="opacity-50 text-[10px]">{u.email}</span>
            </button>
          ))}
        </div>
      )}

      {/* Input row */}
      <div className={`flex items-end gap-0 bg-card border border-border focus-within:ring-1 focus-within:ring-foreground transition-all ${replyTo || pendingAttachment || uploadError ? "border-t-0" : ""}`}>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileSelect}
          accept="image/*,application/pdf,.doc,.docx,.txt,.zip,.tar,.gz"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!isConnected || !activeChannel || uploading}
          className="p-3 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 flex-shrink-0"
          title="Attach file"
        >
          {uploading ? (
            <div className="w-4 h-4 border border-foreground/30 border-t-foreground rounded-full animate-spin" />
          ) : (
            <Paperclip className="w-4 h-4" />
          )}
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={activeChannel ? `Transmit to #${activeChannel.name}` : "Select a channel..."}
          disabled={!activeChannel || !isConnected}
          className="flex-1 bg-transparent border-0 focus:outline-none text-sm py-3 px-1 font-sans placeholder:text-muted-foreground disabled:opacity-50 resize-none overflow-y-auto leading-relaxed"
          style={{ minHeight: "44px", maxHeight: "160px" }}
        />

        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className="p-3 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 flex-shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
