"use client"

import { supabase } from "@/lib/supabase"

type UploadReceiptParams = {
  userId: string
  file: File
  transactionId?: string | number
  existingPublicUrl?: string | null
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10MB
const TARGET_MAX_BYTES = 1 * 1024 * 1024 // 1MB
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"])

function getExtFromType(type: string, fallbackName?: string) {
  if (type === "image/png") return "png"
  if (type === "image/jpeg") return "jpg"
  if (type === "image/webp") return "webp"
  if (type === "application/pdf") return "pdf"
  // Fallback to name ext if present
  const name = fallbackName || ""
  const dot = name.lastIndexOf(".")
  if (dot !== -1) return name.slice(dot + 1).toLowerCase()
  return "bin"
}

function isImageType(type: string) {
  return type.startsWith("image/")
}

function fileNameSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

function getStorageKeyFromPublicUrl(url: string) {
  // Supabase public URL looks like: .../storage/v1/object/public/receipts/<key>
  const marker = "/storage/v1/object/public/receipts/"
  const idx = url.indexOf(marker)
  if (idx === -1) return null
  return url.slice(idx + marker.length)
}

async function compressImageToWebp(file: File, maxBytes = TARGET_MAX_BYTES): Promise<Blob> {
  // If already small enough, return as-is
  if (file.size <= maxBytes) return file

  // Decode image
  const bitmap = await createImageBitmap(file)
  // Scale down if very large (max dimension ~2000px to keep reasonable size)
  const maxDim = 2000
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext("2d")
  if (!ctx) return file
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  // Try multiple qualities to meet size target
  const qualities = [0.8, 0.6, 0.4, 0.3]
  for (const q of qualities) {
    const blob: Blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b as Blob), "image/webp", q)
    })
    if (blob && blob.size <= maxBytes) {
      return blob
    }
  }

  // Fallback: last attempt (lowest quality)
  const fallback: Blob = await new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b as Blob), "image/webp", 0.25)
  })
  return fallback || file
}

export async function uploadReceipt({
  userId,
  file,
  transactionId,
  existingPublicUrl,
}: UploadReceiptParams): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Jenis file tidak didukung. Gunakan JPG/PNG/WebP atau PDF.")
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran file melebihi 10MB.")
  }

  let uploadBlob: Blob = file
  let ext = getExtFromType(file.type, file.name)

  // Try to compress images to <= 1MB
  if (isImageType(file.type)) {
    uploadBlob = await compressImageToWebp(file, TARGET_MAX_BYTES)
    ext = "webp" // after compression we store as webp
  }

  // Decide storage key
  let storageKey: string | null = null
  if (existingPublicUrl) {
    const existingKey = getStorageKeyFromPublicUrl(existingPublicUrl)
    if (existingKey) {
      storageKey = existingKey // overwrite same key
    }
  }

  if (!storageKey) {
    const base = transactionId ? `tx-${transactionId}` : `tmp-${Date.now()}-${fileNameSlug(file.name)}`
    storageKey = `${userId}/${base}.${ext}`
  }

  const { error: uploadError } = await supabase.storage.from("receipts").upload(storageKey, uploadBlob, {
    upsert: true,
    contentType: isImageType(file.type) ? "image/webp" : file.type,
  })

  if (uploadError) {
    console.error("[v0] Error uploading receipt:", uploadError)
    throw new Error("Gagal mengunggah bukti transaksi.")
  }

  const { data: publicUrlData } = supabase.storage.from("receipts").getPublicUrl(storageKey)
  return publicUrlData.publicUrl
}
