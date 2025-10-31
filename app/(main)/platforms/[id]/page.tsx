"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  CreditCard,
  Wallet,
  PiggyBank,
  Loader2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { useTranslation } from "@/contexts/language-context"
import Link from "next/link"
import { useParams } from "next/navigation"
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts"
import type { Account, Transaction } from "@/types"
import { supabase } from "@/lib/supabase"

type SortableKeys = keyof Transaction

export default function AccountDetailPage() {
  const [account, setAccount] = useState<Account | null>(null)
  const [allAccounts, setAllAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const params = useParams()
  const accountId = params.id as string

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [sortConfig, setSortConfig] = useState<{ key: SortableKeys; direction: "ascending" | "descending" }>({
    key: "date",
    direction: "descending",
  })

  useEffect(() => {
    if (!accountId) return

    const fetchData = async () => {
      setLoading(true)
      setError(null)
      try {
        const { data: platformData, error: platformError } = await supabase
          .from("platforms")
          .select("*")
          .eq("id", accountId)
          .single()
        if (platformError || !platformData) throw new Error("Akun tidak ditemukan.")

        const currentAccount: Account = {
          id: platformData.id,
          name: platformData.account,
          type: platformData.type_account,
          balance: platformData.saldo,
          isSavings: platformData.saving,
          color: `bg-${platformData.color}-500`,
        }
        setAccount(currentAccount)

        const { data: transactionData, error: transactionError } = await supabase
          .from("transactions")
          .select("*")
          .or(`account.eq.${currentAccount.name},destination_account.eq.${currentAccount.name}`)
        if (transactionError) throw transactionError

        const transformedTransactions = transactionData.map((tx) => ({
          id: tx.id,
          date: tx.date,
          description: tx.description,
          category: tx.category,
          subcategory: tx["sub-category"],
          amount: tx.nominal,
          type: tx.category === "Pemasukan" ? "income" : tx.category === "Mutasi" ? "transfer" : "expense",
          accountId: tx.account,
          toAccountId: tx.destination_account,
        }))
        setTransactions(transformedTransactions)

        const { data: allPlatformsData, error: allPlatformsError } = await supabase.from("platforms").select("*")
        if (allPlatformsError) throw allPlatformsError
        setAllAccounts(
          allPlatformsData.map((p) => ({
            id: p.id,
            name: p.account,
            type: p.type_account,
            balance: p.saldo,
            isSavings: p.saving,
            color: `bg-${p.color}-500`,
          })),
        )
      } catch (err) {
        console.error("Error fetching account detail:", err)
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [accountId])

  const { stats, paginatedTransactions, totalTransactionCount, monthlyData } = useMemo(() => {
    if (!account) return { stats: {}, paginatedTransactions: [], totalTransactionCount: 0, monthlyData: [] }

    const accountName = account.name

    // Kalkulasi #1: Saldo Akhir (membutuhkan SEMUA transaksi)
    let totalIncome = 0,
      totalExpense = 0
    transactions.forEach((t) => {
      if (t.type === "income" && t.accountId === accountName) totalIncome += Math.abs(t.amount)
      else if (t.type === "expense" && t.accountId === accountName) totalExpense += Math.abs(t.amount)
      else if (t.type === "transfer") {
        if (t.accountId === accountName) totalExpense += Math.abs(t.amount)
        else if (t.toAccountId === accountName) totalIncome += Math.abs(t.amount)
      }
    })
    const finalBalance = account.balance + totalIncome - totalExpense

    // --- LOGIKA BARU: FILTER TRANSAKSI HANYA UNTUK BULAN INI ---
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    const transactionsThisMonth = transactions.filter((t) => new Date(t.date) >= startOfMonth)

    // Kalkulasi #2: Statistik Kartu (hanya dari transaksi bulan ini)
    let monthlyIncome = 0,
      monthlyExpense = 0,
      monthlyTransfers = 0
    transactionsThisMonth.forEach((t) => {
      if (t.type === "income" && t.accountId === accountName) monthlyIncome += Math.abs(t.amount)
      else if (t.type === "expense" && t.accountId === accountName) monthlyExpense += Math.abs(t.amount)
      else if (t.type === "transfer") {
        if (t.accountId === accountName) monthlyExpense += Math.abs(t.amount)
        else if (t.toAccountId === accountName) monthlyIncome += Math.abs(t.amount)
        monthlyTransfers++
      }
    })

    // Kalkulasi #3: Sorting dan Pagination (dari SEMUA transaksi)
    const sortableTransactions = [...transactions]
    sortableTransactions.sort((a, b) => {
      const aValue = a[sortConfig.key]
      const bValue = b[sortConfig.key]
      if (aValue === null || bValue === null) return 0
      if (aValue < bValue) return sortConfig.direction === "ascending" ? -1 : 1
      if (aValue > bValue) return sortConfig.direction === "ascending" ? 1 : -1
      return 0
    })
    const startIndex = (currentPage - 1) * itemsPerPage
    const paginated = sortableTransactions.slice(startIndex, startIndex + itemsPerPage)

    return {
      stats: {
        income: monthlyIncome, // <-- Menggunakan data bulan ini
        expense: monthlyExpense, // <-- Menggunakan data bulan ini
        finalBalance: finalBalance, // <-- Menggunakan data keseluruhan
        total: transactionsThisMonth.length, // <-- Menggunakan data bulan ini
        transfers: monthlyTransfers, // <-- Menggunakan data bulan ini
      },
      paginatedTransactions: paginated,
      totalTransactionCount: sortableTransactions.length,
      monthlyData: [], // Dibiarkan kosong untuk saat ini
    }
  }, [account, transactions, currentPage, itemsPerPage, sortConfig])

  // Sisa dari komponen (helper functions, JSX, dll) tetap sama
  const requestSort = (key: SortableKeys) => {
    let direction: "ascending" | "descending" = "ascending"
    if (sortConfig.key === key && sortConfig.direction === "ascending") {
      direction = "descending"
    }
    setSortConfig({ key, direction })
    setCurrentPage(1)
  }

  const getSortIcon = (key: SortableKeys) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="h-4 w-4 ml-2 opacity-20" />
    return sortConfig.direction === "ascending" ? "▲" : "▼"
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(
      amount,
    )
  }

  const formatDateShort = (dateString: string) => {
    const date = new Date(dateString)
    const day = String(date.getDate()).padStart(2, "0")
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const year = String(date.getFullYear()).slice(-2)
    return `${day}-${month}-${year}`
  }

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "income":
        return <TrendingUp className="h-4 w-4 text-primary" />
      case "expense":
        return <TrendingDown className="h-4 w-4 text-destructive" />
      case "transfer":
        return <ArrowRightLeft className="h-4 w-4 text-primary" />
      default:
        return null
    }
  }

  const getTransactionBadgeColor = (type: string) => {
    switch (type) {
      case "income":
        return "bg-primary/10 text-primary border-primary/20"
      case "expense":
        return "bg-destructive/10 text-destructive border-destructive/20"
      case "transfer":
        return "bg-primary/10 text-primary border-primary/20"
      default:
        return "bg-muted text-muted-foreground"
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    )
  }

  if (error || !account) {
    return (
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="mx-auto max-w-7xl">
          <div className="text-center py-12">
            <h1 className="text-2xl font-bold mb-4">{error || "Akun tidak ditemukan"}</h1>
            <Link href="/platforms">
              <Button className="neobrutalism-button">{t("accounts.backToPlatforms")}</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className={`w-6 h-6 rounded-full ${account.color}`} />
              <h1 className="text-4xl font-bold text-foreground font-manrope">{account.name}</h1>
              {account.type === "Rekening Bank" ? (
                <CreditCard className="h-6 w-6 text-muted-foreground" />
              ) : (
                <Wallet className="h-6 w-6 text-muted-foreground" />
              )}
              {account.isSavings && <PiggyBank className="h-6 w-6 text-chart-1" />}
            </div>
          </div>
        </div>

        {/* Account Summary */}
        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card className="neobrutalism-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-semibold">{t("accounts.currentBalance")}</CardTitle>
              <Wallet className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{formatCurrency(stats.finalBalance)}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {account.type}
                {account.isSavings && ` • ${t("accounts.savings")}`}
              </div>
            </CardContent>
          </Card>
          <Card className="neobrutalism-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-semibold">{t("analytics.totalIncome")}</CardTitle>
              <TrendingUp className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{formatCurrency(stats.income)}</div>
              <div className="text-xs text-muted-foreground">{t("accounts.thisMonth")}</div>
            </CardContent>
          </Card>
          <Card className="neobrutalism-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-semibold">{t("analytics.totalExpense")}</CardTitle>
              <TrendingDown className="h-5 w-5 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{formatCurrency(stats.expense)}</div>
              <div className="text-xs text-muted-foreground"> {t("accounts.thisMonth")}</div>
            </CardContent>
          </Card>
          <Card className="neobrutalism-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-semibold">{t("analytics.totalTransactions")}</CardTitle>
              <ArrowRightLeft className="h-5 w-5 text-chart-1" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-chart-1">{stats.total}</div>
              <div className="text-xs text-muted-foreground">{stats.transfers} transfer</div>
            </CardContent>
          </Card>
        </div>

        {/* Monthly Chart */}
        {monthlyData.length > 0 && (
          <Card className="neobrutalism-card mb-8">
            <CardHeader>
              <CardTitle className="text-xl font-bold font-manrope">{t("analytics.monthlyOverview")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyData}>
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={(value) => `${(Number(value) / 1000000).toFixed(1)}M`} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Bar dataKey="income" fill="#22c55e" name="Pemasukan" />
                  <Bar dataKey="expense" fill="#ef4444" name="Pengeluaran" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Transaction History */}
        <Card className="neobrutalism-card">
          <CardHeader>
            <CardTitle className="text-xl font-bold font-manrope">{t("analytics.transactionHistory")}</CardTitle>
          </CardHeader>
          <CardContent>
            {transactions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">{t("transactions.noTransactions")}</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b-2 border-black">
                        <TableHead
                          className="cursor-pointer hover:bg-muted/50 w-20"
                          onClick={() => requestSort("date")}
                        >
                          <div className="flex items-center font-bold text-foreground">
                            {t("common.date")} {getSortIcon("date")}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer hover:bg-muted/50 w-32"
                          onClick={() => requestSort("description")}
                        >
                          <div className="flex items-center font-bold text-foreground">
                            {t("common.description")} {getSortIcon("description")}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer hover:bg-muted/50 w-24"
                          onClick={() => requestSort("category")}
                        >
                          <div className="flex items-center font-bold text-foreground">
                            {t("common.category")} {getSortIcon("category")}
                          </div>
                        </TableHead>
                        <TableHead className="font-bold text-foreground w-20">{t("common.type")}</TableHead>
                        <TableHead
                          className="text-right cursor-pointer hover:bg-muted/50"
                          onClick={() => requestSort("amount")}
                        >
                          <div className="flex items-center justify-end font-bold text-foreground">
                            {t("common.amount")} {getSortIcon("amount")}
                          </div>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedTransactions.map((transaction) => {
                        const toAccount = transaction.toAccountId
                          ? allAccounts.find((acc) => acc.name === transaction.toAccountId)
                          : null
                        const isIncoming = transaction.toAccountId === account.name

                        return (
                          <TableRow key={transaction.id} className="neobrutalism-table-row border-b border-border">
                            <TableCell className="font-medium text-xs">{formatDateShort(transaction.date)}</TableCell>
                            <TableCell className="text-sm max-w-xs truncate">
                              <div>
                                <div className="font-medium truncate">{transaction.description}</div>
                                {transaction.subcategory && (
                                  <div className="text-xs text-muted-foreground truncate">
                                    {transaction.subcategory}
                                  </div>
                                )}
                                {toAccount && transaction.type === "transfer" && (
                                  <div className="text-xs text-muted-foreground truncate">
                                    {isIncoming ? `Dari ${transaction.accountId}` : `Ke ${toAccount.name}`}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm truncate max-w-24">
                              <div className="truncate">{transaction.category}</div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={`${getTransactionBadgeColor(transaction.type)} flex items-center gap-1 w-fit text-xs`}
                              >
                                {getTransactionIcon(transaction.type)}
                                {transaction.type === "income"
                                  ? "Masuk"
                                  : transaction.type === "expense"
                                    ? "Keluar"
                                    : "Transfer"}
                              </Badge>
                            </TableCell>
                            <TableCell
                              className={`text-right font-semibold text-sm ${isIncoming ? "text-primary" : "text-destructive"}`}
                            >
                              {transaction.type === "transfer" ? (
                                <>
                                  {isIncoming ? "+" : "-"}
                                  {formatCurrency(Math.abs(transaction.amount))}
                                </>
                              ) : transaction.type === "income" ? (
                                <>+{formatCurrency(Math.abs(transaction.amount))}</>
                              ) : (
                                <>-{formatCurrency(Math.abs(transaction.amount))}</>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex items-center justify-between mt-4 flex-wrap gap-4 px-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Tampilkan:</span>
                    <Select
                      value={String(itemsPerPage)}
                      onValueChange={(value) => {
                        setItemsPerPage(Number(value))
                        setCurrentPage(1)
                      }}
                    >
                      <SelectTrigger className="w-[75px] neobrutalism-input h-9">
                        <SelectValue placeholder={itemsPerPage} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="5">5</SelectItem>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="20">20</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-muted-foreground">
                      Halaman {currentPage} dari {Math.ceil(totalTransactionCount / itemsPerPage)}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="neobrutalism-button h-9 bg-transparent"
                        onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="neobrutalism-button h-9 bg-transparent"
                        onClick={() =>
                          setCurrentPage((prev) => Math.min(prev + 1, Math.ceil(totalTransactionCount / itemsPerPage)))
                        }
                        disabled={currentPage === Math.ceil(totalTransactionCount / itemsPerPage)}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
