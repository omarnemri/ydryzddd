import { useState } from "react"
import { useLocation, Link } from "wouter"
import { useLogin } from "@workspace/api-client-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

export default function Login() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [, setLocation] = useLocation()
  const [errorMsg, setErrorMsg] = useState("")

  const login = useLogin()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg("")
    login.mutate(
      { data: { email, password } },
      {
        onSuccess: (user) => {
          if (user.status === "pending") {
             // In case API returns success but status is pending
             setErrorMsg("Your account is pending admin approval.")
             return
          }
          if (user.status === "rejected") {
            setErrorMsg("Your account request was rejected.")
            return
          }
          setLocation("/")
        },
        onError: (err: any) => {
          if (err.status === 403) {
            setErrorMsg("Your account is pending admin approval.")
          } else {
            setErrorMsg(err.data?.error || "Invalid credentials.")
          }
        }
      }
    )
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-background p-4 font-mono">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold tracking-tighter">SECURE_CHAT</h1>
          <p className="text-sm text-muted-foreground">Authorize your terminal</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">IDENTIFIER (EMAIL)</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-card text-card-foreground border-border rounded-none focus-visible:ring-1 focus-visible:ring-primary"
                placeholder="agent@ops.local"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">PASSPHRASE</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-card text-card-foreground border-border rounded-none focus-visible:ring-1 focus-visible:ring-primary"
                placeholder="••••••••"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm">
              [ERROR] {errorMsg}
            </div>
          )}

          <Button 
            type="submit" 
            className="w-full rounded-none tracking-widest font-bold" 
            disabled={login.isPending}
          >
            {login.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "AUTHENTICATE"}
          </Button>
        </form>

        <div className="text-center text-sm text-muted-foreground mt-4">
          Unregistered?{" "}
          <Link href="/signup" className="text-foreground hover:underline underline-offset-4">
            Request Access
          </Link>
        </div>
      </div>
    </div>
  )
}
