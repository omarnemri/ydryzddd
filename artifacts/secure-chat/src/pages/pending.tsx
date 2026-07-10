import { useLocation } from "wouter"
import { Button } from "@/components/ui/button"
import { ShieldAlert } from "lucide-react"

export default function Pending() {
  const [, setLocation] = useLocation()

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-background p-4 font-mono">
      <div className="w-full max-w-md border border-border bg-card p-8 text-center space-y-6">
        <div className="flex justify-center text-muted-foreground mb-4">
          <ShieldAlert className="w-12 h-12" strokeWidth={1} />
        </div>
        
        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-widest text-foreground">STATUS: PENDING</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your request for system access has been logged and is awaiting administrator clearance. You cannot access SecureChat until your operative designation is approved.
          </p>
        </div>

        <div className="pt-4">
          <Button 
            variant="outline" 
            className="w-full rounded-none"
            onClick={() => setLocation("/login")}
          >
            RETURN TO LOGIN
          </Button>
        </div>
      </div>
    </div>
  )
}
