import { useState, useEffect, useRef, useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useLocation } from "wouter"
import {
  useGetCurrentUser,
  useListMessages,
  useListChannels,
  useListAllUsers,
  useListRoles,
  useLogout,
  getListMessagesQueryKey,
  getSearchAllMessagesQueryKey,
} from "@workspace/api-client-react"
import { useSocket } from "@/lib/socket"
import { AuthGuard } from "@/components/auth-guard"
import { ChannelSidebar } from "@/components/chat/channel-sidebar"
import { MemberSidebar } from "@/components/chat/member-sidebar"
import { MessageItem } from "@/components/chat/message-item"
import { Composer } from "@/components/chat/composer"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Menu, Hash, Volume2, Search, X, Users } from "lucide-react"
import { useSearchAllMessages } from "@workspace/api-client-react"
import { format } from "date-fns"
import type { Message } from "@workspace/api-client-react"

function ChatContent() {
  const [, setLocation] = useLocation()
  const { data: user } = useGetCurrentUser()
  const { data: allUsers } = useListAllUsers()
  const { data: channels } = useListChannels()
  const { data: roles } = useListRoles()
  const logout = useLogout()
  const { socket, isConnected } = useSocket()
  const queryClient = useQueryClient()

  const [activeChannelId, setActiveChannelId] = useState<number | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [showMemberSidebar, setShowMemberSidebar] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 350)
    return () => clearTimeout(t)
  }, [searchQuery])

  const { data: searchResults } = useSearchAllMessages(
    { q: debouncedSearch },
    { query: { enabled: debouncedSearch.trim().length >= 2, queryKey: getSearchAllMessagesQueryKey({ q: debouncedSearch }) } }
  )

  const { data: messagesData } = useListMessages(
    activeChannelId as number,
    { query: { enabled: !!activeChannelId, queryKey: getListMessagesQueryKey(activeChannelId as number) } }
  )

  // Socket: real-time message events
  useEffect(() => {
    if (!socket || !isConnected || !activeChannelId) return

    socket.emit("channel:join", { channelId: activeChannelId })

    const updateCache = (updated: any) => {
      queryClient.setQueryData(getListMessagesQueryKey(activeChannelId), (old: any) => {
        if (!old) return old
        return old.map((m: any) => m.id === updated.id ? updated : m)
      })
    }

    const handleNew = (msg: any) => {
      if (msg.channelId !== activeChannelId) return
      queryClient.setQueryData(getListMessagesQueryKey(activeChannelId), (old: any) => {
        if (!old) return [msg]
        if (old.some((m: any) => m.id === msg.id)) return old
        return [...old, msg]
      })
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50)
    }

    const handleDelete = ({ id }: { id: number }) => {
      queryClient.setQueryData(getListMessagesQueryKey(activeChannelId), (old: any) =>
        old ? old.filter((m: any) => m.id !== id) : old
      )
    }

    socket.on("message:new", handleNew)
    socket.on("message:edit", updateCache)
    socket.on("message:pin", updateCache)
    socket.on("message:reactions", updateCache)
    socket.on("message:delete", handleDelete)

    return () => {
      socket.off("message:new", handleNew)
      socket.off("message:edit", updateCache)
      socket.off("message:pin", updateCache)
      socket.off("message:reactions", updateCache)
      socket.off("message:delete", handleDelete)
    }
  }, [socket, isConnected, activeChannelId, queryClient])

  // Scroll to bottom on initial load
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView()
  }, [messagesData])

  // Compute user permissions
  const userRole = user?.roleId ? roles?.find(r => r.id === user.roleId) : null
  const userPerms: string[] = user?.role === "admin"
    ? ["manage_channels", "manage_roles", "kick_members", "pin_messages", "manage_messages"]
    : (userRole?.permissions ?? [])
  const canManageChannels = user?.role === "admin" || userPerms.includes("manage_channels")
  const canPinMessages = user?.role === "admin" || userPerms.includes("pin_messages")
  const canManageMessages = user?.role === "admin" || userPerms.includes("manage_messages")

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => { queryClient.clear(); setLocation("/login") }
    })
  }

  // Build a lookup map for reply-to messages
  const messagesById = useMemo(() => {
    const map = new Map<number, Message>()
    messagesData?.forEach(m => map.set(m.id, m as Message))
    return map
  }, [messagesData])

  // Derive active channel from the live useListChannels data
  const activeChannel = channels?.find(c => c.id === activeChannelId)

  const SidebarSheet = () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden rounded-none -ml-2">
          <Menu className="w-5 h-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 p-0 border-r-0">
        <ChannelSidebar
          activeChannelId={activeChannelId}
          onChannelSelect={id => { setActiveChannelId(id); setReplyTo(null) }}
          currentUser={user}
          canManageChannels={canManageChannels}
          onLogout={handleLogout}
        />
      </SheetContent>
    </Sheet>
  )

  return (
    <div className="flex h-[100dvh] w-full bg-background text-foreground overflow-hidden font-sans">
      {/* Desktop: Left sidebar */}
      <div className="hidden md:block w-60 flex-shrink-0 border-r border-border">
        <ChannelSidebar
          activeChannelId={activeChannelId}
          onChannelSelect={id => { setActiveChannelId(id); setReplyTo(null) }}
          currentUser={user}
          canManageChannels={canManageChannels}
          onLogout={handleLogout}
        />
      </div>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 flex-shrink-0 border-b border-border flex items-center px-4 gap-3 bg-card">
          <SidebarSheet />

          {activeChannel && (
            <div className="flex items-center gap-2 font-mono text-sm font-bold tracking-wide min-w-0">
              {activeChannel.type === "voice"
                ? <Volume2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                : <Hash className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              }
              <span className="truncate">{activeChannel.name}</span>
              {activeChannel.topic && (
                <span className="hidden lg:block text-muted-foreground font-normal text-xs border-l border-border pl-3 truncate max-w-[200px]">
                  {activeChannel.topic}
                </span>
              )}
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {/* Connection status */}
            <span className={`hidden sm:flex items-center gap-1.5 text-xs font-mono ${isConnected ? "text-foreground" : "opacity-50 animate-pulse"}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-green-500" : "bg-muted-foreground"}`} />
              {isConnected ? "ONLINE" : "RECONNECTING..."}
            </span>

            {/* Search toggle */}
            <button
              onClick={() => { setSearchOpen(p => !p); if (searchOpen) setSearchQuery("") }}
              className={`p-1.5 transition-colors rounded-none ${searchOpen ? "text-foreground bg-muted" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
              title="Search messages"
            >
              {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            {/* Toggle member sidebar */}
            <button
              onClick={() => setShowMemberSidebar(p => !p)}
              className={`hidden lg:block p-1.5 transition-colors rounded-none ${showMemberSidebar ? "text-foreground bg-muted" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
              title="Toggle member list"
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Search panel */}
        {searchOpen && (
          <div className="flex-shrink-0 border-b border-border bg-card">
            <div className="px-4 py-2">
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search messages..."
                className="w-full bg-background border border-border px-3 py-2 text-sm font-sans focus:outline-none focus:ring-1 focus:ring-foreground"
              />
            </div>
            {debouncedSearch.trim().length >= 2 && (
              <div className="max-h-64 overflow-y-auto border-t border-border divide-y divide-border">
                {!searchResults || searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-muted-foreground font-mono">[ NO RESULTS ]</div>
                ) : (
                  searchResults.slice(0, 20).map(msg => {
                    const ch = channels?.find(c => c.id === msg.channelId)
                    return (
                      <button
                        key={msg.id}
                        className="w-full text-left px-4 py-2.5 hover:bg-muted transition-colors"
                        onClick={() => {
                          setActiveChannelId(msg.channelId)
                          setSearchOpen(false)
                          setSearchQuery("")
                        }}
                      >
                        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mb-0.5">
                          <Hash className="w-3 h-3" />
                          <span>{ch?.name ?? `channel:${msg.channelId}`}</span>
                          <span className="ml-auto">{format(new Date(msg.createdAt), "MMM d, HH:mm")}</span>
                        </div>
                        <div className="text-xs font-bold">{msg.userName}</div>
                        <div className="text-sm text-muted-foreground truncate">{msg.content}</div>
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Messages + Composer */}
        <div className="flex-1 flex flex-col min-h-0">
          {activeChannelId ? (
            <>
              <div className="flex-1 overflow-y-auto py-2">
                {messagesData?.length === 0 && (
                  <div className="flex items-center justify-center h-full text-xs text-muted-foreground font-mono">
                    [ NO MESSAGES YET — TRANSMIT FIRST ]
                  </div>
                )}
                {messagesData?.map((msg, idx) => {
                  const prev = idx > 0 ? messagesData[idx - 1] : undefined
                  const isConsecutive = !!prev &&
                    prev.userId === msg.userId &&
                    new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 300_000
                  const isOwn = msg.userId === user?.id
                  const canDelete = isOwn || canManageMessages
                  const replyToMsg = msg.replyToId ? (messagesById.get(msg.replyToId) ?? null) : null

                  return (
                    <MessageItem
                      key={msg.id}
                      msg={msg as Message}
                      replyToMsg={replyToMsg}
                      isConsecutive={isConsecutive}
                      isOwn={isOwn}
                      canDelete={canDelete}
                      canPin={canPinMessages}
                      currentUserId={user?.id ?? 0}
                      allUsers={allUsers ?? []}
                      roles={roles ?? []}
                      onReply={setReplyTo}
                      onMessageUpdate={updated => {
                        queryClient.setQueryData(getListMessagesQueryKey(activeChannelId), (old: any) =>
                          old ? old.map((m: any) => m.id === updated.id ? updated : m) : old
                        )
                      }}
                      onMessageDelete={id => {
                        queryClient.setQueryData(getListMessagesQueryKey(activeChannelId), (old: any) =>
                          old ? old.filter((m: any) => m.id !== id) : old
                        )
                      }}
                    />
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              <Composer
                activeChannel={activeChannel}
                isConnected={isConnected}
                replyTo={replyTo}
                onClearReply={() => setReplyTo(null)}
                allUsers={allUsers ?? []}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center font-mono text-muted-foreground text-xs space-y-2">
                <div className="text-2xl opacity-20">▋</div>
                <div>SELECT A CHANNEL TO BEGIN</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Desktop: Right member sidebar */}
      {showMemberSidebar && (
        <div className="hidden lg:block w-48 flex-shrink-0 border-l border-border">
          <MemberSidebar currentUserId={user?.id ?? 0} />
        </div>
      )}
    </div>
  )
}

export default function Chat() {
  return (
    <AuthGuard>
      <ChatContent />
    </AuthGuard>
  )
}
