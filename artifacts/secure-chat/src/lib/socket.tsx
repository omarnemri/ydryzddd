import * as React from "react"
import { io, Socket } from "socket.io-client"

interface SocketContextType {
  socket: Socket | null
  isConnected: boolean
}

export const SocketContext = React.createContext<SocketContextType>({
  socket: null,
  isConnected: false,
})

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = React.useState<Socket | null>(null)
  const [isConnected, setIsConnected] = React.useState(false)

  React.useEffect(() => {
    const socketInstance = io({
      path: "/socket.io",
      reconnectionDelay: 1000,
      reconnection: true,
    })

    socketInstance.on("connect", () => {
      setIsConnected(true)
    })

    socketInstance.on("disconnect", () => {
      setIsConnected(false)
    })

    socketInstance.on("connect_error", () => {
      setIsConnected(false)
    })

    setSocket(socketInstance)

    return () => {
      socketInstance.disconnect()
    }
  }, [])

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
      {!isConnected && (
        <div className="fixed top-0 left-0 right-0 h-1 bg-muted overflow-hidden z-50">
          <div className="h-full bg-primary/50 animate-[shimmer_2s_infinite]" />
        </div>
      )}
    </SocketContext.Provider>
  )
}

export function useSocket() {
  return React.useContext(SocketContext)
}
