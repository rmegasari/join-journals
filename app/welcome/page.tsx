"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { createClientComponentClient } from "@supabase/auth-helpers-nextjs"
import { acceptPendingInvitations } from "@/app/actions/userActions"

export default function WelcomePage() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const router = useRouter()
  const supabase = createClientComponentClient()

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      
      if (session) {
        setIsAuthenticated(true)
      } else {
        setError("Link invitation tidak valid atau sudah kadaluarsa. Silakan minta link baru dari pasangan Anda.")
      }
      
      setCheckingAuth(false)
    }

    checkAuth()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        setIsAuthenticated(true)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase])

  const validatePassword = () => {
    if (password.length < 6) {
      setError("Password minimal 6 karakter")
      return false
    }
    if (password !== confirmPassword) {
      setError("Password tidak cocok")
      return false
    }
    return true
  }

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    
    if (!validatePassword()) return

    setLoading(true)

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: password
      })

      if (updateError) {
        throw updateError
      }

      await acceptPendingInvitations()

      setSuccess(true)

      setTimeout(() => {
        router.push("/dashboard")
      }, 2000)

    } catch (err: any) {
      setError(err.message || "Gagal mengatur password. Silakan coba lagi.")
    } finally {
      setLoading(false)
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 flex flex-col items-center gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-muted-foreground">Memverifikasi undangan...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 flex flex-col items-center gap-4">
            <CheckCircle2 className="h-16 w-16 text-green-500" />
            <h2 className="text-2xl font-semibold text-center">Selamat Datang!</h2>
            <p className="text-center text-muted-foreground">
              Password berhasil diatur. Anda akan diarahkan ke dashboard...
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 flex flex-col items-center gap-4">
            <AlertCircle className="h-16 w-16 text-destructive" />
            <h2 className="text-2xl font-semibold text-center">Link Tidak Valid</h2>
            <p className="text-center text-muted-foreground">{error}</p>
            <Button onClick={() => router.push("/login")} className="mt-4">
              Ke Halaman Login
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-8">
          <div className="text-center mb-6">
            <h1 className="text-3xl font-bold mb-2">Selamat Datang!</h1>
            <p className="text-muted-foreground">
              Pasangan Anda mengundang Anda untuk bergabung mengelola budget bersama. 
              Silakan atur password Anda untuk melanjutkan.
            </p>
          </div>

          <form onSubmit={handleSetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Password Baru</Label>
              <Input
                id="password"
                type="password"
                placeholder="Minimal 6 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">Konfirmasi Password</Label>
              <Input
                id="confirm-password"
                type="password"
                placeholder="Ketik ulang password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Mengatur Password...
                </>
              ) : (
                "Atur Password & Bergabung"
              )}
            </Button>
          </form>

          <div className="mt-6 p-4 rounded-md bg-muted/30 border">
            <p className="text-xs text-muted-foreground">
              💡 <strong>Tips:</strong> Gunakan password yang kuat dan mudah Anda ingat. 
              Password ini akan digunakan untuk login ke aplikasi.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
