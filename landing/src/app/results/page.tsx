'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { loadResultSession } from '@/lib/result-store'
import type { ResultSession } from '@/lib/result-store'
import ResultView from '@/components/ResultView'

export default function ResultsPage() {
  const router = useRouter()
  const [session, setSession] = useState<ResultSession | null>(null)

  useEffect(() => {
    const s = loadResultSession()
    if (!s) {
      router.replace('/')
      return
    }
    setSession(s)
  }, [router])

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--color-stone)' }}>
        <p className="font-mono text-xs text-graphite animate-pulse">Loading result…</p>
      </div>
    )
  }

  return <ResultView session={session} />
}
