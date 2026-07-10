import { useEffect } from "react"
import { useLocation } from "wouter"
import { useGetCurrentUser, getGetCurrentUserQueryKey } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"

export function AuthGuard({ children, requireAdmin = false }: { children: React.ReactNode, requireAdmin?: boolean }) {
  const [, setLocation] = useLocation()
  const { data: user, isLoading, isError, error } = useGetCurrentUser()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (isError) {
      const apiErr = error as any;
      if (apiErr?.status === 401) {
        setLocation("/login")
      } else if (apiErr?.status === 403) {
        setLocation("/pending")
      } else {
        setLocation("/login")
      }
    } else if (user) {
      if (user.status === "pending") {
        setLocation("/pending")
      } else if (requireAdmin && user.role !== "admin") {
        setLocation("/")
      }
    }
  }, [user, isError, error, setLocation, requireAdmin])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center font-mono text-sm text-muted-foreground">
        [ INITIALIZING WORKSPACE... ]
      </div>
    )
  }

  if (!user || isError) {
    return null
  }

  if (requireAdmin && user.role !== "admin") {
    return null
  }

  return <>{children}</>
}
