import { useState } from "react"
import { useLocation, Link } from "wouter"
import { useSignup } from "@workspace/api-client-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

export default function Signup() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [, setLocation] = useLocation()
  const [errorMsg, setErrorMsg] = useState("")

  const signup = useSignup()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg("")
    signup.mutate(
      { data: { name, email, password } },
      {
        onSuccess: () => {
          setLocation("/pending")
        },
        onError: (err: any) => {
          setErrorMsg(err.data?.error || "Registration failed.")
        }
      }
    )
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-background p-4 font-mono">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold tracking-tighter">REQUEST_ACCESS</h1>
          <p className="text-sm text-muted-foreground">System entry requires clearance</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">OPERATIVE DESIGNATION (NAME)</Label>
              <Input
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-card text-card-foreground border-border rounded-none focus-visible:ring-1 focus-visible:ring-primary"
                placeholder="Jane Doe"
              />
            </div>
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
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-card text-card-foreground border-border rounded-none focus-visible:ring-1 focus-visible:ring-primary"
                placeholder="Min 8 characters"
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
            disabled={signup.isPending}
          >
            {signup.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "SUBMIT REQUEST"}
          </Button>
        </form>

        <div className="text-center text-sm text-muted-foreground mt-4">
          Already cleared?{" "}
          <Link href="/login" className="text-foreground hover:underline underline-offset-4">
            Authenticate
          </Link>
        </div>
      </div>
    </div>
  )
}
