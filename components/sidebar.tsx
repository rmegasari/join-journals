"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { LanguageSwitcherMobile } from "@/components/language-switcher-mobile"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import {
  LayoutDashboard,
  BarChart3,
  History,
  Settings,
  Wallet,
  CreditCard,
  PiggyBank,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  Target,
  User,
  Loader2,
  Menu,
} from "lucide-react"
import { useTranslation } from "@/contexts/language-context"
import type { Account } from "@/types"
import { supabase } from "@/lib/supabase"
import { useIsMobile } from "@/hooks/use-mobile"

interface SidebarProps {
  isCollapsed?: boolean
  onToggleCollapse?: () => void
}

export function Sidebar({ isCollapsed = false, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname()
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [showBalances, setShowBalances] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const isMobile = useIsMobile()

  const collapsed = isMobile ? false : isCollapsed

  const fetchAccounts = async () => {
    setLoadingAccounts(true)
    const { data, error } = await supabase.from("platforms").select("*").order("account", { ascending: true })

    if (error) {
      console.error("Error fetching accounts for sidebar:", error)
    } else {
      const { data: transactionData } = await supabase.from("transactions").select("*")

      const accountsWithRealBalance = data.map((p) => {
        const accountName = p.account
        const accountTransactions =
          transactionData?.filter((t) => t.account === accountName || t.destination_account === accountName) || []

        let income = 0
        let expense = 0

        accountTransactions.forEach((tx) => {
          const txType = tx.category === "Pemasukan" ? "income" : tx.category === "Mutasi" ? "transfer" : "expense"

          if (txType === "income" && tx.account === accountName) {
            income += Math.abs(tx.nominal)
          } else if (txType === "expense" && tx.account === accountName) {
            expense += Math.abs(tx.nominal)
          } else if (txType === "transfer") {
            if (tx.destination_account === accountName) {
              income += Math.abs(tx.nominal)
            } else if (tx.account === accountName) {
              expense += Math.abs(tx.nominal)
            }
          }
        })

        const realBalance = p.saldo + income - expense

        return {
          id: p.id,
          name: p.account,
          type: p.type_account === "Rekening Bank" ? "bank" : "ewallet",
          balance: realBalance,
          isSavings: p.saving,
          color: `bg-${p.color}-500`,
        }
      })

      setAccounts(accountsWithRealBalance || [])
    }
    setLoadingAccounts(false)
  }

  useEffect(() => {
    const handleTransactionAdded = () => {
      fetchAccounts()
    }

    const handleDataRefresh = () => {
      fetchAccounts()
    }

    window.addEventListener("transactionAdded", handleTransactionAdded)
    window.addEventListener("dataRefresh", handleDataRefresh)

    return () => {
      window.removeEventListener("transactionAdded", handleTransactionAdded)
      window.removeEventListener("dataRefresh", handleDataRefresh)
    }
  }, [])

  useEffect(() => {
    fetchAccounts()
  }, [])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(amount)
  }

  const menuItems = [
    { href: "/", label: t("navigation.dashboard"), icon: LayoutDashboard },
    { href: "/analytics", label: t("navigation.analytics"), icon: BarChart3 },
    { href: "/transactions", label: t("navigation.transactions"), icon: History },
    { href: "/platforms", label: "Platform", icon: Settings },
    { href: "/goals", label: "Tujuan", icon: Target },
    { href: "/debts", label: t("navigation.debts"), icon: CreditCard },
    { href: "/profile", label: t("navigation.profile"), icon: User },
    { href: "/settings", label: t("navigation.settings"), icon: Settings },
  ]

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-3 sm:p-4 border-b-2 border-sidebar-border flex items-center justify-between">
        {!collapsed && (
          <h1 className="text-lg sm:text-xl font-bold font-manrope text-sidebar-foreground truncate">
            Brankas Pribadi
          </h1>
        )}
        <div className="flex items-center gap-1 sm:gap-2">
          {!collapsed && <LanguageSwitcherMobile />}
          {!collapsed && <ThemeToggle />}
          {!isMobile && (
            <Button variant="ghost" size="sm" onClick={onToggleCollapse} className="p-1 hover:bg-sidebar-accent/10">
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </Button>
          )}
        </div>
      </div>

      <div className="p-2 sm:p-4 space-y-1 sm:space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href

          return (
            <Link key={item.href} href={item.href} onClick={() => isMobile && setMobileOpen(false)}>
              <Button
                variant="ghost"
                className={`w-full justify-start p-2 sm:p-3 h-auto font-semibold transition-all duration-75 text-sm sm:text-base ${
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground"
                    : "hover:bg-sidebar-accent/10 text-sidebar-foreground"
                } ${collapsed ? "px-2" : ""}`}
              >
                <Icon className={`h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0 ${collapsed ? "" : "mr-2 sm:mr-3"}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Button>
            </Link>
          )
        })}
      </div>

      {!collapsed && (
        <div className="flex-1 p-2 sm:p-4 overflow-y-auto">
          <div className="flex items-center justify-between mb-2 sm:mb-3">
            <h3 className="font-semibold text-xs sm:text-sm text-sidebar-foreground/60">BRANKAS</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowBalances(!showBalances)}
              className="p-1 hover:bg-sidebar-accent/10"
            >
              {showBalances ? <Eye className="h-3 w-3 sm:h-4 sm:w-4" /> : <EyeOff className="h-3 w-3 sm:h-4 sm:w-4" />}
            </Button>
          </div>

          <div className="space-y-1">
            {loadingAccounts ? (
              <div className="flex justify-center items-center h-16 sm:h-20">
                <Loader2 className="h-5 w-5 sm:h-6 sm:w-6 animate-spin" />
              </div>
            ) : (
              accounts.filter(account => !account.isSavings).map((account) => (
                <Link
                  key={account.id}
                  href={`/platforms/${account.id}`}
                  onClick={() => isMobile && setMobileOpen(false)}
                >
                  <div className="border-2 border-sidebar-border bg-sidebar hover:bg-sidebar-accent/10 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all duration-75 cursor-pointer p-2 rounded-none">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
                        {account.type === "bank" ? (
                          <CreditCard className="h-3 w-3 text-sidebar-foreground flex-shrink-0" />
                        ) : (
                          <Wallet className="h-3 w-3 text-sidebar-foreground flex-shrink-0" />
                        )}
                        <span className="font-medium text-xs text-sidebar-foreground truncate">{account.name}</span>
                        {account.isSavings && (
                          <PiggyBank className="h-2 w-2 text-sidebar-foreground/60 flex-shrink-0" />
                        )}
                      </div>

                      {showBalances && (
                        <span className="font-medium text-xs text-foreground whitespace-nowrap">
                          {formatCurrency(account.balance).replace("Rp", "").trim()}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )

  if (isMobile) {
    return (
      <>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="fixed top-2 left-2 z-50 neobrutalism-button bg-background border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] active:shadow-none active:translate-x-0.5 active:translate-y-0.5 transition-all duration-75 p-2 h-8 w-8"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-[280px] sm:w-80 p-0 bg-sidebar border-r-2 border-sidebar-border max-w-[85vw]"
          >
            <SidebarContent />
          </SheetContent>
        </Sheet>
      </>
    )
  }

  return (
    <div
      className={`bg-sidebar border-r-2 border-sidebar-border transition-all duration-300 ${
        collapsed ? "w-16" : "w-64 sm:w-80"
      } min-h-screen flex flex-col fixed left-0 top-0 z-40`}
    >
      <SidebarContent />
    </div>
  )
}
