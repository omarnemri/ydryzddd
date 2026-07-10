import { useState, useEffect } from "react"
import { useSocket } from "@/lib/socket"
import { useListAllUsers, useUpdateMyStatus } from "@workspace/api-client-react"
import type { User } from "@workspace/api-client-react"
import { X } from "lucide-react"

interface PresenceInfo {
  presenceStatus: string
  statusMessage: string | null
}

const STATUS_COLORS: Record<string, string> = {
  online: "bg-green-500",
  idle: "bg-yellow-500",
  dnd: "bg-red-500",
  invisible: "bg-gray-500",
  offline: "bg-gray-500",
}

const STATUS_LABELS: Record<string, string> = {
  online: "ONLINE",
  idle: "IDLE",
  dnd: "DO NOT DISTURB",
  invisible: "OFFLINE",
  offline: "OFFLINE",
}

const STATUS_OPTIONS = [
  { value: "online", label: "Online", color: "bg-green-500" },
  { value: "idle", label: "Idle", color: "bg-yellow-500" },
  { value: "dnd", label: "Do Not Disturb", color: "bg-red-500" },
  { value: "invisible", label: "Invisible", color: "bg-gray-500" },
]

interface Props {
  currentUserId: number
}

export function MemberSidebar({ currentUserId }: Props) {
  const { socket } = useSocket()
  const { data: users } = useListAllUsers()
  const updateStatus = useUpdateMyStatus()
  const [presenceOverrides, setPresenceOverrides] = useState<Map<number, PresenceInfo>>(new Map())
  const [statusPickerOpen, setStatusPickerOpen] = useState(false)
  const [newStatusMessage, setNewStatusMessage] = useState("")

  useEffect(() => {
    if (!socket) return
    const handler = (data: { userId: number; presenceStatus: string; statusMessage: string | null }) => {
      setPresenceOverrides(prev => {
        const next = new Map(prev)
        next.set(data.userId, { presenceStatus: data.presenceStatus, statusMessage: data.statusMessage })
        return next
      })
    }
    socket.on("presence:update", handler)
    return () => { socket.off("presence:update", handler) }
  }, [socket])

  const getMergedUser = (user: User): User & { effectiveStatus: string } => {
    const override = presenceOverrides.get(user.id)
    return {
      ...user,
      presenceStatus: (override?.presenceStatus as any) ?? user.presenceStatus,
      statusMessage: override?.statusMessage ?? user.statusMessage,
      effectiveStatus: override?.presenceStatus ?? user.presenceStatus ?? "offline",
    }
  }

  const grouped = (() => {
    if (!users) return { online: [], idle: [], dnd: [], offline: [] }
    const merged = users.map(getMergedUser)
    return {
      online: merged.filter(u => u.effectiveStatus === "online"),
      idle: merged.filter(u => u.effectiveStatus === "idle"),
      dnd: merged.filter(u => u.effectiveStatus === "dnd"),
      offline: merged.filter(u => u.effectiveStatus === "offline" || u.effectiveStatus === "invisible"),
    }
  })()

  const handleSetStatus = (status: string) => {
    if (!socket) return
    socket.emit("presence:set", { presenceStatus: status, statusMessage: newStatusMessage || null })
    updateStatus.mutate({ data: { presenceStatus: status as any, statusMessage: newStatusMessage || null } })
    setStatusPickerOpen(false)
  }

  const renderGroup = (label: string, members: (User & { effectiveStatus: string })[]) => {
    if (members.length === 0) return null
    return (
      <div key={label} className="mb-4">
        <div className="px-3 mb-1 text-[10px] font-mono font-bold text-muted-foreground tracking-widest uppercase">
          {label} — {members.length}
        </div>
        {members.map(u => (
          <div
            key={u.id}
            className={`group flex items-center gap-2 px-3 py-1 transition-colors hover:bg-white/5 ${
              u.id === currentUserId ? "cursor-pointer" : ""
            }`}
            onClick={() => u.id === currentUserId && setStatusPickerOpen(p => !p)}
            title={u.id === currentUserId ? "Set your status" : undefined}
          >
            {/* Status dot */}
            <div className="relative flex-shrink-0">
              <div className="w-6 h-6 bg-muted text-[9px] font-mono font-bold flex items-center justify-center text-muted-foreground">
                {u.name.slice(0, 2).toUpperCase()}
              </div>
              <div className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-sidebar ${
                STATUS_COLORS[u.effectiveStatus] ?? STATUS_COLORS.offline
              }`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold truncate text-foreground/90">{u.name}</div>
              {u.statusMessage && (
                <div className="text-[10px] text-muted-foreground truncate">{u.statusMessage}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground font-mono overflow-hidden">
      <div className="flex-shrink-0 p-3 border-b border-sidebar-border">
        <div className="text-[10px] font-bold tracking-widest text-muted-foreground">OPERATIVES</div>
      </div>

      <div className="flex-1 overflow-y-auto py-3">
        {renderGroup("ONLINE", grouped.online)}
        {renderGroup("IDLE", grouped.idle)}
        {renderGroup("DO NOT DISTURB", grouped.dnd)}
        {renderGroup("OFFLINE", grouped.offline)}
      </div>

      {/* Status picker for current user */}
      {statusPickerOpen && (
        <div className="flex-shrink-0 border-t border-sidebar-border bg-sidebar p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold tracking-widest text-muted-foreground">SET STATUS</span>
            <button onClick={() => setStatusPickerOpen(false)} className="text-muted-foreground hover:text-foreground">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex flex-col gap-1 mb-2">
            {STATUS_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => handleSetStatus(opt.value)}
                className="flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-white/10 transition-colors text-left"
              >
                <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${opt.color}`} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
          <input
            type="text"
            value={newStatusMessage}
            onChange={e => setNewStatusMessage(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSetStatus("online")}
            placeholder="Custom status..."
            maxLength={100}
            className="w-full bg-background border border-border text-xs px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-foreground font-sans"
          />
        </div>
      )}
    </div>
  )
}
