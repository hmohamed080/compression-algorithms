'use client'

import { useState, useEffect } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { algorithms } from '@/lib/algorithms/index'
import type { CompressionResult } from '@/lib/algorithms/index'
import { compressForDownload } from '@/lib/algorithms/app-codec'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

const BENCHMARK_INPUT = 'to be or not to be that is the question whether tis nobler in the mind to suffer'

export default function PerformanceComparisons() {
  const shouldReduceMotion = useReducedMotion()

  // Empty on the server; populated after mount so runtimeMs is never SSR-rendered.
  const [results, setResults] = useState<Record<string, CompressionResult>>({})

  useEffect(() => {
    let cancelled = false
    const ctrl = new AbortController()
    const input = new TextEncoder().encode(BENCHMARK_INPUT)

    // Delay benchmark start so it doesn't race with the demo compression call.
    // Runs after the page has had a chance to settle and user interaction can begin.
    const delay = setTimeout(() => {
      if (cancelled) return

      Promise.all(
        algorithms.map(async (algorithm) => {
          const result = await compressForDownload(algorithm.id, input, {
            originalFileName: 'benchmark.txt',
            originalMimeType: 'text/plain;charset=utf-8',
          }, ctrl.signal)
          return [algorithm.id, result] as const
        }),
      )
        .then((entries) => {
          if (!cancelled) setResults(Object.fromEntries(entries))
        })
        .catch((err) => {
          // AbortError is expected on navigation — not an actual failure
          if (!cancelled && !(err instanceof Error && err.name === 'AbortError')) {
            setResults({})
          }
        })
    }, 2_000)

    return () => {
      cancelled = true
      clearTimeout(delay)
      ctrl.abort()
    }
  }, [])

  const loaded = Object.keys(results).length > 0
  const maxRatio = loaded ? Math.max(...Object.values(results).map((r) => r.ratio)) : 0

  return (
    <section id="performance" className="py-14 sm:py-24" style={{ background: 'var(--color-stone)' }} aria-labelledby="performance-heading">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div variants={shouldReduceMotion ? undefined : staggerContainer(0.05)} initial="hidden" whileInView="visible" viewport={VIEWPORT} className="mb-8 sm:mb-12">
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp()} className="section-eyebrow mb-4">Benchmarks</motion.p>
          <motion.h2 variants={shouldReduceMotion ? undefined : fadeUp(0.04)} id="performance-heading" className="font-sans font-light text-ink leading-tight mb-3" style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}>
            The same input. Seven outcomes.
          </motion.h2>
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp(0.06)} className="text-graphite leading-relaxed mb-6" style={{ maxWidth: '60ch' }}>
            Each algorithm processes an identical string. The variance in compression ratio, space saved, and runtime reveals each method&apos;s strengths and fundamental tradeoffs.
          </motion.p>
          <motion.div variants={shouldReduceMotion ? undefined : fadeUp(0.08)} className="code-block text-xs inline-block">
            <span className="text-graphite">Input: </span>
            <span className="text-ink">&quot;{BENCHMARK_INPUT}&quot;</span>
            <span className="text-graphite ml-4">{new TextEncoder().encode(BENCHMARK_INPUT).length} bytes</span>
          </motion.div>
        </motion.div>

        <motion.div variants={shouldReduceMotion ? undefined : fadeUp(0.1)} initial="hidden" whileInView="visible" viewport={VIEWPORT}>
          <div className="rounded-lg border border-fog overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-label="Compression algorithm benchmark comparison">
                <thead>
                  <tr className="border-b border-fog" style={{ background: 'var(--color-surface)' }}>
                    {['Algorithm', 'Original', 'Compressed', 'Ratio', 'Saved', 'Runtime'].map((col) => (
                      <th key={col} scope="col" className="px-5 py-3 font-mono text-graphite font-medium" style={{ textAlign: col === 'Algorithm' ? 'left' : 'right', fontSize: '0.6rem', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {algorithms.map((algo, i) => {
                    const result = results[algo.id]

                    // Loading state: show algorithm names with placeholder dashes.
                    // This avoids layout shift and prevents any time-based value from SSR.
                    if (!loaded) {
                      return (
                        <tr key={algo.id} className="border-b border-fog last:border-0">
                          <td className="px-5 py-4 text-left">
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-graphite tabular-nums" style={{ fontSize: '0.65rem' }} aria-hidden="true">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span className="font-medium text-ink text-sm">{algo.displayName}</span>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">-</td>
                          <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">-</td>
                          <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">-</td>
                          <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">-</td>
                          <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">-</td>
                        </tr>
                      )
                    }

                    if (!result) return null
                    const isExpansion = result.savedPercent < 0
                    const isBest = result.ratio === maxRatio

                    return (
                      <tr key={algo.id} className="border-b border-fog last:border-0 group"
                        style={{ background: isBest ? 'var(--color-indigo-subtle)' : isExpansion ? '#FFF9F9' : 'transparent' }}>
                        <td className="px-5 py-4 text-left">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-graphite tabular-nums" style={{ fontSize: '0.65rem' }} aria-hidden="true">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <div>
                              <span className="font-medium text-ink text-sm">{algo.displayName}</span>
                              {isBest && (
                                <span className="ml-2 font-mono text-indigo" style={{ fontSize: '0.6rem', letterSpacing: '0.08em' }}>BEST</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">{result.originalBytes} B</td>
                        <td className="px-5 py-4 text-right font-mono text-sm tabular-nums" style={{ color: isExpansion ? '#C0392B' : 'var(--color-ink)' }}>
                          {result.compressedBytes} B
                        </td>
                        <td className="px-5 py-4 text-right font-mono font-medium tabular-nums" style={{ color: isExpansion ? '#C0392B' : isBest ? 'var(--color-indigo)' : 'var(--color-ink)' }}>
                          {result.ratio.toFixed(2)}x
                        </td>
                        <td className="px-5 py-4 text-right font-mono text-sm tabular-nums" style={{ color: isExpansion ? '#C0392B' : 'var(--color-graphite)' }}>
                          {result.savedPercent > 0 ? '+' : ''}{result.savedPercent.toFixed(1)}%
                        </td>
                        <td className="px-5 py-4 text-right font-mono text-sm text-graphite tabular-nums">
                          {result.runtimeMs.toFixed(2)} ms
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs font-mono text-graphite mt-4">
            Benchmarks come from the Python FastAPI engine and include the full binary CAE container: header, compact metadata, and payload bytes.
          </p>
        </motion.div>
      </div>
    </section>
  )
}
