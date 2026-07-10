import { useState } from "react"
import { useGetCurrentUser, useUpdateMyStatus } from "@workspace/api-client-react"
import { useSocket } from "@/lib/socket"
import { Settings, Shield, User as UserIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Link } from "wouter"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export function SettingsMenu() {
  const { data: user } = useGetCurrentUser()
  const updateStatus = useUpdateMyStatus()
  const { socket } = useSocket()
  
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || "")
  const [isStatusDialogOpen, setIsStatusDialogOpen] = useState(false)

  if (!user) return null

  const handlePresenceChange = (value: string) => {
    socket?.emit("presence:set", { presenceStatus: value })
  }

  const handleStatusMessageSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    socket?.emit("presence:set", { statusMessage })
    setIsStatusDialogOpen(false)
  }

  return (
    <Dialog open={isStatusDialogOpen} onOpenChange={setIsStatusDialogOpen}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-none hover:bg-white/10 transition-colors">
            <Settings className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 font-mono rounded-none border-border bg-card">
          <DropdownMenuLabel className="text-xs text-muted-foreground uppercase tracking-wider">
            Presence
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={user.presenceStatus} onValueChange={handlePresenceChange}>
            <DropdownMenuRadioItem value="online" className="text-xs rounded-none cursor-pointer">
              <span className="w-2 h-2 rounded-full bg-green-500 mr-2" /> Online
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="idle" className="text-xs rounded-none cursor-pointer">
              <span className="w-2 h-2 rounded-full bg-yellow-500 mr-2" /> Idle
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dnd" className="text-xs rounded-none cursor-pointer">
              <span className="w-2 h-2 rounded-full bg-red-500 mr-2" /> Do Not Disturb
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="invisible" className="text-xs rounded-none cursor-pointer">
              <span className="w-2 h-2 rounded-full border border-muted-foreground mr-2" /> Invisible
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>

          <DropdownMenuSeparator className="bg-border" />
          
          <DialogTrigger asChild>
            <DropdownMenuItem className="text-xs rounded-none cursor-pointer">
              <UserIcon className="w-3 h-3 mr-2" />
              Set Status Message
            </DropdownMenuItem>
          </DialogTrigger>

          {user.role === "admin" && (
            <>
              <DropdownMenuSeparator className="bg-border" />
              <Link href="/admin">
                <DropdownMenuItem className="text-xs rounded-none cursor-pointer">
                  <Shield className="w-3 h-3 mr-2" />
                  Admin Console
                </DropdownMenuItem>
              </Link>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogContent className="rounded-none border-border bg-card font-mono sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold uppercase tracking-wider">Set Custom Status</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleStatusMessageSubmit} className="space-y-4 pt-4">
          <Input 
            value={statusMessage} 
            onChange={e => setStatusMessage(e.target.value)} 
            placeholder="What's your status?"
            className="rounded-none text-sm font-sans"
            maxLength={100}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button 
              type="button" 
              variant="outline" 
              className="rounded-none text-xs"
              onClick={() => {
                setStatusMessage("")
                socket?.emit("presence:set", { statusMessage: "" })
                setIsStatusDialogOpen(false)
              }}
            >
              CLEAR
            </Button>
            <Button type="submit" className="rounded-none text-xs">
              SAVE
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
