"use client"

import type React from "react"

import { useState, useEffect, useMemo, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useTranslation } from "@/contexts/language-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Area,
  AreaChart,
} from "recharts"
import {
  TrendingUp,
  TrendingDown,
  PieChartIcon,
  BarChart3,
  CalendarIcon,
  FileText,
  ImageIcon,
  FileSpreadsheet,
  ChevronDown,
  Loader2,
  Target,
  Repeat,
  PiggyBank,
} from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { HelpTooltip } from "@/components/help-tooltip"
import { supabase } from "@/lib/supabase"
import { BudgetManager } from "@/components/budget-manager"
import { useAuth } from "@/contexts/auth-context"

// Tipe data untuk transaksi dari database
interface DatabaseTransaction {
  id: string
  date: string
  category: string
  "sub-category": string
  nominal: number
  account: string
  destination_account?: string
  user_id: string
  [key: string]: any
}

// Tipe data untuk platform dari database
interface DatabasePlatform {
  id: string
  account?: string
  name?: string
  saldo?: number
  type_account?: string
  type?: string
  color?: string
  user_id: string
  [key: string]: any
}

// Tipe data untuk transaksi yang sudah diproses
interface ProcessedTransaction {
  id: string
  date: string
  type: "income" | "expense" | "transfer"
  category: string
  subCategory: string
  amount: number
  account?: string
  toAccountName?: string
}

// Fungsi helper untuk mendapatkan tanggal awal dan akhir bulan ini
const getMonthDateRange = () => {
  const now = new Date()
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)

  const formatDate = (date: Date) => date.toISOString().split("T")[0]

  return {
    start: formatDate(firstDay),
    end: formatDate(lastDay),
  }
}

function applyExportBlackWhite(node: HTMLElement) {
  const prevAttr = node.getAttribute("data-export-root")
  node.setAttribute("data-export-root", "true")

  const style = document.createElement("style")
  style.setAttribute("data-export-style", "true")
  style.textContent = `
    /* Force hex-only, black & white palette inside export subtree */
    [data-export-root="true"] {
      color-scheme: light !important;
      background: none !important;
      background-color: #ffffff !important;
      color: #111827 !important;
      /* enforce system font to avoid remote @font-face and CORS */
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans", sans-serif !important;
    }
    [data-export-root="true"] *, 
    [data-export-root="true"] ::before, 
    [data-export-root="true"] ::after {
      color: #111827 !important;
      background: none !important;
      background-color: transparent !important;
      background-image: none !important;
      border-color: #e5e7eb !important;
      border-image: none !important;
      outline: none !important;
      outline-color: #e5e7eb !important;
      box-shadow: none !important;
      text-shadow: none !important;
      filter: none !important;
      caret-color: #111827 !important;
      accent-color: #111827 !important;
      text-decoration-color: #111827 !important;
      column-rule-color: #e5e7eb !important;
      /* enforce system font across subtree */
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans", sans-serif !important;
    }
    /* Ensure charts/SVGs render in BW */
    [data-export-root="true"] svg,
    [data-export-root="true"] svg *,
    [data-export-root="true"] [role="img"],
    [data-export-root="true"] [data-recharts-wrapper],
    [data-export-root="true"] [data-recharts-wrapper] * {
      fill: #111827 !important;
      stroke: #111827 !important;
      stop-color: #111827 !important;
    }
    /* Common cards */
    [data-export-root="true"] .neobrutalism-card {
      background-color: #ffffff !important;
      border: 2px solid #111827 !important;
    }
  `
  document.head.appendChild(style)

  return () => {
    if (prevAttr == null) node.removeAttribute("data-export-root")
    else node.setAttribute("data-export-root", prevAttr)
    style.remove()
  }
}

export default function AnalyticsPage() {
  const { user } = useAuth()
  const [transactions, setTransactions] = useState<ProcessedTransaction[]>([])
  const [monthlyData, setMonthlyData] = useState<any[]>([])
  const [categoryData, setCategoryData] = useState<any[]>([])
  const [accountData, setAccountData] = useState<any[]>([])
  const [platformBalances, setPlatformBalances] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [startDate, setStartDate] = useState(getMonthDateRange().start)
  const [endDate, setEndDate] = useState(getMonthDateRange().end) // FIX: Changed getMonthMonthDateRange to getMonthDateRange
  const [chartType, setChartType] = useState("overview")
  const { t } = useTranslation()

  const colorMap: Record<string, string> = {
    red: "#ef4444",
    blue: "#3b82f6",
    green: "#22c55e",
    yellow: "#eab308",
    purple: "#8b5cf6",
    pink: "#ec4899",
    orange: "#f97316",
    gray: "#6b7280",
    indigo: "#6366f1",
    teal: "#14b8a6",
  }

  const processMonthlyData = (data: ProcessedTransaction[], platformData: any[]) => {
    // Cari tahu dulu nama akun mana saja yang merupakan akun tabungan
    const savingsAccountNames = new Set(
      platformData.filter((platform) => platform.saving === true).map((platform) => platform.account?.trim()),
    )

    const monthlyStats: Record<string, { income: number; expense: number; savings: number; date: Date }> = {}

    data.forEach((tx) => {
      const date = new Date(tx.date)
      const monthKey = `${date.getFullYear()}-${String(date.getMonth()).padStart(2, "0")}`

      if (!monthlyStats[monthKey]) {
        monthlyStats[monthKey] = { income: 0, expense: 0, savings: 0, date: date }
      }

      // Hitung Pemasukan & Pengeluaran (untuk chart Pemasukan vs Pengeluaran)
      if (tx.type === "income") {
        monthlyStats[monthKey].income += tx.amount
      } else if (tx.type === "expense") {
        monthlyStats[monthKey].expense += tx.amount
      }

      // Hitung Tabungan (untuk chart Tabungan dari Waktu ke Waktu)
      const sourceAccount = tx.account?.trim()
      const destAccount = tx.toAccountName?.trim()
      const isIncomeToSavings = tx.type === "income" && savingsAccountNames.has(sourceAccount)
      const isTransferToSavings = tx.type === "transfer" && savingsAccountNames.has(destAccount)

      if (isIncomeToSavings || isTransferToSavings) {
        monthlyStats[monthKey].savings += tx.amount
      }
    })

    return Object.values(monthlyStats)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((values) => ({
        month: values.date.toLocaleDateString("id-ID", { year: "2-digit", month: "short" }),
        income: values.income,
        expense: Math.abs(values.expense),
        savings: values.savings, // <-- SEKARANG INI ADALAH NILAI TABUNGAN YANG BENAR
        cashFlow: values.income - values.expense,
      }))
  }

  const processCategoryData = (data: ProcessedTransaction[]) => {
    const categoryStats: Record<string, number> = {}
    const expenseTransactions = data.filter((tx) => tx.type === "expense")
    expenseTransactions.forEach((tx) => {
      const categoryName = tx.subCategory || "Lainnya"
      if (!categoryStats[categoryName]) {
        categoryStats[categoryName] = 0
      }
      categoryStats[categoryName] += Math.abs(tx.amount)
    })
    const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899"]
    return Object.entries(categoryStats).map(([name, value], index) => ({
      name,
      value,
      color: colors[index % colors.length],
    }))
  }

  useEffect(() => {
    const fetchData = async () => {
      if (!startDate || !endDate || !user) return

      setLoading(true)
      setError(null)

      try {
        const transactionQuery = supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          // .neq("category", "Mutasi")
          .gte("date", startDate)
          .lte("date", endDate)

        const { data: transactionData, error: transactionError } = await transactionQuery as { data: DatabaseTransaction[] | null, error: any }
        if (transactionError) throw transactionError

        const { data: platformData, error: platformError } = await supabase
          .from("platforms")
          .select("*")
          .eq("user_id", user.id) as { data: DatabasePlatform[] | null, error: any }
        if (platformError) throw platformError
        console.log("Fetched platform data:", platformData)

        const processedTransactions: ProcessedTransaction[] = (transactionData || []).map((tx) => ({
          id: tx.id,
          date: tx.date,
          // PERBAIKAN DI SINI
          type: tx.category === "Pemasukan" ? "income" : tx.category === "Mutasi" ? "transfer" : "expense",
          category: tx.category,
          subCategory: tx["sub-category"],
          amount: tx.nominal,
          account: tx.account, // sumber
          toAccountName: tx.destination_account, // tujuan
        }))

        setTransactions(processedTransactions)
        setMonthlyData(processMonthlyData(processedTransactions, platformData || []))
        setCategoryData(processCategoryData(processedTransactions))
        setPlatformBalances(platformData || [])

        setAccountData(
          (platformData || []).map((acc) => ({
            name: acc.account || acc.name || "Unknown Account",
            balance: acc.saldo || 0,
            type: acc.type_account || acc.type || "unknown",
            color: acc.color ? acc.color.replace("bg-", "").replace("-500", "") : "gray",
          })),
        )
      } catch (err) {
        console.error("Error fetching analytics data:", err)
        setError("Gagal memuat data analytics. Periksa koneksi database dan pastikan tabel sudah dibuat.")
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [startDate, endDate, user])

  const { totalIncome, totalExpense, totalCashFlow, totalSavings, savingsRate } = useMemo(() => {
    // 1. Hitung Pemasukan & Pengeluaran dari data bulanan
    const income = monthlyData.reduce((sum, period) => sum + period.income, 0)
    const expense = monthlyData.reduce((sum, period) => sum + period.expense, 0)

    // 2. Hitung Arus Kas (Cash Flow)
    const cashFlow = income - expense

    // 3. Hitung Total Tabungan (Savings) dari data transaksi mentah
    const savingsAccountNames = new Set(
      platformBalances
        .filter((platform) => platform.saving === true)
        .map((platform) => platform.account?.trim()), // Pakai .trim() untuk keamanan
    )

    const savingsAmount = transactions
      .filter((tx) => {
        const sourceAccount = tx.account?.trim()
        const destAccount = tx.toAccountName?.trim()

        const isIncomeToSavings = tx.type === "income" && savingsAccountNames.has(sourceAccount)
        const isTransferToSavings = tx.type === "transfer" && savingsAccountNames.has(destAccount)

        return isIncomeToSavings || isTransferToSavings
      })
      .reduce((sum, tx) => sum + tx.amount, 0)

    // 4. Hitung Tingkat Tabungan (berdasarkan Cash Flow)
    const rate = income > 0 ? ((savingsAmount / income) * 100).toFixed(1) : "0"

    return {
      totalIncome: income,
      totalExpense: expense,
      totalCashFlow: cashFlow,
      totalSavings: savingsAmount,
      savingsRate: rate,
    }
  }, [monthlyData, platformBalances, transactions]) // <-- Pastikan 'transactions' ada di sini

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(amount)
  }

  const formatCompactCurrency = (amount: number) => {
    const sign = amount < 0 ? "-" : "" // simpan tanda minus kalau negatif
    const absAmount = Math.abs(amount) // pakai nilai absolut untuk formatting

    if (absAmount >= 1_000_000) return `${sign}${(absAmount / 1_000_000).toFixed(1)}M`
    if (absAmount >= 1_000) return `${sign}${(absAmount / 1_000).toFixed(0)}K`
    return `${sign}${absAmount.toString()}`
  }

  const exportToPDF = async () => {
    try {
      if (loading || error) {
        alert("Data belum siap diexport. Mohon tunggu atau periksa error.")
        return
      }
      setExporting(true)

      const [{ toPng }, { default: jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")])

      const doc = new jsPDF({ unit: "mm", format: "a4" })

      const captureAndAddToPdf = async (
        node: HTMLElement,
        pdf: InstanceType<typeof jsPDF>,
        opts?: { marginMm?: number; title?: string; startY?: number },
      ) => {
        const cleanup = applyExportBlackWhite(node)
        try {
          const marginMm = opts?.marginMm ?? 10
          const pixelRatio = 2
          const dataUrl = await toPng(node, {
            pixelRatio,
            backgroundColor: "#ffffff",
            cacheBust: true,
            skipFonts: true,
            style: {
              fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans", sans-serif',
            },
          })

          const imgProps = {
            wPx: node.offsetWidth * pixelRatio,
            hPx: node.offsetHeight * pixelRatio,
          }

          const pageW = pdf.internal.pageSize.getWidth()
          const pageH = pdf.internal.pageSize.getHeight()
          const usableW = pageW - marginMm * 2

          // Keep aspect ratio based on px dimensions
          const scale = usableW / (imgProps.wPx / pixelRatio)
          const imgWmm = usableW
          const imgHmm = (imgProps.hPx / pixelRatio) * scale

          // Add new page when needed (except for the very first page)
          const isFirstPage = (pdf as any).__v0_page_count ? false : true
          if (!isFirstPage) pdf.addPage()
          ;(pdf as any).__v0_page_count = ((pdf as any).__v0_page_count || 0) + 1

          const y = Math.max(marginMm, (pageH - imgHmm) / 2)
          pdf.addImage(dataUrl, "PNG", marginMm, y, imgWmm, imgHmm)
        } finally {
          cleanup()
        }
      }

      const sections: Array<{ ref: React.RefObject<HTMLDivElement | null>; label: string }> = [
        { ref: pageRefCards, label: "Ringkasan" },
        { ref: pageRefOverview, label: "Overview" },
        { ref: pageRefCategories, label: "Kategori" },
        { ref: pageRefAccountsBudget, label: "Akun & Budget" },
        { ref: pageRefTrends, label: "Tren" },
      ]

      const headerText = `Analytics Report (${startDate} s/d ${endDate})`
      doc.setFontSize(14)
      doc.text(headerText, 10, 15)
      const contentStartY = 25

      let isFirstSection = true
      for (const s of sections) {
        const el = s.ref.current
        if (!el) continue

        if (isFirstSection) {
          await captureAndAddToPdf(el, doc, { marginMm: 10, title: s.label, startY: contentStartY })
          isFirstSection = false
        } else {
          // No need to add page here, captureAndAddToPdf handles it
          await captureAndAddToPdf(el, doc, { marginMm: 10, title: s.label })
        }
      }

      const fileName = `analytics_${startDate}_${endDate}.pdf`
      doc.save(fileName)
    } catch (e) {
      console.error("[v0] Export PDF error:", e)
      alert("Terjadi kesalahan saat export PDF.")
    } finally {
      setExporting(false)
    }
  }

  const exportToCSV = () => {
    if (transactions.length === 0) {
      alert("Tidak ada data untuk diexport.")
      return
    }
    const headers = ["ID", "Tanggal", "Tipe", "Kategori", "Sub-Kategori", "Jumlah"]
    const csvRows = [
      headers.join(","),
      ...transactions.map((tx) =>
        [tx.id, tx.date, tx.type, tx.category, `"${tx.subCategory || ""}"`, tx.amount].join(","),
      ),
    ]

    const csvString = csvRows.join("\n")
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob)
      link.setAttribute("href", url)
      link.setAttribute("download", `analytics_export_${new Date().toISOString().split("T")[0]}.csv`)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }
  }

  const exportToJPEG = async () => {
    try {
      if (loading || error) {
        alert("Data belum siap diexport. Mohon tunggu atau periksa error.")
        return
      }
      setExporting(true)

      const [{ toJpeg }, { default: JSZip }] = await Promise.all([import("html-to-image"), import("jszip")])

      const sections: Array<{ ref: React.RefObject<HTMLDivElement | null>; label: string }> = [
        { ref: pageRefCards, label: "01-Ringkasan" },
        { ref: pageRefOverview, label: "02-Overview" },
        { ref: pageRefCategories, label: "03-Kategori" },
        { ref: pageRefAccountsBudget, label: "04-Akun-Budget" },
        { ref: pageRefTrends, label: "05-Tren" },
      ]

      const zip = new JSZip()
      const folder = zip.folder(`analytics-reports_${startDate}_${endDate}`)

      const captureSectionToZip = async (node: HTMLElement, baseName: string) => {
        const cleanup = applyExportBlackWhite(node)
        try {
          const pixelRatio = 2
          const dataUrl = await toJpeg(node, {
            pixelRatio,
            backgroundColor: "#ffffff",
            quality: 0.95,
            cacheBust: true,
            skipFonts: true,
            style: {
              fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans", sans-serif',
            },
          })

          // Optionally slice tall sections into multiple images
          const img = new Image()
          img.crossOrigin = "anonymous"
          img.src = dataUrl
          await new Promise((res, rej) => {
            img.onload = () => res(null)
            img.onerror = (err) => rej(err)
          })

          const maxSliceHeight = 1800 // px per slice
          if (img.height <= maxSliceHeight) {
            folder?.file(`${baseName}.jpg`, dataUrl.split(",")[1]!, { base64: true })
            return
          }

          const slices = Math.ceil(img.height / maxSliceHeight)
          for (let i = 0; i < slices; i++) {
            const sliceCanvas = document.createElement("canvas")
            const sliceCtx = sliceCanvas.getContext("2d")!
            const sliceHeight = Math.min(maxSliceHeight, img.height - i * maxSliceHeight)
            sliceCanvas.width = img.width
            sliceCanvas.height = sliceHeight
            sliceCtx.drawImage(img, 0, i * maxSliceHeight, img.width, sliceHeight, 0, 0, img.width, sliceHeight)
            const sliceUrl = sliceCanvas.toDataURL("image/jpeg", 0.95)
            folder?.file(`${baseName}_part-${String(i + 1).padStart(2, "0")}.jpg`, sliceUrl.split(",")[1]!, {
              base64: true,
            })
          }
        } finally {
          cleanup()
        }
      }

      for (const { ref, label } of sections) {
        const node = ref.current
        if (!node) continue
        await captureSectionToZip(node, label)
      }

      const content = await zip.generateAsync({ type: "blob" })
      const url = URL.createObjectURL(content)
      const a = document.createElement("a")
      a.href = url
      a.download = `analytics-reports_${startDate}_${endDate}.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error("[v0] Export JPEG error:", e)
      alert("Terjadi kesalahan saat export JPEG.")
    } finally {
      setExporting(false)
    }
  }

  const [exporting, setExporting] = useState(false)
  const exportContainerRef = useRef<HTMLDivElement | null>(null)
  const pageRefCards = useRef<HTMLDivElement | null>(null)
  const pageRefOverview = useRef<HTMLDivElement | null>(null)
  const pageRefCategories = useRef<HTMLDivElement | null>(null)
  const pageRefAccountsBudget = useRef<HTMLDivElement | null>(null)
  const pageRefTrends = useRef<HTMLDivElement | null>(null)

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-4xl font-bold text-foreground font-manrope flex items-center gap-2">
              Analytics
              <HelpTooltip content="Halaman analisis keuangan dengan berbagai grafik dan metrik." />
            </h1>
          </div>
          <div className="flex items-center gap-3 flex-wrap w-full md:w-auto justify-start md:justify-end">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Label htmlFor="startDate" className="text-sm font-semibold">
                {t("common.from")}:
              </Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="neobrutalism-input w-full sm:w-auto"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Label htmlFor="endDate" className="text-sm font-semibold">
                {t("common.to")}:
              </Label>
              <Input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="neobrutalism-input w-full sm:w-auto"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button className="neobrutalism-button flex items-center gap-1" disabled={exporting}>
                  <FileText className="h-4 w-4 mr-2" /> {exporting ? "Exporting..." : "Export"}{" "}
                  <ChevronDown className="h-4 w-4 ml-2" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-2" align="end">
                <Button
                  variant="ghost"
                  className="w-full justify-start text-sm"
                  onClick={exportToPDF}
                  disabled={exporting}
                >
                  <FileText className="h-4 w-4 mr-2" /> Export PDF
                </Button>
                <Button variant="ghost" className="w-full justify-start text-sm" onClick={exportToJPEG}>
                  <ImageIcon className="h-4 w-4 mr-2" /> Export JPEG
                </Button>
                <Button variant="ghost" className="w-full justify-start text-sm" onClick={exportToCSV}>
                  <FileSpreadsheet className="h-4 w-4 mr-2" /> Export CSV (Excel)
                </Button>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="text-center py-20 text-destructive">{error}</div>
        ) : (
          <>
            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5 max-w-6xl">
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalIncome")}</CardTitle>
                  <TrendingUp className="h-5 w-5 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-primary break-words">{formatCompactCurrency(totalIncome)}</div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalIncome)}</div>
                </CardContent>
              </Card>

              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalExpense")}</CardTitle>
                  <TrendingDown className="h-5 w-5 text-destructive" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-destructive break-words">
                    {formatCompactCurrency(totalExpense)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalExpense)}</div>
                </CardContent>
              </Card>

              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.cashFlow")}</CardTitle>
                  <Repeat className="h-5 w-5 text-chart-1" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-chart-1 break-words">
                    {formatCompactCurrency(totalCashFlow)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalCashFlow)}</div>
                  <div className="text-xs text-muted-foreground mt-1">Pemasukan - Pengeluaran</div>
                </CardContent>
              </Card>

              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalSavings")}</CardTitle>
                  <PiggyBank className="h-5 w-5 text-blue-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-blue-500 break-words">
                    {formatCompactCurrency(totalSavings)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalSavings)}</div>
                  <div className="text-xs text-muted-foreground mt-1">Periode ini</div>
                </CardContent>
              </Card>

              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.savingRate")}</CardTitle>
                  <PieChartIcon className="h-5 w-5 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-primary">{savingsRate}%</div>
                  <p className="text-xs text-foreground">Target: 30%</p>
                </CardContent>
              </Card>
            </div>

            <div className="mb-6">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={chartType === "overview" ? "default" : "outline"}
                  onClick={() => setChartType("overview")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <BarChart3 className="h-4 w-4 mr-2" />
                  Overview
                </Button>
                <Button
                  variant={chartType === "categories" ? "default" : "outline"}
                  onClick={() => setChartType("categories")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <PieChartIcon className="h-4 w-4 mr-2" />
                  Kategori
                </Button>
                <Button
                  variant={chartType === "accounts" ? "default" : "outline"}
                  onClick={() => setChartType("accounts")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <BarChart3 className="h-4 w-4 mr-2" />
                  Akun
                </Button>
                <Button
                  variant={chartType === "budget" ? "default" : "outline"}
                  onClick={() => setChartType("budget")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <Target className="h-4 w-4 mr-2" />
                  Budget
                </Button>
                <Button
                  variant={chartType === "trends" ? "default" : "outline"}
                  onClick={() => setChartType("trends")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <CalendarIcon className="h-4 w-4 mr-2" />
                  Tren
                </Button>
                <Button
                  variant={chartType === "forecast" ? "default" : "outline"}
                  onClick={() => setChartType("forecast")}
                  className="neobrutalism-button flex items-center gap-1"
                >
                  <TrendingUp className="h-4 w-4 mr-2" />
                  {t("analytics.forecasting")}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {chartType === "overview" && (
                <>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("transactions.income")} vs {t("transactions.expense")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Legend />
                          <Bar dataKey="income" fill="#22c55e" name="Pemasukan" />
                          <Bar dataKey="expense" fill="#ef4444" name="Pengeluaran" />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">{t("analytics.savingsOverTime")}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Area
                            type="monotone"
                            dataKey="savings"
                            stroke="#3b82f6"
                            fill="#3b82f6"
                            fillOpacity={0.3}
                            name="Tabungan"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </>
              )}
              {chartType === "categories" && (
                <>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("analytics.expenseByCategory")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={320}>
                        <PieChart>
                          <Pie
                            data={categoryData}
                            cx="50%"
                            cy="50%"
                            outerRadius={110}
                            dataKey="value"
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          >
                            {categoryData.map((entry, index) => (
                              <Cell key={`cell-exp-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("analytics.expenseComposition")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {categoryData.map((category, index) => (
                          <div key={index} className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-4 h-4 rounded-full" style={{ backgroundColor: category.color }} />
                              <span className="font-medium text-sm">{category.name}</span>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-sm">{formatCompactCurrency(category.value)}</div>
                              <div className="text-xs text-foreground">
                                {(
                                  (category.value / categoryData.reduce((sum, cat) => sum + cat.value, 0)) *
                                  100
                                ).toFixed(1)}
                                %
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
              {chartType === "accounts" && (
                <>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">{t("analytics.accountBalances")}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={accountData} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                          <YAxis dataKey="name" type="category" width={100} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Bar dataKey="balance" fill="#3b82f6" name="Saldo" />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("analytics.accountComposition")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {accountData.map((account, index) => (
                          <div key={index} className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div
                                className="w-4 h-4 rounded-full border border-black"
                                style={{ backgroundColor: colorMap[account.color] || colorMap.gray }}
                              />
                              <div>
                                <div className="font-medium text-sm">{account.name}</div>
                                <div className="text-xs text-foreground capitalize">{account.type}</div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-sm">{formatCompactCurrency(account.balance)}</div>
                              <div className="text-xs text-foreground">
                                {accountData.reduce((sum, acc) => sum + acc.balance, 0) > 0
                                  ? (
                                      (account.balance / accountData.reduce((sum, acc) => sum + acc.balance, 0)) *
                                      100
                                    ).toFixed(1)
                                  : "0"}
                                %
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
              {chartType === "budget" && (
                <div className="col-span-1 lg:col-span-2">
                  <BudgetManager transactions={transactions} />
                </div>
              )}
              {chartType === "trends" && (
                <>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("analytics.monthlyExpenseTrends")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Line type="monotone" dataKey="expense" stroke="#ef4444" strokeWidth={3} name="Pengeluaran" />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  <Card className="neobrutalism-card">
                    <CardHeader>
                      <CardTitle className="text-xl font-bold font-manrope">
                        {t("analytics.monthlyIncomeTrends")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Line type="monotone" dataKey="income" stroke="#22c55e" strokeWidth={3} name="Pemasukan" />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </>
              )}
              {chartType === "forecast" && (
                <Card className="neobrutalism-card col-span-1 lg:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-xl font-bold font-manrope">Forecasting (Segera Hadir)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-20 text-muted-foreground">
                      {t("analytics.forecastingComingSoon")}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}
      </div>

      {!loading && !error && (
        <div
          ref={exportContainerRef}
          data-export-root="true"
          style={{
            position: "fixed",
            left: "-10000px",
            top: 0,
            width: "1000px",
            background: "#ffffff",
            padding: "16px",
            zIndex: -1,
          }}
        >
          {/* Header */}
          <div className="mb-4">
            <h2 className="text-2xl font-bold">Analytics Report</h2>
            <p className="text-sm">{`Periode: ${startDate} s/d ${endDate}`}</p>
          </div>

          {/* Page 1: Cards (Ringkasan) */}
          <div ref={pageRefCards}>
            <h3 className="text-xl font-semibold mb-3">Ringkasan</h3>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {/* Total Income */}
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalIncome")}</CardTitle>
                  <TrendingUp className="h-5 w-5 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-primary break-words">{formatCompactCurrency(totalIncome)}</div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalIncome)}</div>
                </CardContent>
              </Card>
              {/* Total Expense */}
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalExpense")}</CardTitle>
                  <TrendingDown className="h-5 w-5 text-destructive" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-destructive break-words">
                    {formatCompactCurrency(totalExpense)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalExpense)}</div>
                </CardContent>
              </Card>
              {/* Cash Flow */}
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.cashFlow")}</CardTitle>
                  <Repeat className="h-5 w-5 text-chart-1" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-chart-1 break-words">
                    {formatCompactCurrency(totalCashFlow)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalCashFlow)}</div>
                  <div className="text-xs text-muted-foreground mt-1">Pemasukan - Pengeluaran</div>
                </CardContent>
              </Card>
              {/* Total Savings */}
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.totalSavings")}</CardTitle>
                  <PiggyBank className="h-5 w-5 text-blue-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-blue-500 break-words">
                    {formatCompactCurrency(totalSavings)}
                  </div>
                  <div className="text-xs text-foreground mt-1">{formatCurrency(totalSavings)}</div>
                  <div className="text-xs text-muted-foreground mt-1">Periode ini</div>
                </CardContent>
              </Card>
              {/* Saving Rate */}
              <Card className="neobrutalism-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">{t("analytics.savingRate")}</CardTitle>
                  <PieChartIcon className="h-5 w-5 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-lg font-bold text-primary">{savingsRate}%</div>
                  <p className="text-xs text-foreground">Target: 30%</p>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Page 2: Overview */}
          <div ref={pageRefOverview} className="mt-6">
            <h3 className="text-xl font-semibold mb-3">Overview</h3>
            <Card className="neobrutalism-card mb-4">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">
                  {t("transactions.income")} vs {t("transactions.expense")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Legend />
                    <Bar dataKey="income" fill="#22c55e" name="Pemasukan" />
                    <Bar dataKey="expense" fill="#ef4444" name="Pengeluaran" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="neobrutalism-card">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.savingsOverTime")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Area
                      type="monotone"
                      dataKey="savings"
                      stroke="#3b82f6"
                      fill="#3b82f6"
                      fillOpacity={0.3}
                      name="Tabungan"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Page 3: Categories */}
          <div ref={pageRefCategories} className="mt-6">
            <h3 className="text-xl font-semibold mb-3">Kategori</h3>
            <Card className="neobrutalism-card mb-4">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.expenseByCategory")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      outerRadius={110}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-exp-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="neobrutalism-card">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.expenseComposition")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {categoryData.map((category, index) => (
                    <div key={index} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-4 h-4 rounded-full" style={{ backgroundColor: category.color }} />
                        <span className="font-medium text-sm">{category.name}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-sm">{formatCompactCurrency(category.value)}</div>
                        <div className="text-xs text-foreground">
                          {((category.value / categoryData.reduce((sum, cat) => sum + cat.value, 0)) * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Page 4: Accounts + Budget */}
          <div ref={pageRefAccountsBudget} className="mt-6">
            <h3 className="text-xl font-semibold mb-3">Akun & Budget</h3>
            <Card className="neobrutalism-card mb-4">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.accountBalances")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={accountData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Bar dataKey="balance" fill="#3b82f6" name="Saldo" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="neobrutalism-card">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">Budget</CardTitle>
              </CardHeader>
              <CardContent>
                <div style={{ width: "100%" }}>
                  <BudgetManager transactions={transactions} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Page 5: Trends */}
          <div ref={pageRefTrends} className="mt-6">
            <h3 className="text-xl font-semibold mb-3">Tren</h3>
            <Card className="neobrutalism-card mb-4">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.monthlyExpenseTrends")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Line type="monotone" dataKey="expense" stroke="#ef4444" strokeWidth={3} name="Pengeluaran" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="neobrutalism-card">
              <CardHeader>
                <CardTitle className="text-xl font-bold font-manrope">{t("analytics.monthlyIncomeTrends")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Line type="monotone" dataKey="income" stroke="#22c55e" strokeWidth={3} name="Pemasukan" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
