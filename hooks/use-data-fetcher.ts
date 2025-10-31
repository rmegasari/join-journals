"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { cacheService } from "@/lib/cache-service"

interface UseFetcherOptions {
  cacheKey?: string
  cacheTtl?: number // in seconds
  enabled?: boolean
}

export function useDataFetcher<T>(
  fetchFn: () => Promise<T>,
  options: UseFetcherOptions = {},
): {
  data: T | null
  loading: boolean
  error: Error | null
  refetch: () => Promise<void>
} {
  const { cacheKey, cacheTtl = 300, enabled = true } = options
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const isMountedRef = useRef(true)
  const fetchFnRef = useRef(fetchFn)

  useEffect(() => {
    fetchFnRef.current = fetchFn
  }, [fetchFn])

  const fetchData = useCallback(async () => {
    if (!enabled) {
      setLoading(false)
      return
    }

    // Check cache first
    if (cacheKey) {
      const cachedData = cacheService.get<T>(cacheKey)
      if (cachedData) {
        setData(cachedData)
        setLoading(false)
        return
      }
    }

    try {
      setLoading(true)
      setError(null)
      const result = await fetchFnRef.current()

      if (isMountedRef.current) {
        setData(result)
        if (cacheKey) {
          cacheService.set(cacheKey, result, cacheTtl)
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err : new Error(String(err)))
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false)
      }
    }
  }, [cacheKey, cacheTtl, enabled])

  useEffect(() => {
    fetchData()

    return () => {
      isMountedRef.current = false
    }
  }, [fetchData])

  const refetch = useCallback(async () => {
    if (cacheKey) {
      cacheService.clear(cacheKey)
    }
    await fetchData()
  }, [fetchData, cacheKey])

  return { data, loading, error, refetch }
}
