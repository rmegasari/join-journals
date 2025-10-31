"use client"

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAuth } from "@/contexts/auth-context"
import { Info, CheckCircle2, AlertCircle, Clock } from "lucide-react"

export function JoinAccountSetup() {
  const { user, isJoinMode, accountStatus } = useAuth()
  const [enabled, setEnabled] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [showInvite, setShowInvite] = useState(false)

  // Form state
  const [partnerEmail, setPartnerEmail] = useState("")
  const [ownerRole, setOwnerRole] = useState("admin")
  const [ownerRoleCustom, setOwnerRoleCustom] = useState("")
  const [partnerRole, setPartnerRole] = useState("istri")
  const [partnerRoleCustom, setPartnerRoleCustom] = useState("")
  const [loading, setLoading] = useState(false)
  const [inviteSent, setInviteSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    const hasOwnerRole = (ownerRoleCustom?.trim()?.length ?? 0) > 0 || !!ownerRole
    const hasPartnerRole = (partnerRoleCustom?.trim()?.length ?? 0) > 0 || !!partnerRole
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(partnerEmail)
    return emailValid && hasOwnerRole && hasPartnerRole
  }, [partnerEmail, ownerRole, ownerRoleCustom, partnerRole, partnerRoleCustom])

  const onSwitchChange = (val: boolean) => {
    if (!user) return
    if (val) {
      setShowConfirm(true)
    } else {
      setEnabled(false)
    }
  }

  const proceedEnableJoin = () => {
    setEnabled(true)
    setShowConfirm(false)
    setShowInvite(true)
  }

  const sendInvite = async () => {
    if (!user) return
    if (!canSubmit) {
      setError("Lengkapi semua data undangan dengan email yang valid.")
      return
    }

    setLoading(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const finalOwnerRole = ownerRoleCustom.trim() || ownerRole
      const finalPartnerRole = partnerRoleCustom.trim() || partnerRole

      console.log("[JoinAccount] sending invite request:", {
        email: partnerEmail,
        inviterUserId: user.id,
        partnerRole: finalPartnerRole,
        ownerRole: finalOwnerRole,
      })

      const res = await fetch("/api/workspaces/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: partnerEmail,
          inviterUserId: user.id,
          partnerRole: finalPartnerRole,
          ownerRole: finalOwnerRole,
          workspaceName: "Keluarga",
        }),
      })

      console.log("[JoinAccount] invite response status:", res.status)

      const contentType = res.headers.get("content-type")
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text()
        console.error("[JoinAccount] non-JSON response:", text.slice(0, 200))
        throw new Error("Server mengembalikan respons error. Periksa console log di terminal server.")
      }

      const json = await res.json()
      console.log("[JoinAccount] invite response json:", json)

      if (!res.ok) {
        const errorMessage = json?.error || "Gagal mengirim undangan."

        if (errorMessage.includes("sudah bergabung")) {
          setError("Partner dengan email ini sudah bergabung di workspace Anda.")
        } else if (errorMessage.includes("sudah pernah dikirim") || errorMessage.includes("masih pending")) {
          setError("Invitation sudah dikirim sebelumnya dan masih pending. Silakan cek email partner Anda.")
        } else if (errorMessage.includes("Invalid email")) {
          setError("Format email tidak valid. Gunakan format: nama@contoh.com")
        } else {
          setError(errorMessage)
        }
        return
      }

      setInviteSent(true)
      setSuccessMessage(json?.message || `Undangan berhasil dikirim ke ${partnerEmail}`)

      setTimeout(() => {
        setShowInvite(false)
        resetForm()
      }, 5000)
    } catch (e: any) {
      console.error("[JoinAccount] sendInvite error:", e)
      setError(e?.message || "Terjadi kesalahan saat mengirim undangan. Silakan coba lagi.")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setPartnerEmail("")
    setOwnerRole("admin")
    setOwnerRoleCustom("")
    setPartnerRole("istri")
    setPartnerRoleCustom("")
    setInviteSent(false)
    setError(null)
    setSuccessMessage(null)
  }

  const handleDialogClose = (open: boolean) => {
    setShowInvite(open)
    if (!open && !inviteSent) {
      setEnabled(false)
    }
    if (!open) {
      resetForm()
    }
  }

  const getStatusBadge = () => {
    switch (accountStatus) {
      case "join":
        return (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
            <span className="text-sm font-medium text-green-700 dark:text-green-300">Akun Join Aktif</span>
          </div>
        )
      case "pending":
        return (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
            <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-medium text-amber-700 dark:text-amber-300">Menunggu Konfirmasi</span>
          </div>
        )
      case "single":
      default:
        return (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
            <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-medium text-blue-700 dark:text-blue-300">Akun Single</span>
          </div>
        )
    }
  }

  const getStatusDescription = () => {
    switch (accountStatus) {
      case "join":
        return "Akun Anda sudah dalam mode Join Akun. Anda berbagi pengelolaan budget dengan pasangan."
      case "pending":
        return "Undangan telah dikirim ke pasangan. Tunggu pasangan menerima undangan untuk mengaktifkan Join Akun sepenuhnya."
      case "single":
      default:
        return "Mode Join Akun memungkinkan Anda berbagi pengelolaan budget dengan pasangan. Setiap transaksi akan diberi identitas pelaku (suami/istri) dan ke depannya hanya pelaku yang dapat mengedit transaksinya."
    }
  }

  return (
    <Card className="neobrutalism-card p-4 md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Join Akun (Couple)</h2>
          <p className="text-sm text-muted-foreground mt-1">{getStatusDescription()}</p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-2">
            <Info className="h-4 w-4" />
            <span>Anda dapat menyesuaikan penamaan role (mis. gantikan "suami/istri") sesuai kebutuhan.</span>
          </div>
          <div className="mt-3">{getStatusBadge()}</div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium">
            {accountStatus === "join"
              ? "Mode Join Aktif"
              : accountStatus === "pending"
                ? "Menunggu Konfirmasi"
                : "Jadikan Join Akun"}
          </span>
          <Switch
            checked={isJoinMode || enabled}
            onCheckedChange={onSwitchChange}
            disabled={isJoinMode || accountStatus === "pending"}
          />
        </div>
      </div>

      {/* Alert peringatan singkat */}
      <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aktifkan Join Akun?</AlertDialogTitle>
            <AlertDialogDescription>
              Join Akun akan mengundang email pasangan untuk bergabung ke workspace bersama. Sampai pasangan menyetujui
              undangan, aplikasi Anda tetap berjalan sebagai Single Account dengan status "menunggu konfirmasi".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowConfirm(false)}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={proceedEnableJoin}>Lanjutkan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog undangan + penjelasan lebih detail */}
      <Dialog open={showInvite} onOpenChange={handleDialogClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Atur Join Akun & Kirim Undangan</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-md border p-3 text-sm bg-muted/30">
              <p className="font-medium mb-1">Apa itu Join Akun?</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Bagikan pengelolaan budget bersama pasangan dalam satu workspace.</li>
                <li>Setiap transaksi akan memiliki identitas pelaku (role dapat diganti namanya).</li>
                <li>Hanya pelaku transaksi yang dapat mengedit transaksi tersebut.</li>
                <li>Pasangan akan menerima email konfirmasi dari Supabase dan dapat mengatur password sendiri.</li>
              </ul>
            </div>

            {!inviteSent ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="partner-email">
                      Email Pasangan <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="partner-email"
                      type="email"
                      placeholder="nama@contoh.com"
                      value={partnerEmail}
                      onChange={(e) => {
                        setPartnerEmail(e.target.value)
                        setError(null)
                      }}
                      className="neobrutalism-input"
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="partner-role">
                      Role Pasangan <span className="text-destructive">*</span>
                    </Label>
                    <Select value={partnerRole} onValueChange={setPartnerRole} disabled={loading}>
                      <SelectTrigger id="partner-role" className="neobrutalism-input">
                        <SelectValue placeholder="Pilih role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="istri">Istri</SelectItem>
                        <SelectItem value="suami">Suami</SelectItem>
                        <SelectItem value="partner">Partner</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Atau ketik role custom (opsional)"
                      value={partnerRoleCustom}
                      onChange={(e) => setPartnerRoleCustom(e.target.value)}
                      className="neobrutalism-input"
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="owner-role">
                      Role Anda (Akun Utama) <span className="text-destructive">*</span>
                    </Label>
                    <Select value={ownerRole} onValueChange={setOwnerRole} disabled={loading}>
                      <SelectTrigger id="owner-role" className="neobrutalism-input">
                        <SelectValue placeholder="Pilih role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="suami">Suami</SelectItem>
                        <SelectItem value="istri">Istri</SelectItem>
                        <SelectItem value="partner">Partner</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Atau ketik role custom (opsional)"
                      value={ownerRoleCustom}
                      onChange={(e) => setOwnerRoleCustom(e.target.value)}
                      className="neobrutalism-input"
                      disabled={loading}
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/20">
                    <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                    <p className="text-sm text-destructive">{error}</p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => handleDialogClose(false)}
                    className="neobrutalism-button bg-transparent"
                    disabled={loading}
                  >
                    Batal
                  </Button>
                  <Button onClick={sendInvite} disabled={!canSubmit || loading} className="neobrutalism-button">
                    {loading ? "Mengirim..." : "Kirim Undangan"}
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3 p-4 rounded-md bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
                  <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-medium text-green-900 dark:text-green-100">Undangan Berhasil Dikirim!</p>
                    <p className="text-sm text-green-800 dark:text-green-200">
                      Email undangan telah dikirim ke <span className="font-semibold">{partnerEmail}</span>
                    </p>
                    <p className="text-sm text-green-700 dark:text-green-300 mt-2">
                      Status: <span className="font-semibold">Menunggu Konfirmasi</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-md border p-3 bg-muted/30 text-sm">
                  <p className="font-medium mb-2">Langkah Selanjutnya:</p>
                  <ol className="list-decimal pl-5 space-y-1">
                    <li>Partner Anda akan menerima email dari Supabase</li>
                    <li>Partner klik link di email untuk set password</li>
                    <li>Setelah set password, partner otomatis join workspace</li>
                    <li>Aplikasi akan berubah menjadi Join Akun secara otomatis</li>
                  </ol>
                </div>

                <div className="flex justify-end">
                  <Button onClick={() => handleDialogClose(false)} className="neobrutalism-button">
                    Tutup
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
