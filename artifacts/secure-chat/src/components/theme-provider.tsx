import * as React from "react"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove("light")
    root.classList.add("dark")
  }, [])

  return <>{children}</>
}

// Dummy store to not break imports, but it does nothing
export const useThemeStore = () => ({
  theme: "dark" as const,
  setTheme: (_theme: string) => {},
})
