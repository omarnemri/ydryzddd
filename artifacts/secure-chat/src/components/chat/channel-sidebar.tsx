import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Link } from "wouter"
import {
  useListChannels, useListCategories, useCreateChannel, useCreateCategory,
  useUpdateChannel, useDeleteChannel,
  getListChannelsQueryKey, getListCategoriesQueryKey,
  useLogout,
} from "@workspace/api-client-react"
import type { User, Channel, Category } from "@workspace/api-client-react"
import { Hash, Volume2, Plus, ChevronDown, ChevronRight, Settings, LogOut, Pencil, Trash2, X, Check, Settings2 } from "lucide-react"

interface Props {
  activeChannelId: number | null
  onChannelSelect: (id: number) => void
  currentUser: User | undefined
  canManageChannels: boolean
  onLogout: () => void
}

type ChannelType = "text" | "voice"

interface ChannelFormState {
  name: string
  type: ChannelType
  topic: string
  categoryId: string
}

export function ChannelSidebar({ activeChannelId, onChannelSelect, currentUser, canManageChannels, onLogout }: Props) {
  const queryClient = useQueryClient()
  const { data: channels } = useListChannels()
  const { data: categories } = useListCategories()
  const createChannel = useCreateChannel()
  const createCategory = useCreateCategory()
  const updateChannel = useUpdateChannel()
  const deleteChannel = useDeleteChannel()

  const [collapsed, setCollapsed] = useState<Set<number | "uncategorized">>(new Set())
  const [showCreateChannel, setShowCreateChannel] = useState(false)
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null)
  const [showCreateCategory, setShowCreateCategory] = useState(false)
  const [channelForm, setChannelForm] = useState<ChannelFormState>({ name: "", type: "text", topic: "", categoryId: "" })
  const [categoryName, setCategoryName] = useState("")
  const [hoveredChannelId, setHoveredChannelId] = useState<number | null>(null)

  const toggleCollapsed = (key: number | "uncategorized") => {
    setCollapsed(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault()
    if (!channelForm.name.trim()) return
    const payload = {
      name: channelForm.name.trim(),
      type: channelForm.type as any,
      topic: channelForm.topic.trim() || undefined,
      categoryId: channelForm.categoryId ? Number(channelForm.categoryId) : null,
    }
    if (editingChannelId) {
      updateChannel.mutate(
        { id: editingChannelId, data: payload as any },
        {
          onSuccess: (updated) => {
            queryClient.setQueryData(getListChannelsQueryKey(), (old: any) =>
              old ? old.map((c: any) => c.id === updated.id ? updated : c) : [updated]
            )
            resetForm()
          }
        }
      )
    } else {
      createChannel.mutate(
        { data: payload as any },
        {
          onSuccess: (newCh) => {
            queryClient.setQueryData(getListChannelsQueryKey(), (old: any) =>
              old ? [...old, newCh] : [newCh]
            )
            onChannelSelect(newCh.id)
            resetForm()
          }
        }
      )
    }
  }

  const handleDeleteChannel = (ch: Channel) => {
    if (!window.confirm(`Delete #${ch.name}?`)) return
    deleteChannel.mutate(
      { id: ch.id },
      {
        onSuccess: () => {
          queryClient.setQueryData(getListChannelsQueryKey(), (old: any) =>
            old ? old.filter((c: any) => c.id !== ch.id) : []
          )
        }
      }
    )
  }

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault()
    if (!categoryName.trim()) return
    createCategory.mutate(
      { data: { name: categoryName.trim() } },
      {
        onSuccess: (newCat) => {
          queryClient.setQueryData(getListCategoriesQueryKey(), (old: any) =>
            old ? [...old, newCat] : [newCat]
          )
          setCategoryName("")
          setShowCreateCategory(false)
        }
      }
    )
  }

  const openEdit = (ch: Channel) => {
    setEditingChannelId(ch.id)
    setChannelForm({
      name: ch.name,
      type: (ch.type as ChannelType) ?? "text",
      topic: ch.topic ?? "",
      categoryId: ch.categoryId ? String(ch.categoryId) : "",
    })
    setShowCreateChannel(true)
  }

  const resetForm = () => {
    setShowCreateChannel(false)
    setEditingChannelId(null)
    setChannelForm({ name: "", type: "text", topic: "", categoryId: "" })
  }

  // Group channels
  const byCategory = new Map<number | null, Channel[]>()
  channels?.forEach(ch => {
    const key = ch.categoryId ?? null
    byCategory.set(key, [...(byCategory.get(key) ?? []), ch])
  })
  const uncategorized = byCategory.get(null) ?? []
  const categorized = categories ?? []

  const renderChannel = (ch: Channel) => {
    const isActive = ch.id === activeChannelId
    const isHovered = hoveredChannelId === ch.id
    return (
      <div
        key={ch.id}
        className="relative group/ch"
        onMouseEnter={() => setHoveredChannelId(ch.id)}
        onMouseLeave={() => setHoveredChannelId(null)}
      >
        <button
          onClick={() => onChannelSelect(ch.id)}
          className={`w-full flex items-center gap-2 px-2 py-1 text-sm text-left transition-colors ${
            isActive
              ? "bg-sidebar-accent text-sidebar-accent-foreground font-bold border-l-2 border-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground border-l-2 border-transparent"
          }`}
        >
          {ch.type === "voice"
            ? <Volume2 className="w-3.5 h-3.5 flex-shrink-0 opacity-60" />
            : <Hash className="w-3.5 h-3.5 flex-shrink-0 opacity-60" />
          }
          <span className="truncate flex-1">{ch.name}</span>
        </button>
        {canManageChannels && isHovered && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            <button
              onClick={e => { e.stopPropagation(); openEdit(ch) }}
              className="p-0.5 hover:text-foreground text-muted-foreground"
              title="Edit channel"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              onClick={e => { e.stopPropagation(); handleDeleteChannel(ch) }}
              className="p-0.5 hover:text-red-400 text-muted-foreground"
              title="Delete channel"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    )
  }

  const renderSection = (label: string, key: number | "uncategorized", chs: Channel[]) => {
    const isCollapsed = collapsed.has(key)
    return (
      <div key={String(key)} className="mb-1">
        <button
          onClick={() => toggleCollapsed(key)}
          className="w-full px-2 py-1 flex items-center gap-1 text-[10px] font-bold text-muted-foreground tracking-widest uppercase hover:text-foreground transition-colors"
        >
          {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span className="truncate">{label}</span>
        </button>
        {!isCollapsed && <div className="pl-2">{chs.map(renderChannel)}</div>}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground font-mono overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 p-4 border-b border-sidebar-border flex items-center justify-between">
        <div className="font-bold tracking-widest text-sm flex items-center gap-2">
          <div className="w-2 h-2 bg-foreground rounded-full animate-pulse" />
          SECURE_CHAT
        </div>
      </div>

      {/* Channel list */}
      <div className="flex-1 overflow-y-auto py-3">
        {/* Channels header with add button */}
        <div className="px-3 mb-1 flex items-center justify-between text-[10px] font-bold text-muted-foreground tracking-widest">
          <span>CHANNELS</span>
          {canManageChannels && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => { resetForm(); setShowCreateChannel(p => !p) }}
                className="hover:text-foreground transition-colors"
                title="Add channel"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Create / edit channel form */}
        {showCreateChannel && canManageChannels && (
          <form onSubmit={handleCreateChannel} className="mx-2 mb-3 p-2 border border-border bg-card space-y-2">
            <div className="text-[10px] font-bold text-muted-foreground">
              {editingChannelId ? "EDIT CHANNEL" : "NEW CHANNEL"}
            </div>
            <input
              autoFocus
              value={channelForm.name}
              onChange={e => setChannelForm(f => ({ ...f, name: e.target.value }))}
              placeholder="channel-name"
              className="w-full bg-background border border-border px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground"
            />
            <input
              value={channelForm.topic}
              onChange={e => setChannelForm(f => ({ ...f, topic: e.target.value }))}
              placeholder="Topic (optional)"
              className="w-full bg-background border border-border px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground"
            />
            <div className="flex items-center gap-3 text-[10px]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" checked={channelForm.type === "text"} onChange={() => setChannelForm(f => ({ ...f, type: "text" }))} className="accent-foreground" />
                <Hash className="w-3 h-3" /> TEXT
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" checked={channelForm.type === "voice"} onChange={() => setChannelForm(f => ({ ...f, type: "voice" }))} className="accent-foreground" />
                <Volume2 className="w-3 h-3" /> VOICE
              </label>
            </div>
            {categories && categories.length > 0 && (
              <select
                value={channelForm.categoryId}
                onChange={e => setChannelForm(f => ({ ...f, categoryId: e.target.value }))}
                className="w-full bg-background border border-border px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground"
              >
                <option value="">No category</option>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            )}
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-foreground text-background py-1 text-[10px] font-bold hover:opacity-90 transition-opacity">
                {editingChannelId ? "SAVE" : "CREATE"}
              </button>
              <button type="button" onClick={resetForm} className="px-2 border border-border text-[10px] hover:bg-muted transition-colors">
                <X className="w-3 h-3" />
              </button>
            </div>
          </form>
        )}

        {/* Categorized channels */}
        {categorized.map(cat => {
          const chs = byCategory.get(cat.id) ?? []
          return renderSection(cat.name, cat.id, chs)
        })}

        {/* Uncategorized */}
        {uncategorized.length > 0 && categorized.length > 0
          ? renderSection("GENERAL", "uncategorized", uncategorized)
          : uncategorized.map(renderChannel)
        }

        {/* Add category (admin) */}
        {canManageChannels && (
          <div className="px-2 mt-3">
            {showCreateCategory ? (
              <form onSubmit={handleCreateCategory} className="flex gap-1">
                <input
                  autoFocus
                  value={categoryName}
                  onChange={e => setCategoryName(e.target.value)}
                  placeholder="Category name"
                  className="flex-1 bg-background border border-border px-2 py-1 text-[10px] font-mono focus:outline-none focus:ring-1 focus:ring-foreground"
                />
                <button type="submit" className="px-1.5 border border-border hover:bg-muted transition-colors">
                  <Check className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => setShowCreateCategory(false)} className="px-1.5 border border-border hover:bg-muted transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </form>
            ) : (
              <button
                onClick={() => setShowCreateCategory(true)}
                className="text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> ADD CATEGORY
              </button>
            )}
          </div>
        )}
      </div>

      {/* User info */}
      <div className="flex-shrink-0 p-3 border-t border-sidebar-border bg-sidebar-primary text-sidebar-primary-foreground text-xs">
        <div className="flex items-center justify-between">
          <div className="truncate flex-1 min-w-0 pr-2">
            <div className="font-bold truncate">{currentUser?.name}</div>
            <div className="opacity-60 text-[10px] truncate">{currentUser?.email}</div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {currentUser?.role === "admin" && (
              <Link href="/admin">
                <button className="p-1.5 hover:bg-white/10 transition-colors" title="Admin Console">
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
              </Link>
            )}
            <button
              onClick={onLogout}
              className="p-1.5 hover:bg-white/10 transition-colors text-destructive"
              title="Disconnect"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
