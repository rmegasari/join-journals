"use client"

import type React from "react"
import { useState } from "react"
import { useAuth } from "@/contexts/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

// Pastikan komponen diekspor sebagai default
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const { resetPassword } = useAuth()

  /**
   * Menangani pengiriman form untuk meminta link reset password.
   * @param e Objek event dari form.
   */
  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")
    setMessage("")

    // Memanggil fungsi resetPassword dari auth context
    const { error: resetError } = await resetPassword(email)

    if (resetError) {
      setError(resetError)
    } else {
      setMessage("Jika email terdaftar, link untuk reset password telah dikirim.")
    }

    setIsLoading(false)
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Card className="neobrutalism-card">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold font-manrope">Lupa Password?</CardTitle>
            <p className="text-sm text-muted-foreground">
              Masukkan email Anda untuk menerima link reset.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleResetRequest} className="space-y-6">
              {/* Menampilkan pesan error jika ada */}
              {error && (
                <div className="p-3 bg-destructive/10 border-2 border-destructive rounded-lg">
                  <p className="text-sm text-destructive font-medium">{error}</p>
                </div>
              )}
              {/* Menampilkan pesan sukses jika ada */}
              {message && (
                <div className="p-3 bg-green-500/10 border-2 border-green-600 rounded-lg">
                  <p className="text-sm text-green-600 font-medium">{message}</p>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-semibold">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="neobrutalism-input"
                  required
                  disabled={isLoading}
                />
              </div>

              <Button
                type="submit"
                className="neobrutalism-button w-full bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={isLoading}
              >
                {isLoading ? "Mengirim..." : "Kirim Link Reset"}
              </Button>
            </form>
             <div className="mt-6 text-center">
                <Link href="/login" className="text-sm text-primary hover:underline font-medium flex items-center justify-center gap-2">
                  <ArrowLeft className="h-4 w-4" /> Kembali ke Login
                </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
