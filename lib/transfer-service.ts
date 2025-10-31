import type { Account, Transaction } from "@/types"

export interface TransferRequest {
  fromAccountId: string
  toAccountId: string
  amount: number
  description: string
  subcategory: string
}

export interface TransferResult {
  success: boolean
  message: string
  transactions?: Transaction[]
  updatedAccounts?: Account[]
}

export class TransferService {
  // BARU: Fungsi private untuk menghitung saldo akhir (final balance) secara real-time
  private static getFinalBalance(targetAccount: Account, allTransactions: Transaction[]): number {
    // Dimulai dari saldo awal yang tersimpan di objek akun
    let finalBalance = targetAccount.balance;

    allTransactions.forEach(tx => {
      // Logika untuk transfer
      if (tx.type === 'transfer') {
        // Jika akun ini adalah sumber dana (transfer keluar)
        if (String(tx.accountId) === String(targetAccount.id)) {
          finalBalance -= Math.abs(tx.amount);
        }
        // Jika akun ini adalah tujuan dana (transfer masuk)
        if (String(tx.toAccountId) === String(targetAccount.id)) {
          finalBalance += Math.abs(tx.amount);
        }
      } 
      // Logika untuk Pemasukan / Pengeluaran biasa
      else if (String(tx.accountId) === String(targetAccount.id)) {
        if (tx.type === 'income') {
          finalBalance += Math.abs(tx.amount);
        } else if (tx.type === 'expense') {
          finalBalance -= Math.abs(tx.amount);
        }
      }
    });

    return finalBalance;
  }

  // MODIFIKASI: validateTransfer sekarang butuh riwayat transaksi
  static validateTransfer(
    request: TransferRequest, 
    accounts: Account[],
    allTransactions: Transaction[] // <-- Tambahan parameter
  ): { isValid: boolean; error?: string } {
    const fromAccount = accounts.find((acc) => String(acc.id) === String(request.fromAccountId))
    const toAccount = accounts.find((acc) => String(acc.id) === String(request.toAccountId))

    if (!fromAccount) {
      return { isValid: false, error: "Akun asal tidak ditemukan" }
    }

    if (!toAccount) {
      return { isValid: false, error: "Akun tujuan tidak ditemukan" }
    }

    if (fromAccount.id === toAccount.id) {
      return { isValid: false, error: "Akun asal dan tujuan tidak boleh sama" }
    }

    if (request.amount <= 0) {
      return { isValid: false, error: "Jumlah transfer harus lebih dari 0" }
    }

    // MODIFIKASI: Validasi saldo menggunakan final balance yang dihitung secara real-time
    const finalBalance = this.getFinalBalance(fromAccount, allTransactions);
    if (finalBalance < request.amount) {
      return { isValid: false, error: `Saldo tidak mencukupi. Saldo saat ini: ${finalBalance}` }
    }

    return { isValid: true }
  }

  static processTransfer(
    request: TransferRequest,
    accounts: Account[],
    existingTransactions: Transaction[],
  ): TransferResult {
    // MODIFIKASI: Kirim riwayat transaksi ke fungsi validasi
    const validation = this.validateTransfer(request, accounts, existingTransactions)

    if (!validation.isValid) {
      return {
        success: false,
        message: validation.error || "Transfer tidak valid",
      }
    }

    const fromAccount = accounts.find((acc) => String(acc.id) === String(request.fromAccountId))!
    const toAccount = accounts.find((acc) => String(acc.id) === String(request.toAccountId))!

    const transactionId = `transfer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const currentDate = new Date().toISOString().split("T")[0]

    const transferTransaction: Transaction = {
      id: transactionId,
      date: currentDate,
      description: request.description,
      amount: request.amount,
      type: "transfer",
      category: "Mutasi",
      subcategory: request.subcategory,
      accountId: request.fromAccountId,
      toAccountId: request.toAccountId,
    }

    // MODIFIKASI: Hitung saldo baru berdasarkan final balance, bukan saldo awal
    const fromAccountFinalBalance = this.getFinalBalance(fromAccount, existingTransactions);
    const toAccountFinalBalance = this.getFinalBalance(toAccount, existingTransactions);

    const updatedAccounts = accounts.map((account) => {
      if (String(account.id) === String(request.fromAccountId)) {
        return { ...account, balance: fromAccountFinalBalance - request.amount }
      }
      if (String(account.id) === String(request.toAccountId)) {
        return { ...account, balance: toAccountFinalBalance + request.amount }
      }
      return account
    })

    return {
      success: true,
      message: `Transfer berhasil dari ${fromAccount.name} ke ${toAccount.name}`,
      transactions: [transferTransaction, ...existingTransactions], // <-- Gabungkan transaksi baru
      updatedAccounts,
    }
  }

  static getTransferFee(fromAccountType: string, toAccountType: string, amount: number): number {
    // Simple fee calculation logic
    if (fromAccountType === "bank" && toAccountType === "bank") {
      return amount > 1000000 ? 6500 : 2500 // Inter-bank transfer fee
    }
    if (fromAccountType === "ewallet" && toAccountType === "bank") {
      return 2500 // E-wallet to bank fee
    }
    if (fromAccountType === "bank" && toAccountType === "ewallet") {
      return 0 // Bank to e-wallet usually free
    }
    return 0 // E-wallet to e-wallet usually free
  }

  static formatTransferDescription(fromAccount: Account, toAccount: Account, subcategory: string): string {
    const subcategoryMap: Record<string, string> = {
      "Transfer Antar Akun": `Transfer dari ${fromAccount.name} ke ${toAccount.name}`,
      "Tarik Tunai": `Tarik tunai dari ${fromAccount.name}`,
      "Top Up": `Top up ${toAccount.name} dari ${fromAccount.name}`,
      "Setor Tunai": `Setor tunai ke ${toAccount.name}`,
    }

    return subcategoryMap[subcategory] || `Transfer dari ${fromAccount.name} ke ${toAccount.name}`
  }
}
