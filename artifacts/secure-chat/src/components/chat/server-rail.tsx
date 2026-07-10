import { MessageSquare, Compass } from "lucide-react"

interface Server {
  id: string
  name: string
  initials: string
  isActive: boolean
  onClick?: () => void
}

interface Props {
  servers?: Server[]
  onDMClick?: () => void
  onDiscoverClick?: () => void
}

export function ServerRail({ servers = [], onDMClick, onDiscoverClick }: Props) {
  return (
    <div className="flex flex-col items-center w-14 flex-shrink-0 bg-sidebar border-r border-sidebar-border py-3 gap-2 overflow-y-auto">
      {/* DM Button */}
      <button
        onClick={onDMClick}
        title="Direct Messages"
        className="w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
      >
        <MessageSquare className="w-5 h-5" />
      </button>

      {/* Separator */}
      <div className="w-6 h-px bg-sidebar-border flex-shrink-0" />

      {/* Server icons */}
      {servers.map(server => (
        <button
          key={server.id}
          onClick={server.onClick}
          title={server.name}
          className={`w-10 h-10 flex items-center justify-center text-[11px] font-bold font-mono transition-all relative flex-shrink-0 ${
            server.isActive
              ? "bg-foreground text-background"
              : "bg-sidebar-accent text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          {/* Active indicator */}
          {server.isActive && (
            <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-5 bg-foreground" />
          )}
          {server.initials}
        </button>
      ))}

      {/* Discover button — pushed to bottom */}
      <div className="flex-1" />
      <div className="w-6 h-px bg-sidebar-border flex-shrink-0" />
      <button
        onClick={onDiscoverClick}
        title="Discover"
        className="w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
      >
        <Compass className="w-5 h-5" />
      </button>
    </div>
  )
}
