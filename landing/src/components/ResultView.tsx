'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { algorithms, algorithmById } from '@/lib/algorithms/index'
import type {
  CompressionResult,
  AlgorithmPreview,
  RleAlgorithmPreview,
  PrefixAlgorithmPreview,
  ArithmeticAlgorithmPreview,
  LzwAlgorithmPreview,
  PatternAlgorithmPreview,
} from '@/lib/algorithms/types'
import { decompressCae } from '@/lib/algorithms/app-codec'
import { hydrateResults } from '@/lib/result-store'
import type { ResultSession } from '@/lib/result-store'

// Hard cap for synchronous text analysis. O(n²) functions (pattern scanning,
// frequency tables) are bounded to this size to prevent main-thread freezes on
// large uploaded files. Educational output remains accurate for this slice.
const TEXT_ANALYSIS_CAP = 8_000

type ResultTone = 'success' | 'warning' | 'neutral'
type Trend = 'up' | 'down' | 'flat'

const RESULT_TONES: Record<ResultTone, {
  bg: string
  border: string
  accent: string
  text: string
  soft: string
  glow: string
}> = {
  success: {
    bg: '#F4FBF8',
    border: '#BFE8D4',
    accent: '#15803D',
    text: '#166534',
    soft: '#E8F6EF',
    glow: 'none',
  },
  warning: {
    bg: '#FFF7F7',
    border: '#F5C2C7',
    accent: '#B42318',
    text: '#B42318',
    soft: '#FDECEC',
    glow: 'none',
  },
  neutral: {
    bg: 'var(--color-surface)',
    border: 'var(--color-fog)',
    accent: 'var(--color-indigo)',
    text: 'var(--color-graphite)',
    soft: 'var(--color-indigo-subtle)',
    glow: 'none',
  },
}

function metricTone(value: number, positiveWhenGreater = true): ResultTone {
  if (value === 0) return 'neutral'
  const positive = positiveWhenGreater ? value > 0 : value < 0
  return positive ? 'success' : 'warning'
}

function fileTone(result: CompressionResult): ResultTone {
  if (result.compressedBytes < result.originalBytes) return 'success'
  if (result.compressedBytes > result.originalBytes) return 'warning'
  return 'neutral'
}

function trendForTone(tone: ResultTone): Trend {
  if (tone === 'success') return 'up'
  if (tone === 'warning') return 'down'
  return 'flat'
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function ResultView({ session }: { session: ResultSession }) {
  const router = useRouter()
  const [results] = useState<Record<string, CompressionResult>>(() => hydrateResults(session))

  const { selectedAlgo, compareAll, fileName, fileMimeType } = session
  const activeResult = results[selectedAlgo]
  const allResults = Object.entries(results)
  const bestId = allResults.length > 1
    ? allResults.reduce((best, [id, r]) => r.ratio > (results[best]?.ratio ?? 0) ? id : best, allResults[0][0])
    : null
  const algoName = algorithmById[selectedAlgo]?.displayName ?? selectedAlgo

  const downloadCompressed = (result: CompressionResult) => {
    if (!result.containerFile) return
    const base = fileName?.replace(/\.[^.]+$/, '') || 'compressed'
    dlBytes(result.containerFile, `${base}.${result.algorithm ?? selectedAlgo}.cae`, 'application/vnd.compression-algorithms-explorer')
  }

  const downloadRestored = async (result: CompressionResult) => {
    if (!result.containerFile) return
    const restored = await decompressCae(result.containerFile)
    dlBytes(restored.bytes, restored.originalFileName || fileName || 'restored.txt', restored.originalMimeType || 'application/octet-stream')
  }

  return (
    <div className="min-h-screen py-8 px-4 sm:py-16 sm:px-6" style={{ background: 'var(--color-stone)' }}>
      <div className="max-w-4xl mx-auto">

        {/* Navigation row */}
        <nav className="flex flex-wrap items-center gap-3 mb-8 sm:mb-10" aria-label="Result navigation">
          <button onClick={() => router.push('/?scrollTo=demo')}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-graphite hover:text-ink transition-colors duration-150">
            <ArrowLeftIcon /> Back to Demo
          </button>
          <span className="text-fog" aria-hidden="true">·</span>
          <button onClick={() => router.push('/?restore=true')}
            className="font-mono text-xs text-graphite hover:text-ink transition-colors duration-150">
            Try another algorithm
          </button>
          {!compareAll && (
            <>
              <span className="text-fog" aria-hidden="true">·</span>
              <button onClick={() => router.push('/?restore=true&compareAll=true')}
                className="font-mono text-xs text-graphite hover:text-ink transition-colors duration-150">
                Compare all algorithms
              </button>
            </>
          )}
        </nav>

        {/* Compare-all view */}
        {compareAll && allResults.length > 0 && (
          <div className="flex flex-col gap-6">
            <div>
              <p className="section-eyebrow mb-1">Algorithm comparison</p>
              <p className="font-mono text-xs text-graphite">
                {activeResult?.originalBytes ?? allResults[0]?.[1]?.originalBytes ?? '—'} bytes input · {allResults.length} algorithms
              </p>
            </div>
            <ComparisonTable results={results} bestId={bestId} />
          </div>
        )}

        {/* Single-algo view */}
        {!compareAll && activeResult && (
          activeResult.error ? (
            <div className="rounded p-5 border max-w-lg" style={{ background: '#FFF5F5', borderColor: '#FFD0D0' }}>
              <p className="text-sm font-medium" style={{ color: '#C0392B' }}>
                {activeResult.error.includes('backend')
                  ? 'Backend unavailable — start the Python API server and try again.'
                  : activeResult.error}
              </p>
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
              <div className="flex flex-col gap-5">

                {/* 1. Verdict */}
                <VerdictBar result={activeResult} algoName={algoName} runtimeMs={activeResult.runtimeMs} />

                {/* 2. Primary metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricCard
                    label="Original"
                    numericValue={activeResult.originalBytes}
                    format={(n) => `${Math.round(n)} B`}
                    sub={`${activeResult.originalBytes * 8} bits`}
                    tone="neutral"
                    delay={0} />
                  <MetricCard
                    label="Final .cae"
                    numericValue={activeResult.compressedBytes}
                    format={(n) => `${Math.round(n)} B`}
                    sub={activeResult.compressedBytes < activeResult.originalBytes ? 'file reduced' : 'file expanded'}
                    tone={fileTone(activeResult)}
                    trend={trendForTone(fileTone(activeResult))}
                    featured
                    delay={70} />
                  <MetricCard
                    label="Ratio"
                    numericValue={activeResult.ratio}
                    format={(n) => `${n.toFixed(2)}×`}
                    sub={activeResult.ratio >= 1 ? 'compression' : 'expansion'}
                    tone={activeResult.ratio > 1 ? 'success' : activeResult.ratio < 1 ? 'warning' : 'neutral'}
                    trend={activeResult.ratio > 1 ? 'up' : activeResult.ratio < 1 ? 'down' : 'flat'}
                    featured
                    delay={140} />
                  <MetricCard
                    label="Saved"
                    numericValue={activeResult.savedPercent}
                    format={(n) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`}
                    sub={activeResult.savedPercent < 0 ? 'data expanded' : 'space saved'}
                    tone={metricTone(activeResult.savedPercent)}
                    trend={trendForTone(metricTone(activeResult.savedPercent))}
                    featured
                    delay={210} />
                </div>

                {/* Downloads */}
                {activeResult.containerFile && (
                  <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                    <button onClick={() => downloadCompressed(activeResult)}
                      className="inline-flex items-center justify-center gap-2 text-sm font-medium bg-ink text-stone px-4 py-2.5 rounded hover:bg-graphite transition-colors duration-150 w-full sm:w-auto">
                      Download .cae
                    </button>
                    {activeResult.canDecompress && (
                      <button onClick={() => downloadRestored(activeResult)}
                        className="inline-flex items-center justify-center gap-2 text-sm font-medium border border-fog text-ink px-4 py-2.5 rounded hover:bg-surface transition-colors duration-150 w-full sm:w-auto">
                        Download restored
                      </button>
                    )}
                  </div>
                )}

                {/* 3. Algorithm Output */}
                <AlgorithmOutputSection
                  algoId={selectedAlgo}
                  inputText={session.inputText}
                  result={activeResult} />

                {/* 4. File Breakdown */}
                <CollapsibleSection label="File breakdown">
                  <SizeBreakdownContent result={activeResult} />
                </CollapsibleSection>

                {/* 5. Algorithm Walkthrough */}
                <AlgorithmVisualization
                  key={selectedAlgo}
                  result={activeResult}
                  algoId={selectedAlgo}
                  inputText={session.inputText} />

                {/* 6. Restoration */}
                {(activeResult.restoredPreview || activeResult.canDecompress) && (
                  <CollapsibleSection label="Restoration">
                    <RestorationContent result={activeResult} fileMimeType={fileMimeType} />
                  </CollapsibleSection>
                )}

              </div>
            </motion.div>
          )
        )}
      </div>
    </div>
  )
}

// ── Verdict Bar ───────────────────────────────────────────────────────────────

function VerdictBar({ result, algoName, runtimeMs }: { result: CompressionResult; algoName: string; runtimeMs: number }) {
  const saved = result.savedPercent
  const isStored = result.status === 'stored-original'
  const shouldReduceMotion = useReducedMotion()

  const payloadBytes = result.payloadSize ?? result.compressedBytes
  const payloadSmaller = payloadBytes < result.originalBytes
  const fileSmaller = result.compressedBytes < result.originalBytes

  // Choose status label and tone based on the actual compression outcome.
  // "Payload compressed · Container expanded" avoids making metadata overhead
  // look like an algorithm failure — it's expected behaviour for small inputs.
  let status: string
  let toneName: 'success' | 'warning' | 'neutral'
  if (isStored) {
    status = 'Stored uncompressed'; toneName = 'neutral'
  } else if (fileSmaller) {
    status = 'File reduced'; toneName = 'success'
  } else if (payloadSmaller) {
    status = 'Payload compressed · Container expanded'; toneName = 'neutral'
  } else {
    status = 'Payload expanded · Not beneficial'; toneName = 'warning'
  }

  const tone = RESULT_TONES[toneName]
  const isCompressed = fileSmaller

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded px-3 sm:px-4 py-3 border"
      style={{
        background: tone.bg,
        borderColor: tone.border,
        boxShadow: 'none',
      }}>
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <span className="inline-flex flex-shrink-0 h-2 w-2 rounded-full" style={{ background: tone.accent }} aria-hidden="true" />
        <span className="font-mono text-xs font-medium" style={{ color: tone.text }}>
          {status}
        </span>
        {!isStored && (
          <span className="font-mono text-xs tabular-nums flex-shrink-0"
            style={{ color: tone.text, opacity: 0.78 }}>
            {isCompressed ? `−${saved.toFixed(1)}%` : `+${Math.abs(saved).toFixed(1)}%`}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 sm:gap-3 font-mono text-xs text-graphite ml-auto flex-shrink-0">
        <span>{algoName}</span>
        <span className="tabular-nums">{runtimeMs.toFixed(2)} ms</span>
      </div>
    </motion.div>
  )
}

// ── Animated number hook ─────────────────────────────────────────────────────

function useAnimatedNumber(target: number, duration = 650, delay = 0): number {
  const [current, setCurrent] = useState(0)
  const rafRef = useRef<number | null>(null)
  const shouldReduceMotion = useReducedMotion()

  useEffect(() => {
    if (shouldReduceMotion) {
      setCurrent(target)
      return
    }
    const timer = setTimeout(() => {
      const startTime = performance.now()
      const tick = (now: number) => {
        const elapsed = now - startTime
        const progress = Math.min(elapsed / duration, 1)
        const eased = 1 - Math.pow(1 - progress, 4) // ease-out-quart
        setCurrent(target * eased)
        if (progress < 1) rafRef.current = requestAnimationFrame(tick)
        else setCurrent(target)
      }
      rafRef.current = requestAnimationFrame(tick)
    }, delay)
    return () => {
      clearTimeout(timer)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [target, duration, delay, shouldReduceMotion])

  return current
}

// ── Metric Card ───────────────────────────────────────────────────────────────

function MetricCard({ label, numericValue, format, sub, tone = 'neutral', trend = 'flat', featured = false, delay = 0 }: {
  label: string
  numericValue: number
  format: (n: number) => string
  sub: string
  tone?: ResultTone
  trend?: Trend
  featured?: boolean
  delay?: number
}) {
  const animated = useAnimatedNumber(numericValue, 650, delay)
  const shouldReduceMotion = useReducedMotion()
  const visual = RESULT_TONES[tone]
  const initialY = shouldReduceMotion ? 0 : trend === 'down' ? -8 : trend === 'up' ? 12 : 8

  return (
    <motion.div
      initial={{ opacity: 0, y: initialY }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: delay / 1000, ease: [0.16, 1, 0.3, 1] }}
      whileHover={shouldReduceMotion ? undefined : { y: -1, transition: { duration: 0.16 } }}
      className="rounded p-4 border relative overflow-hidden"
      style={{
        background: tone === 'neutral' ? 'var(--color-surface)' : visual.bg,
        borderColor: visual.border,
        boxShadow: 'none',
        cursor: 'default',
        transition: 'background-color 180ms ease, border-color 180ms ease',
      }}>
      <p className="section-eyebrow mb-1.5">{label}</p>
      <p className={`font-mono ${featured ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'} font-medium metric-value tabular-nums`}
        style={{ color: tone === 'neutral' ? 'var(--color-ink)' : visual.text }}>
        {format(animated)}
      </p>
      <p className="font-mono text-xs mt-1" style={{ color: tone === 'neutral' ? 'var(--color-graphite)' : visual.text, opacity: tone === 'neutral' ? 1 : 0.76 }}>{sub}</p>
    </motion.div>
  )
}

// ── Collapsible Section ───────────────────────────────────────────────────────

function CollapsibleSection({ label, children, defaultOpen = false }: { label: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <motion.div
      transition={{ duration: 0.18 }}
      className="rounded border border-fog overflow-hidden"
      style={{ background: 'var(--color-stone)', boxShadow: 'none' }}>
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 transition-colors duration-150"
        style={{ background: 'var(--color-surface)' }} aria-expanded={open}>
        <span className="section-eyebrow">{label}</span>
        <span className="font-mono text-xs text-graphite">{open ? '▲' : '▼'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="c" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: 'easeInOut' }} style={{ overflow: 'hidden' }}>
            <div className="border-t border-fog">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ── Algorithm Output Section ──────────────────────────────────────────────────

function AlgorithmOutputSection({ algoId, inputText, result }: { algoId: string; inputText: string; result: CompressionResult }) {
  const preview = result.algorithmPreview
  const payloadBytes = result.payloadSize ?? result.compressedBytes
  const payloadToneName: ResultTone = payloadBytes < result.originalBytes ? 'success' : payloadBytes > result.originalBytes ? 'warning' : 'neutral'
  const payloadTone = RESULT_TONES[payloadToneName]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="rounded border overflow-hidden"
      style={{ borderColor: payloadTone.border, boxShadow: 'none' }}>
      {/* Header — clearly titled */}
      <div className="px-4 py-3.5 border-b border-fog" style={{ background: 'var(--color-surface)' }}>
        <p className="font-sans font-medium text-ink text-sm">Algorithm Output</p>
        <p className="font-mono text-xs text-graphite mt-0.5">Human-readable compressed form before .cae packaging</p>
      </div>

      {/* Body */}
      <div className="p-4" style={{ background: 'var(--color-stone)' }}>
        <AlgoOutputBody algoId={algoId} inputText={inputText} result={result} preview={preview} payloadBytes={payloadBytes} />
      </div>

      {/* Footer: size distinction */}
      <div className="px-3 sm:px-4 py-2.5 border-t border-fog font-mono text-xs text-graphite flex flex-wrap items-center gap-x-3 gap-y-1" style={{ background: 'var(--color-surface)' }}>
        <span>Payload: <span className="text-ink tabular-nums">{payloadBytes} B</span></span>
        <span className="text-fog hidden sm:inline" aria-hidden="true">·</span>
        <span>Final .cae: <span className="text-ink tabular-nums">{result.compressedBytes} B</span></span>
        <span className="text-fog hidden sm:inline" aria-hidden="true">·</span>
        <span>Δ = headers + metadata</span>
      </div>
    </motion.div>
  )
}

// Compute synthetic pattern-substitution data from raw text (fallback when no backend preview)
function computeSyntheticPatternSub(text: string): Array<{ pattern: string; count: number; savings: number }> {
  const maxLen = Math.min(8, Math.floor(text.length / 3))
  const counts: Record<string, number> = {}
  for (let len = 2; len <= maxLen; len++) {
    for (let i = 0; i <= text.length - len; i++) {
      const sub = text.slice(i, i + len)
      if (sub.trim().length > 0) counts[sub] = (counts[sub] ?? 0) + 1
    }
  }
  return Object.entries(counts)
    .filter(([, c]) => c > 1)
    .map(([pattern, count]) => ({
      pattern,
      count,
      savings: count * (pattern.length - 1) - (pattern.length + 3),
    }))
    .sort((a, b) => b.savings - a.savings)
    .slice(0, 5)
}

// Compute the LZW code stream from raw text (synthetic fallback when backend preview absent)
function computeLzwCodeStream(text: string, limit = 40): { codes: number[]; labels: string[]; total: number } {
  const dict: Record<string, number> = {}
  for (let i = 0; i < 256; i++) dict[String.fromCharCode(i)] = i
  let nextCode = 256
  let w = ''
  const codes: number[] = []
  const labels: string[] = []

  for (const char of text) {
    const wc = w + char
    if (wc in dict) {
      w = wc
    } else {
      if (w.length > 0) {
        const c = dict[w]
        if (c !== undefined) { codes.push(c); labels.push(w.length === 1 ? w : `[${c}]`) }
      }
      dict[wc] = nextCode++
      w = char
      if (codes.length >= limit) break
    }
  }
  if (w.length > 0 && codes.length < limit) {
    const c = dict[w]
    if (c !== undefined) { codes.push(c); labels.push(w.length === 1 ? w : `[${c}]`) }
  }
  return { codes, labels, total: codes.length }
}

// Per-algorithm suitability notes
const SUITABILITY: Record<string, string> = {
  rle: 'Best for data with long runs of identical bytes. Natural language with varied characters typically expands.',
  'simple-rep': 'Educational baseline for repetition encoding. Most effective on highly repetitive sequences.',
  huffman: 'Best when character frequencies are uneven. Near-optimal for symbol-by-symbol compression.',
  'shannon-fano': 'Similar to Huffman. Recursively splits on equal cumulative probability — near-optimal but not always the best partitioning.',
  arithmetic: 'Closest to the Shannon entropy limit. Effective on any input with predictable probability distributions.',
  lzw: 'Best for text with repeated phrases and substrings. Builds its dictionary dynamically with no metadata overhead.',
  'pattern-sub': 'Best for structured text with frequently repeated multi-byte patterns. Header overhead limits gains on short inputs.',
}

const MAX_OUTPUT_CHARS = 160
const RUN_TABLE_LIMIT = 20

function AlgoOutputBody({ algoId, inputText, result, preview, payloadBytes }: {
  algoId: string; inputText: string; result: CompressionResult; preview?: AlgorithmPreview; payloadBytes: number
}) {
  const [showFullOutput, setShowFullOutput] = useState(false)
  const RUN_COLORS = ['#4F6EF7', '#E67E22', '#27AE60', '#E74C3C', '#8E44AD', '#16A085', '#D35400', '#2980B9']

  // ── Expensive derived data — memoized and capped to prevent main-thread freezes ──
  // All hooks must be called unconditionally before any early-return branches.
  const cappedText = useMemo(() => inputText.slice(0, TEXT_ANALYSIS_CAP), [inputText])

  // O(n) — used by rle/simple-rep to produce run objects
  const syntheticRunsMemo = useMemo(
    () => computeRuns(cappedText),
    [cappedText],
  )

  // O(n log k) — used by huffman, shannon-fano, arithmetic
  const freqsMemo = useMemo(
    () => computeFrequencies(cappedText),
    [cappedText],
  )

  // O(n²) — used by pattern-sub when backend preview is absent. This is the most
  // expensive function; the TEXT_ANALYSIS_CAP prevents the nested loop from blocking
  // the main thread for multi-second intervals on large uploaded files.
  const syntheticPatternTopMemo = useMemo(
    () => (algoId === 'pattern-sub' && preview?.type !== 'pattern-sub')
      ? computeSyntheticPatternSub(cappedText)
      : [],
    [algoId, preview, cappedText],
  )

  // O(n) with a 40-code hard limit — used by lzw when backend preview is absent
  const syntheticLzwMemo = useMemo(
    () => (algoId === 'lzw') ? computeLzwCodeStream(cappedText) : { codes: [], labels: [], total: 0 },
    [algoId, cappedText],
  )

  const suitabilityNote = SUITABILITY[algoId]

  if (algoId === 'rle' || algoId === 'simple-rep') {
    // Prefer backend preview runs (authoritative); fall back to memoized computation.
    const backendRuns = (preview?.type === 'rle' || preview?.type === 'simple-rep') ? preview.runs : null
    const syntheticRuns = syntheticRunsMemo
    const runs = backendRuns ?? syntheticRuns

    // Validate backend run counts sum to match input length (catches backend inconsistencies)
    const backendTotal = backendRuns ? backendRuns.reduce((s, r) => s + r.count, 0) : null
    const inputLen = inputText.length
    const hasInconsistency = backendTotal !== null && backendTotal !== inputLen

    const totalRuns = runs.length
    const singleCharRuns = runs.filter((r) => r.count === 1).length
    const singleRatio = totalRuns > 0 ? singleCharRuns / totalRuns : 0
    const isUnsuitable = singleRatio > 0.65

    const fullOutputStr = runs.map((r) => `${symLabel(r.symbol)}${r.count}`).join('')
    const truncatedOutput = fullOutputStr.slice(0, MAX_OUTPUT_CHARS)
    const isOutputTruncated = fullOutputStr.length > MAX_OUTPUT_CHARS
    const displayOutput = showFullOutput ? fullOutputStr : truncatedOutput

    const shown = runs.slice(0, RUN_TABLE_LIMIT)

    const payloadExpanded = payloadBytes > result.originalBytes
    const fileSmaller = result.compressedBytes < result.originalBytes
    const payloadSmaller = payloadBytes < result.originalBytes

    return (
      <div className="flex flex-col gap-4">
        {hasInconsistency && (
          <div className="rounded border border-fog p-3 font-mono text-xs" style={{ background: 'var(--color-surface)' }}>
            <p className="text-graphite">
              Run table total ({backendTotal} chars) does not match input length ({inputLen} chars).
              Displaying locally computed runs for accuracy.
            </p>
          </div>
        )}

        {isUnsuitable ? (
          /* Unsuitable input: show note instead of dumping noisy output */
          <div className="rounded border border-fog p-3 font-mono text-xs" style={{ background: 'var(--color-surface)' }}>
            <p className="text-graphite leading-relaxed">
              No compact RLE output — this input has mostly single-character runs ({Math.round(singleRatio * 100)}% of {totalRuns} runs are length 1).
              Run-length encoding is most effective on data with long repeated sequences.
            </p>
          </div>
        ) : (
          /* Suitable input: show encoded string */
          <div>
            <div className="code-block text-base font-semibold tracking-wide break-all leading-relaxed">
              {displayOutput}{!showFullOutput && isOutputTruncated ? '…' : ''}
            </div>
            {isOutputTruncated && (
              <button onClick={() => setShowFullOutput(!showFullOutput)}
                className="mt-2 font-mono text-xs text-graphite hover:text-ink transition-colors duration-150">
                {showFullOutput ? 'Show less ▲' : `Show full output (${fullOutputStr.length} chars) ▼`}
              </button>
            )}
          </div>
        )}

        {/* Payload metrics language */}
        {payloadExpanded && (
          <p className="font-mono text-xs" style={{ color: '#7A5F14' }}>
            RLE expanded the payload — too many short runs for effective compression.
          </p>
        )}
        {payloadSmaller && !fileSmaller && (
          <p className="font-mono text-xs text-graphite">
            Payload compressed, but the .cae container expanded due to metadata overhead.
          </p>
        )}

        {/* Run table */}
        <div>
          <p className="section-eyebrow mb-2">
            {isUnsuitable ? `First ${Math.min(RUN_TABLE_LIMIT, totalRuns)} of ${totalRuns} runs` : 'Run table'}
          </p>
          <div className="rounded border border-fog overflow-hidden overflow-x-auto">
            <table className="w-full text-xs font-mono min-w-[320px]">
              <thead>
                <tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>
                  {['Run', 'Symbol', 'Count', 'Encoded as'].map((col) => (
                    <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite"
                      style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((run, i) => (
                  <tr key={i} className="border-b border-fog last:border-0"
                    style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}>
                    <td className="px-3 py-1.5 tabular-nums text-graphite">{i + 1}</td>
                    <td className="px-3 py-1.5">
                      <span className="px-1.5 py-0.5 rounded text-xs font-medium"
                        style={{ background: `${RUN_COLORS[i % RUN_COLORS.length]}18`, color: RUN_COLORS[i % RUN_COLORS.length] }}>
                        {symLabel(run.symbol)}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 tabular-nums text-ink">{run.count}</td>
                    <td className="px-3 py-1.5" style={{ color: 'var(--color-indigo)' }}>
                      {symLabel(run.symbol)}{run.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalRuns > RUN_TABLE_LIMIT && (
            <p className="font-mono text-xs text-graphite mt-1">…+{totalRuns - RUN_TABLE_LIMIT} more runs hidden</p>
          )}
        </div>

        {suitabilityNote && (
          <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
        )}
      </div>
    )
  }

  if (algoId === 'huffman' || algoId === 'shannon-fano') {
    const codeTable = preview?.type === 'prefix' ? preview.codeTable : null
    const bitstream = preview?.type === 'prefix' ? preview.bitstreamPreview : result.algorithmOutput ?? null
    const totalBits = preview?.type === 'prefix' ? preview.totalBits : null
    const avgBits = preview?.type === 'prefix' ? preview.averageBitsPerSymbol : null
    const symbolCount = preview?.type === 'prefix' ? preview.symbolCount : null
    const freqs = freqsMemo
    const freqCount = freqs.length
    const estLen = (p: number) => Math.max(1, Math.ceil(-Math.log2(Math.max(p, 0.001))))

    // Use backend code table if available; fall back to estimated codes from input
    const codeEntries = codeTable
      ? codeTable.slice(0, 14).map((e) => ({ symbol: e.symbol, code: e.code }))
      : freqs.slice(0, 14).map((e) => ({
          symbol: e.symbol,
          code: '0'.repeat(Math.max(0, estLen(e.prob) - 1)) + '1',
        }))
    const overflowCount = codeTable
      ? Math.max(0, codeTable.length - 14)
      : Math.max(0, freqCount - 14)

    return (
      <div className="flex flex-col gap-4">
        {/* Symbol → code mapping — the primary human-readable output */}
        <div>
          <p className="section-eyebrow mb-2">
            {algoId === 'huffman' ? 'Huffman code mapping' : 'Shannon-Fano code mapping'}
            {!codeTable && <span className="ml-2 font-mono font-normal" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(estimated)</span>}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {codeEntries.map((entry, i) => (
              <div key={i} className="flex items-center gap-1 font-mono text-xs rounded px-2 py-1"
                style={{ background: 'var(--color-stone)', border: '1px solid var(--color-fog)' }}>
                <span className="font-medium text-ink">{symLabel(entry.symbol)}</span>
                <span className="text-graphite">→</span>
                <span style={{ color: 'var(--color-indigo)' }}>{entry.code}</span>
              </div>
            ))}
            {overflowCount > 0 && (
              <span className="font-mono text-xs text-graphite self-center">…+{overflowCount} more</span>
            )}
          </div>
        </div>

        {/* Encoded bitstream */}
        {bitstream ? (
          <div className="code-block text-xs break-all leading-relaxed max-h-28 overflow-auto">{bitstream}</div>
        ) : (
          <p className="font-mono text-xs text-graphite">Bitstream preview available after compression.</p>
        )}

        {/* Stats grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
          {[
            ['Total bits', String(totalBits ?? payloadBytes * 8), false],
            ['Distinct symbols', String(symbolCount ?? freqCount), false],
            ['Avg bits/symbol', avgBits ?? (inputText.length > 0 ? ((payloadBytes * 8) / inputText.length).toFixed(2) : '—'), true],
          ].map(([label, value, accent]) => (
            <div key={label as string} className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
              <p className="text-graphite mb-1">{label}</p>
              <p className="tabular-nums font-medium" style={{ color: accent ? 'var(--color-indigo)' : 'var(--color-ink)' }}>{value}</p>
            </div>
          ))}
        </div>

        {suitabilityNote && (
          <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
        )}
      </div>
    )
  }

  if (algoId === 'arithmetic') {
    const bitstream = preview?.type === 'arithmetic' ? preview.bitstreamPreview : result.algorithmOutput ?? null
    const finalInterval = preview?.type === 'arithmetic' ? preview.finalInterval : null
    const bitsPerSym = preview?.type === 'arithmetic' ? preview.bitsPerSymbol : null
    const totalBits = preview?.type === 'arithmetic' ? preview.totalBits : null

    // Synthetic interval estimate from input text (used when no backend preview)
    const syntheticInterval = !finalInterval ? (() => {
      const freqs = freqsMemo
      if (freqs.length < 2) return null
      let low = 0
      const ranges = freqs.map((e) => { const high = low + e.prob; const r = { low, high }; low = high; return r })
      return { low: ranges[0].low, high: ranges[ranges.length - 1].high }
    })() : null

    return (
      <div className="flex flex-col gap-4">
        {/* Encoded interval */}
        {(finalInterval || syntheticInterval) && (
          <div>
            <p className="section-eyebrow mb-2">
              Encoded interval
              {!finalInterval && syntheticInterval && (
                <span className="ml-2 font-mono font-normal normal-case" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(estimated)</span>
              )}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
              {[
                ['Low', ((finalInterval ?? syntheticInterval)!.low).toFixed(6)],
                ['High', ((finalInterval ?? syntheticInterval)!.high).toFixed(6)],
                finalInterval ? ['Bits/symbol', String(bitsPerSym)] : ['Symbols', String(inputText.length)],
              ].map(([label, value]) => (
                <div key={label} className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
                  <p className="text-graphite mb-1">{label}</p>
                  <p className="tabular-nums font-medium" style={{ color: 'var(--color-indigo)' }}>{value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Packed bitstream */}
        {bitstream && (
          <div>
            <p className="section-eyebrow mb-2">Packed bitstream preview</p>
            <div className="code-block text-xs break-all leading-relaxed max-h-24 overflow-auto">{bitstream}</div>
          </div>
        )}

        {/* Stats */}
        {totalBits && (
          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
              <p className="text-graphite mb-1">Total bits</p>
              <p className="text-ink tabular-nums font-medium">{totalBits}</p>
            </div>
            <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
              <p className="text-graphite mb-1">Payload size</p>
              <p className="text-ink tabular-nums font-medium">{payloadBytes} B</p>
            </div>
          </div>
        )}

        {!finalInterval && !bitstream && !syntheticInterval && (
          <p className="font-mono text-xs text-graphite">
            Range-coded output available after compression. Arithmetic coding encodes the entire message as a single fractional number in [0, 1).
          </p>
        )}

        {suitabilityNote && (
          <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
        )}
      </div>
    )
  }

  if (algoId === 'lzw') {
    const codes = preview?.type === 'lzw' ? preview.codes : null
    const labels = preview?.type === 'lzw' ? preview.codeLabels : null
    const dictStart = preview?.type === 'lzw' ? preview.dictionaryStartCode : 256
    const totalCodes = preview?.type === 'lzw' ? preview.totalCodes : null
    const finalDictSize = preview?.type === 'lzw' ? preview.finalDictSize : null
    const outputStr = result.algorithmOutput

    return (
      <div className="flex flex-col gap-4">
        {codes ? (
          <div className="flex flex-wrap gap-1.5">
            {codes.map((code, i) => {
              const isDict = code >= dictStart
              const label = labels?.[i] ?? (code < 256 ? String.fromCharCode(code) : `[${code}]`)
              return (
                <div key={i} className="flex flex-col items-center gap-0.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded border"
                    style={{ background: isDict ? 'var(--color-indigo-subtle)' : 'var(--color-stone)', borderColor: isDict ? '#BBC0F0' : 'var(--color-fog)', color: isDict ? 'var(--color-indigo)' : 'var(--color-ink)' }}>
                    {code}
                  </span>
                  <span className="font-mono text-graphite" style={{ fontSize: '0.6rem' }}>{symLabel(label)}</span>
                </div>
              )
            })}
            {(totalCodes ?? 0) > 32 && (
              <span className="font-mono text-xs text-graphite self-end pb-3">…+{(totalCodes ?? 0) - 32} more</span>
            )}
          </div>
        ) : outputStr ? (
          <div>
            <p className="section-eyebrow mb-2">Code stream</p>
            <div className="code-block text-xs break-all max-h-24 overflow-auto">{outputStr.slice(0, MAX_OUTPUT_CHARS * 3)}{(outputStr.length > MAX_OUTPUT_CHARS * 3) ? '…' : ''}</div>
          </div>
        ) : (() => {
          const synthetic = syntheticLzwMemo
          if (synthetic.codes.length === 0) {
            return <p className="font-mono text-xs text-graphite">Input too short to build a code stream.</p>
          }
          return (
            <div>
              <p className="section-eyebrow mb-2">Code stream <span className="font-mono font-normal normal-case" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(estimated from input)</span></p>
              <div className="flex flex-wrap gap-1.5">
                {synthetic.codes.map((code, i) => {
                  const isDict = code >= 256
                  const label = synthetic.labels[i] ?? (code < 256 ? String.fromCharCode(code) : `[${code}]`)
                  return (
                    <div key={i} className="flex flex-col items-center gap-0.5">
                      <span className="font-mono text-xs px-2 py-0.5 rounded border"
                        style={{ background: isDict ? 'var(--color-indigo-subtle)' : 'var(--color-stone)', borderColor: isDict ? '#BBC0F0' : 'var(--color-fog)', color: isDict ? 'var(--color-indigo)' : 'var(--color-ink)' }}>
                        {code}
                      </span>
                      <span className="font-mono text-graphite" style={{ fontSize: '0.6rem' }}>{symLabel(label)}</span>
                    </div>
                  )
                })}
                {inputText.length > 60 && (
                  <span className="font-mono text-xs text-graphite self-end pb-3">…</span>
                )}
              </div>
            </div>
          )
        })()}
        <p className="font-mono text-xs text-graphite">
          {codes && <><span className="inline-block w-3 h-3 rounded-sm mr-1 align-middle" style={{ background: 'var(--color-indigo-subtle)', border: '1px solid #BBC0F0' }} />highlighted = multi-byte dictionary entry (code ≥ {dictStart})</>}
          {finalDictSize && <> · Dictionary grew to {finalDictSize} entries</>}
        </p>
        {suitabilityNote && (
          <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
        )}
      </div>
    )
  }

  if (algoId === 'pattern-sub') {
    const hasPreview = preview?.type === 'pattern-sub'
    const backendPatterns = hasPreview ? preview.patterns : []
    const beneficial = hasPreview ? preview.beneficial : null
    const transformed = hasPreview
      ? (preview.transformedOutput ?? preview.encodedPreview)
      : result.algorithmOutput ?? null

    // When not beneficial but patterns were found, compute what the output WOULD look like
    const possibleSubstitution = beneficial === false && backendPatterns.length > 0
      ? inputText.split(backendPatterns[0].pattern).join(backendPatterns[0].token)
      : null

    // When no backend preview at all, use the memoized (capped) synthetic computation
    const syntheticTop = syntheticPatternTopMemo

    // Decide which set of patterns to display
    const displayPatterns = backendPatterns.length > 0 ? backendPatterns : null
    const displaySynthetic = !hasPreview && syntheticTop.length > 0

    const displayTransformed = transformed ? transformed.slice(0, MAX_OUTPUT_CHARS) : null
    const isTruncated = transformed ? transformed.length > MAX_OUTPUT_CHARS : false

    // ── Case B: beneficial — show dictionary + actual substituted output ──
    if (beneficial === true && (displayTransformed || displayPatterns)) {
      return (
        <div className="flex flex-col gap-4">
          {displayPatterns && (
            <div>
              <p className="section-eyebrow mb-2">Substitution dictionary</p>
              <div className="rounded border border-fog overflow-hidden">
                {displayPatterns.map((p, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 font-mono text-xs border-b border-fog last:border-0"
                    style={{ background: i % 2 === 0 ? 'var(--color-stone)' : 'transparent' }}>
                    <span className="font-medium" style={{ color: 'var(--color-indigo)' }}>{p.token}</span>
                    <span className="text-graphite">=</span>
                    <span className="text-ink">{JSON.stringify(p.pattern)}</span>
                    <span className="text-graphite ml-auto">{p.bytes} B</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {displayTransformed && (
            <div>
              <p className="section-eyebrow mb-2">Algorithm output</p>
              <div className="code-block text-xs overflow-auto max-h-28 break-all whitespace-pre-wrap leading-relaxed">
                {displayTransformed}{!showFullOutput && isTruncated ? '…' : ''}
                {showFullOutput && transformed && transformed.slice(MAX_OUTPUT_CHARS)}
              </div>
              {isTruncated && (
                <button onClick={() => setShowFullOutput(!showFullOutput)}
                  className="mt-2 font-mono text-xs text-graphite hover:text-ink transition-colors duration-150">
                  {showFullOutput ? 'Show less ▲' : 'Show full output ▼'}
                </button>
              )}
            </div>
          )}
          <p className="font-mono text-xs rounded px-3 py-2"
            style={{ background: '#F2FBF6', border: '1px solid #BBE4CC', color: '#166534' }}>
            Substitution stored in payload — dictionary entries packed in CAE metadata for exact restoration.
          </p>
          {suitabilityNote && (
            <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
          )}
        </div>
      )
    }

    // ── Case A: patterns found but not beneficial ──
    if (beneficial === false) {
      return (
        <div className="flex flex-col gap-4">
          {backendPatterns.length > 0 ? (
            <>
              {/* Show what WAS detected */}
              <div>
                <p className="section-eyebrow mb-2">Detected patterns (not applied)</p>
                <div className="rounded border border-fog overflow-hidden">
                  {backendPatterns.map((p, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2 font-mono text-xs border-b border-fog last:border-0"
                      style={{ background: i % 2 === 0 ? 'var(--color-stone)' : 'transparent' }}>
                      <span className="font-medium" style={{ color: 'var(--color-indigo)' }}>{p.token}</span>
                      <span className="text-graphite">=</span>
                      <span className="text-ink">{JSON.stringify(p.pattern)}</span>
                      <span className="text-graphite ml-auto">{p.bytes} B × appears {Math.round(inputText.length / p.bytes)} ×</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Show what the output WOULD have looked like */}
              {possibleSubstitution && (
                <div>
                  <p className="section-eyebrow mb-2">Possible substituted output <span className="font-mono font-normal normal-case" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(not stored)</span></p>
                  <div className="code-block text-xs overflow-auto max-h-24 break-all whitespace-pre-wrap leading-relaxed">
                    {possibleSubstitution.slice(0, MAX_OUTPUT_CHARS)}{possibleSubstitution.length > MAX_OUTPUT_CHARS ? '…' : ''}
                  </div>
                </div>
              )}

              {/* Verdict */}
              <div className="rounded border border-fog px-3 py-2.5 font-mono text-xs leading-relaxed"
                style={{ background: 'var(--color-surface)', color: 'var(--color-graphite)' }}>
                <p className="font-medium text-ink mb-0.5">Not stored in the CAE payload</p>
                <p>
                  The substitution dictionary itself requires overhead bytes. For this input, storing the dictionary would cost more than the bytes saved by replacing occurrences — so the original bytes are stored as-is for exact restoration.
                </p>
              </div>
            </>
          ) : (
            <div className="rounded border border-fog px-3 py-2.5 font-mono text-xs leading-relaxed"
              style={{ background: 'var(--color-surface)', color: 'var(--color-graphite)' }}>
              <p className="font-medium text-ink mb-0.5">No repeated multi-character patterns were found</p>
              <p>Input stored as-is — Pattern Substitution requires at least one substring that repeats enough times to offset the dictionary overhead.</p>
            </div>
          )}

          {suitabilityNote && (
            <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
          )}
        </div>
      )
    }

    // ── No backend preview — show synthetic computation ──
    return (
      <div className="flex flex-col gap-4">
        {displaySynthetic ? (
          <>
            <div>
              <p className="section-eyebrow mb-2">Detected patterns <span className="font-mono font-normal normal-case" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(estimated)</span></p>
              <div className="rounded border border-fog overflow-hidden">
                {syntheticTop.map((p, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 font-mono text-xs border-b border-fog last:border-0"
                    style={{ background: i % 2 === 0 ? 'var(--color-stone)' : 'transparent' }}>
                    <span className="font-medium" style={{ color: 'var(--color-indigo)' }}>#0</span>
                    <span className="text-graphite">=</span>
                    <span className="text-ink">{JSON.stringify(p.pattern)}</span>
                    <span className="text-graphite ml-auto">{p.count}×</span>
                    <span className="ml-2 tabular-nums" style={{ color: p.savings > 0 ? 'var(--color-indigo)' : 'var(--color-graphite)' }}>
                      {p.savings > 0 ? `~${p.savings} B saved` : 'not beneficial'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {syntheticTop[0] && syntheticTop[0].savings > 0 && (
              <div>
                <p className="section-eyebrow mb-2">Possible substituted output <span className="font-mono font-normal normal-case" style={{ fontSize: '0.6rem', letterSpacing: 0 }}>(estimated)</span></p>
                <div className="code-block text-xs overflow-auto max-h-24 break-all whitespace-pre-wrap leading-relaxed">
                  {inputText.split(syntheticTop[0].pattern).join('#0').slice(0, MAX_OUTPUT_CHARS)}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded border border-fog px-3 py-2.5 font-mono text-xs leading-relaxed"
            style={{ background: 'var(--color-surface)', color: 'var(--color-graphite)' }}>
            {inputText.length < 6
              ? 'Input too short for pattern detection.'
              : 'No repeated multi-character patterns were found. Input stored as-is.'}
          </div>
        )}

        {suitabilityNote && (
          <p className="font-mono text-xs text-graphite border-t border-fog pt-3">{suitabilityNote}</p>
        )}
      </div>
    )
  }

  return (
    <p className="font-mono text-xs text-graphite">Algorithm output available in the walkthrough below.</p>
  )
}

// ── Size Breakdown ────────────────────────────────────────────────────────────

function SizeBreakdownContent({ result }: { result: CompressionResult }) {
  const payload = result.payloadSize ?? result.compressedBytes
  const metadata = result.metadataSize ?? 0
  const overhead = result.containerOverhead ?? 0
  const payloadSmaller = payload < result.originalBytes
  const payloadLarger = payload > result.originalBytes
  const fileSmaller = result.compressedBytes < result.originalBytes
  const payloadTone = payloadSmaller ? RESULT_TONES.success : payloadLarger ? RESULT_TONES.warning : RESULT_TONES.neutral
  const finalTone = RESULT_TONES[fileTone(result)]

  return (
    <div className="p-4 font-mono text-xs">
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-graphite">Original</span>
          <span className="text-ink tabular-nums">{result.originalBytes} B</span>
        </div>
        <div className="flex justify-between">
          <span className="text-graphite">Algorithm payload</span>
          <span className="tabular-nums" style={{ color: payloadTone.text }}>
            {payload} B{payloadSmaller ? ' ↓' : payloadLarger ? ' ↑' : ''}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-graphite">Metadata</span>
          <span className="text-ink tabular-nums">{metadata} B</span>
        </div>
        <div className="flex justify-between">
          <span className="text-graphite">Container overhead</span>
          <span className="text-ink tabular-nums">{overhead} B</span>
        </div>
        <div className="flex justify-between pt-2 border-t border-fog">
          <span className="font-medium" style={{ color: finalTone.text }}>Final .cae</span>
          <span className="font-medium tabular-nums" style={{ color: finalTone.text }}>
            {result.compressedBytes} B{fileSmaller ? ' ↓' : ' ↑'}
          </span>
        </div>
      </div>
      {payloadSmaller && !fileSmaller && (
        <p className="leading-relaxed mt-3 pt-3 border-t border-fog rounded px-3 py-2"
          style={{ color: RESULT_TONES.neutral.text, background: RESULT_TONES.neutral.soft, borderColor: RESULT_TONES.neutral.border }}>
          The algorithm compressed the payload, but container metadata and headers exceeded the savings. This is expected for small inputs — try larger files for net reduction.
        </p>
      )}
      <p className="mt-2 pt-2 border-t border-fog"
        style={{ color: fileSmaller ? RESULT_TONES.success.text : payloadSmaller ? RESULT_TONES.neutral.text : RESULT_TONES.warning.text }}>
        {fileSmaller ? 'File reduced' : payloadSmaller ? 'Payload compressed · Container expanded' : 'Payload expanded · Not beneficial'}
      </p>
    </div>
  )
}

// ── Restoration ───────────────────────────────────────────────────────────────

function RestorationContent({ result, fileMimeType }: { result: CompressionResult; fileMimeType: string | null }) {
  const [showPreview, setShowPreview] = useState(false)
  const isBinary = fileMimeType != null && !fileMimeType.startsWith('text')
  const isVerified = result.notes?.includes('Decompression verified.')

  return (
    <div className="px-4 pb-4 pt-3 font-mono text-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="section-eyebrow">Verification status</span>
        <span style={{ color: result.canDecompress ? 'var(--color-indigo)' : 'var(--color-graphite)' }}>
          {result.canDecompress ? (isVerified ? 'Exact match ✓' : 'Restorable ✓') : 'Not verifiable'}
        </span>
      </div>
      {result.restoredPreview && !isBinary && (
        <button onClick={() => setShowPreview(!showPreview)} className="text-graphite hover:text-ink transition-colors duration-150">
          {showPreview ? 'Hide preview ▲' : 'Show preview ▼'}
        </button>
      )}
      <AnimatePresence initial={false}>
        {showPreview && result.restoredPreview && !isBinary && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: 'easeInOut' }} style={{ overflow: 'hidden' }}>
            <div className="code-block text-xs overflow-auto max-h-24 break-all whitespace-pre-wrap mt-2">
              {result.restoredPreview.slice(0, 200)}{result.restoredPreview.length > 200 ? '…' : ''}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {isBinary && result.canDecompress && (
        <p className="text-graphite mt-1">Binary file — use the download button to retrieve it.</p>
      )}
    </div>
  )
}

// ── Algorithm Visualization ───────────────────────────────────────────────────

function AlgorithmVisualization({ result, algoId, inputText }: { result: CompressionResult; algoId: string; inputText: string }) {
  const [open, setOpen] = useState(false)
  const preview = result.algorithmPreview
  const name = algorithmById[algoId]?.displayName ?? algoId

  return (
    <div className="rounded border border-fog overflow-hidden">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-3 sm:px-4 py-3 transition-colors duration-150"
        style={{ background: 'var(--color-surface)' }} aria-expanded={open}>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 pr-2">
          <span className="section-eyebrow flex-shrink-0">Algorithm walkthrough</span>
          <span className="font-mono text-xs text-graphite truncate">{name}</span>
        </div>
        <span className="font-mono text-xs text-graphite flex-shrink-0">{open ? '▲' : '▼'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="v" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: 'easeInOut' }} style={{ overflow: 'hidden' }}>
            <div className="border-t border-fog p-4 flex flex-col gap-5">
              {preview ? <VisualizationContent preview={preview} /> : <SyntheticWalkthrough algoId={algoId} inputText={inputText} result={result} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function VisualizationContent({ preview }: { preview: AlgorithmPreview }) {
  switch (preview.type) {
    case 'rle': case 'simple-rep': return <RleViz preview={preview} />
    case 'prefix': return <PrefixViz preview={preview} />
    case 'arithmetic': return <ArithmeticViz preview={preview} />
    case 'lzw': return <LzwViz preview={preview} />
    case 'pattern-sub': return <PatternSubViz preview={preview} />
    default: return null
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function computeFrequencies(text: string): Array<{ symbol: string; freq: number; prob: number }> {
  const counts: Record<string, number> = {}
  for (const char of text) counts[char] = (counts[char] ?? 0) + 1
  const total = text.length
  return Object.entries(counts)
    .map(([symbol, freq]) => ({ symbol, freq, prob: freq / total }))
    .sort((a, b) => b.freq - a.freq)
}

function computeRuns(text: string): Array<{ symbol: string; count: number }> {
  if (!text.length) return []
  const runs: Array<{ symbol: string; count: number }> = []
  let cur = { symbol: text[0], count: 1 }
  for (let i = 1; i < text.length; i++) {
    if (text[i] === cur.symbol) cur.count++
    else { runs.push(cur); cur = { symbol: text[i], count: 1 } }
  }
  runs.push(cur)
  return runs
}

function symLabel(s: string) {
  if (s === ' ') return '·'
  if (s === '\n') return '↵'
  if (s === '\t') return '→'
  return s
}

function dlBytes(bytes: Uint8Array, filename: string, mimeType: string) {
  const copy = new Uint8Array(bytes.byteLength); copy.set(bytes)
  const blob = new Blob([copy.buffer as ArrayBuffer], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

// ── Synthetic Walkthrough ─────────────────────────────────────────────────────

function SyntheticWalkthrough({ algoId, inputText, result }: { algoId: string; inputText: string; result: CompressionResult }) {
  if (!inputText.length) return <p className="font-mono text-xs text-graphite">Enter text to see a walkthrough.</p>
  // All walkthrough functions are capped at TEXT_ANALYSIS_CAP to prevent
  // synchronous O(n²) computation from blocking the main thread for large files.
  const text = inputText.slice(0, TEXT_ANALYSIS_CAP)
  switch (algoId) {
    case 'huffman': case 'shannon-fano': return <SyntheticPrefixWalkthrough algoId={algoId} text={text} result={result} />
    case 'arithmetic': return <SyntheticArithmeticWalkthrough text={text} result={result} />
    case 'rle': case 'simple-rep': return <SyntheticRleWalkthrough text={text} result={result} />
    case 'lzw': return <SyntheticLzwWalkthrough text={text} result={result} />
    case 'pattern-sub': return <SyntheticPatternWalkthrough text={text} result={result} />
    default: return null
  }
}

function SyntheticPrefixWalkthrough({ algoId, text, result }: { algoId: string; text: string; result: CompressionResult }) {
  const freqs = useMemo(() => computeFrequencies(text), [text])
  const shown = freqs.slice(0, 12)
  const total = freqs.reduce((s, e) => s + e.freq, 0)
  const payloadBytes = result.payloadSize ?? result.compressedBytes
  const avgBits = total > 0 ? ((payloadBytes * 8) / total).toFixed(2) : '—'
  const entropy = freqs.reduce((s, e) => s - (e.prob > 0 ? e.prob * Math.log2(e.prob) : 0), 0).toFixed(2)
  const estLen = (p: number) => Math.max(1, Math.ceil(-Math.log2(Math.max(p, 0.001))))

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Frequency analysis">
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>
                {['Symbol', 'Count', 'Probability', 'Est. code len'].map((col) => (
                  <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((e, i) => {
                const codeLen = estLen(e.prob)
                return (
                  <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}>
                    <td className="px-3 py-1.5 font-medium text-ink">{symLabel(e.symbol)}</td>
                    <td className="px-3 py-1.5 tabular-nums text-graphite">{e.freq}</td>
                    <td className="px-3 py-1.5 tabular-nums text-graphite">{(e.prob * 100).toFixed(1)}%</td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums" style={{ color: 'var(--color-indigo)' }}>{codeLen}b</span>
                        <div style={{ height: '5px', width: `${Math.min(codeLen * 7, 56)}px`, background: 'var(--color-indigo)', borderRadius: '2px', opacity: 0.5 }} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {freqs.length > 12 && <p className="font-mono text-xs text-graphite mt-1">…+{freqs.length - 12} more symbols</p>}
      </VizStep>

      <VizStep step={2} title={algoId === 'huffman' ? 'Principle — frequent symbols get shorter codes' : 'Principle — recursive probability splitting'}>
        <div className="flex flex-wrap gap-1.5">
          {shown.slice(0, 8).map((e, i) => {
            const codeLen = estLen(e.prob)
            return (
              <div key={i} className="flex items-center gap-1 font-mono text-xs rounded px-2 py-1"
                style={{ background: 'var(--color-stone)', border: '1px solid var(--color-fog)' }}>
                <span className="text-ink font-medium">{symLabel(e.symbol)}</span>
                <span className="text-graphite">→</span>
                <span style={{ color: 'var(--color-indigo)' }}>{'0'.repeat(Math.max(0, codeLen - 1))}1</span>
              </div>
            )
          })}
        </div>
      </VizStep>

      <VizStep step={3} title="Compression summary">
        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
          {[
            ['Distinct symbols', `${freqs.length}`],
            ['Shannon entropy', `${entropy} bits/sym`],
            ['Avg. bits/symbol', avgBits],
            ['Payload size', `${payloadBytes} B`],
          ].map(([label, value], i) => (
            <div key={i} className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
              <p className="text-graphite mb-1">{label}</p>
              <p className="tabular-nums font-medium" style={{ color: i >= 2 ? 'var(--color-indigo)' : 'var(--color-ink)' }}>{value}</p>
            </div>
          ))}
        </div>
      </VizStep>
    </div>
  )
}

function SyntheticArithmeticWalkthrough({ text, result }: { text: string; result: CompressionResult }) {
  const freqs = useMemo(() => computeFrequencies(text).slice(0, 10), [text])
  const total = freqs.reduce((s, e) => s + e.freq, 0)
  const payloadBytes = result.payloadSize ?? result.compressedBytes
  const avgBits = total > 0 ? ((payloadBytes * 8) / total).toFixed(2) : '—'
  let cum = 0
  const withRanges = freqs.map((e) => { const low = cum; cum += e.prob; return { ...e, rangeLow: low, rangeHigh: Math.min(cum, 1) } })

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Probability ranges — each symbol owns a slice of [0, 1)">
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>
                {['Symbol', 'Freq', 'Prob', 'Range', 'Slice'].map((col) => (
                  <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {withRanges.map((e, i) => (
                <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}>
                  <td className="px-3 py-1.5 font-medium text-ink">{symLabel(e.symbol)}</td>
                  <td className="px-3 py-1.5 tabular-nums text-graphite">{e.freq}</td>
                  <td className="px-3 py-1.5 tabular-nums text-graphite">{(e.prob * 100).toFixed(1)}%</td>
                  <td className="px-3 py-1.5 tabular-nums" style={{ color: 'var(--color-indigo)', fontSize: '0.65rem' }}>
                    [{e.rangeLow.toFixed(3)}, {e.rangeHigh.toFixed(3)})
                  </td>
                  <td className="px-3 py-1.5" style={{ width: '72px' }}>
                    <div style={{ height: '8px', borderRadius: '2px', background: 'var(--color-fog)', position: 'relative' }}>
                      <div style={{ position: 'absolute', left: `${e.rangeLow * 100}%`, width: `${Math.max((e.rangeHigh - e.rangeLow) * 100, 2)}%`, height: '100%', background: 'var(--color-indigo)', borderRadius: '2px', opacity: 0.7 }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </VizStep>
      <VizStep step={2} title="Interval refinement — message encodes to one number in [0, 1)">
        <p className="font-mono text-xs text-graphite">Each symbol narrows the interval into its probability slice. Any number in the final interval reconstructs the original exactly.</p>
      </VizStep>
      <VizStep step={3} title="Summary">
        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
          {[['Input symbols', `${total}`], ['Distinct', `${freqs.length}`], ['Avg. bits/sym', avgBits], ['Payload', `${payloadBytes} B`]].map(([label, value], i) => (
            <div key={i} className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}>
              <p className="text-graphite mb-1">{label}</p>
              <p className="tabular-nums font-medium" style={{ color: i === 2 ? 'var(--color-indigo)' : 'var(--color-ink)' }}>{value}</p>
            </div>
          ))}
        </div>
      </VizStep>
    </div>
  )
}

const SYN_COLORS = ['#4F6EF7', '#E67E22', '#27AE60', '#E74C3C', '#8E44AD', '#16A085', '#D35400', '#2980B9']

function SyntheticRleWalkthrough({ text, result }: { text: string; result: CompressionResult }) {
  const allRuns = useMemo(() => computeRuns(text), [text])
  const shown = allRuns.slice(0, 25)

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Input grouped into consecutive runs">
        <div className="flex flex-wrap gap-1 font-mono text-sm leading-relaxed">
          {shown.map((run, ri) => (
            <span key={ri} className="inline-flex gap-0.5">
              {Array.from({ length: Math.min(run.count, 5) }).map((_, ci) => (
                <span key={ci} className="px-1.5 py-0.5 rounded text-xs font-medium"
                  style={{ background: `${SYN_COLORS[ri % SYN_COLORS.length]}18`, color: SYN_COLORS[ri % SYN_COLORS.length], border: `1px solid ${SYN_COLORS[ri % SYN_COLORS.length]}40` }}>
                  {symLabel(run.symbol)}
                </span>
              ))}
              {run.count > 5 && <span className="text-xs text-graphite self-center">+{run.count - 5}</span>}
            </span>
          ))}
          {allRuns.length > 25 && <span className="text-xs text-graphite self-center">…+{allRuns.length - 25} more</span>}
        </div>
      </VizStep>
      <VizStep step={2} title="Run-length table">
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>
                {['Run', 'Symbol', 'Count', 'Encoded'].map((col) => (
                  <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((run, i) => (
                <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}>
                  <td className="px-3 py-1.5 tabular-nums text-graphite">{i + 1}</td>
                  <td className="px-3 py-1.5"><span className="px-1.5 py-0.5 rounded text-xs" style={{ background: `${SYN_COLORS[i % SYN_COLORS.length]}18`, color: SYN_COLORS[i % SYN_COLORS.length] }}>{symLabel(run.symbol)}</span></td>
                  <td className="px-3 py-1.5 tabular-nums text-ink">{run.count}</td>
                  <td className="px-3 py-1.5" style={{ color: 'var(--color-indigo)' }}>{symLabel(run.symbol)}{run.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </VizStep>
      <VizStep step={3} title="Result">
        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
          <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}><p className="text-graphite mb-1">Total runs</p><p className="font-medium">{allRuns.length}</p></div>
          <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}><p className="text-graphite mb-1">Payload</p><p className="font-medium">{result.payloadSize ?? result.compressedBytes} B</p></div>
        </div>
      </VizStep>
    </div>
  )
}

function SyntheticLzwWalkthrough({ text, result }: { text: string; result: CompressionResult }) {
  const { entries, nextCode } = useMemo(() => {
    const e: Array<{ code: number; entry: string }> = []
    const dict: Record<string, number> = {}
    for (let i = 0; i < 256; i++) dict[String.fromCharCode(i)] = i
    let nc = 256; let w = ''
    for (const char of text) {
      const wc = w + char
      if (wc in dict) { w = wc }
      else { dict[wc] = nc; e.push({ code: nc, entry: wc }); nc++; w = char; if (e.length >= 12) break }
    }
    return { entries: e, nextCode: nc }
  }, [text])

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Initial dictionary — 256 ASCII entries"><p className="font-mono text-xs text-graphite">Encoder and decoder share the same 256-entry start. No metadata overhead for base entries.</p></VizStep>
      <VizStep step={2} title="Dictionary growth">
        {entries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Code', 'Sequence', 'When added'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead>
              <tbody>{entries.map((a, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 tabular-nums" style={{ color: 'var(--color-indigo)' }}>{a.code}</td><td className="px-3 py-1.5 font-medium text-ink">{JSON.stringify(a.entry)}</td><td className="px-3 py-1.5 text-graphite">first occurrence</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="font-mono text-xs text-graphite">Input too short to build multi-byte entries.</p>}
      </VizStep>
      <VizStep step={3} title="Result">
        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
          <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}><p className="text-graphite mb-1">New dict entries</p><p className="font-medium">{nextCode - 256}+</p></div>
          <div className="rounded border border-fog p-2.5" style={{ background: 'var(--color-stone)' }}><p className="text-graphite mb-1">Payload</p><p className="font-medium">{result.payloadSize ?? result.compressedBytes} B</p></div>
        </div>
      </VizStep>
    </div>
  )
}

function SyntheticPatternWalkthrough({ text, result }: { text: string; result: CompressionResult }) {
  // text is already capped at TEXT_ANALYSIS_CAP by the caller (SyntheticWalkthrough),
  // but memoize here too so re-renders of an open walkthrough don't re-run the loop.
  const top = useMemo(() => {
    const maxLen = Math.min(8, Math.floor(text.length / 3))
    const counts: Record<string, number> = {}
    for (let len = 2; len <= maxLen; len++) for (let i = 0; i <= text.length - len; i++) { const sub = text.slice(i, i + len); if (sub.trim().length > 0) counts[sub] = (counts[sub] ?? 0) + 1 }
    return Object.entries(counts).filter(([, c]) => c > 1)
      .map(([p, c]) => ({ pattern: p, count: c, savings: c * (p.length - 1) - (p.length + 3) }))
      .sort((a, b) => b.savings - a.savings).slice(0, 5)
  }, [text])

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Pattern scan">
        {top.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Pattern', 'Count', 'Length', 'Est. savings'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead>
              <tbody>{top.map((p, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 font-medium text-ink">{JSON.stringify(p.pattern)}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{p.count}×</td><td className="px-3 py-1.5 tabular-nums text-graphite">{p.pattern.length} B</td><td className="px-3 py-1.5 tabular-nums" style={{ color: p.savings > 0 ? 'var(--color-indigo)' : 'var(--color-graphite)' }}>{p.savings > 0 ? `~${p.savings} B` : 'not beneficial'}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="font-mono text-xs text-graphite">No repeated substrings found.</p>}
      </VizStep>
      <VizStep step={2} title="Substitution">
        <p className="font-mono text-xs text-graphite">{top.length > 0 && top[0].savings > 0 ? `Pattern ${JSON.stringify(top[0].pattern)} (${top[0].count}×) replaced with 1-byte token. Original stored in CAE metadata.` : 'No beneficial substitution — input stored as-is.'}</p>
      </VizStep>
    </div>
  )
}

// ── Real Visualization (backend algorithmPreview) ─────────────────────────────

const RCOLORS = ['#4F6EF7', '#E67E22', '#27AE60', '#E74C3C', '#8E44AD', '#16A085', '#D35400', '#2980B9']

function RleViz({ preview }: { preview: RleAlgorithmPreview }) {
  const shown = preview.runs.slice(0, 30)
  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Input grouped into runs">
        <div className="flex flex-wrap gap-1 font-mono text-sm leading-relaxed">
          {shown.map((run, ri) => (<span key={ri} className="inline-flex gap-0.5">{Array.from({ length: Math.min(run.count, 6) }).map((_, ci) => (<span key={ci} className="px-1.5 py-0.5 rounded text-xs font-medium" style={{ background: `${RCOLORS[ri % RCOLORS.length]}18`, color: RCOLORS[ri % RCOLORS.length], border: `1px solid ${RCOLORS[ri % RCOLORS.length]}40` }}>{run.symbol}</span>))}{run.count > 6 && <span className="text-xs text-graphite self-center">+{run.count - 6}</span>}</span>))}
          {preview.runs.length > 30 && <span className="text-xs text-graphite self-center">…+{preview.runs.length - 30} more</span>}
        </div>
      </VizStep>
      <VizStep step={2} title="Run-length table">
        <div className="overflow-x-auto"><table className="w-full text-xs font-mono"><thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Run', 'Symbol', 'Count', 'Encoded'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead><tbody>{shown.map((run, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 tabular-nums text-graphite">{i + 1}</td><td className="px-3 py-1.5"><span className="px-1.5 py-0.5 rounded text-xs" style={{ background: `${RCOLORS[i % RCOLORS.length]}18`, color: RCOLORS[i % RCOLORS.length] }}>{run.symbol}</span></td><td className="px-3 py-1.5 tabular-nums text-ink">{run.count}</td><td className="px-3 py-1.5" style={{ color: 'var(--color-indigo)' }}>{run.symbol}×{run.count}</td></tr>)}</tbody></table></div>
        {preview.runs.length > 30 && <p className="font-mono text-xs text-graphite mt-1">…+{preview.runs.length - 30} more</p>}
      </VizStep>
      <VizStep step={3} title="Result"><p className="font-mono text-xs text-graphite">{preview.totalRuns} runs → <span className="text-ink">{preview.payloadBytes} bytes</span> payload</p></VizStep>
    </div>
  )
}

function PrefixViz({ preview }: { preview: PrefixAlgorithmPreview }) {
  const maxFreq = Math.max(...preview.codeTable.map((e) => e.freq), 1)
  const maxLen = Math.max(...preview.codeTable.map((e) => e.code.length), 1)
  const shown = preview.codeTable.slice(0, 14)
  const totalFreq = preview.codeTable.reduce((s, e) => s + e.freq, 0)

  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Frequency analysis">
        <div className="overflow-x-auto"><table className="w-full text-xs font-mono"><thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Symbol', 'Count', 'Prob', 'Freq'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead><tbody>{shown.map((e, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 font-medium text-ink">{e.symbol}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{e.freq}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{((e.freq / totalFreq) * 100).toFixed(1)}%</td><td className="px-3 py-1.5" style={{ width: '80px' }}><div style={{ height: '6px', borderRadius: '3px', background: 'var(--color-fog)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${(e.freq / maxFreq) * 100}%`, background: 'var(--color-indigo)', borderRadius: '3px', opacity: 0.8 }} /></div></td></tr>)}</tbody></table></div>
        {preview.codeTable.length > 14 && <p className="font-mono text-xs text-graphite mt-1">…+{preview.codeTable.length - 14} more</p>}
      </VizStep>
      <VizStep step={2} title="Code assignment">
        <div className="overflow-x-auto"><table className="w-full text-xs font-mono"><thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Symbol', 'Freq', 'Code', 'Length'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead><tbody>{shown.map((e, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 font-medium text-ink">{e.symbol}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{e.freq}</td><td className="px-3 py-1.5" style={{ color: 'var(--color-indigo)' }}>{e.code}</td><td className="px-3 py-1.5"><div className="flex items-center gap-1.5"><span className="tabular-nums text-graphite">{e.code.length}b</span><div style={{ height: '5px', width: `${(e.code.length / maxLen) * 48}px`, background: 'var(--color-indigo)', borderRadius: '2px', opacity: 0.6 }} /></div></td></tr>)}</tbody></table></div>
      </VizStep>
      <VizStep step={3} title="Encoded bitstream preview">
        <div className="code-block text-xs break-all leading-relaxed max-h-28 overflow-auto">{preview.bitstreamPreview}</div>
        <p className="font-mono text-xs text-graphite mt-1.5">{preview.totalBits} bits → <span className="text-ink">{preview.payloadBytes} bytes</span> · {preview.symbolCount} symbols{preview.averageBitsPerSymbol !== undefined && <> · {preview.averageBitsPerSymbol} avg bits/sym</>}</p>
      </VizStep>
    </div>
  )
}

function ArithmeticViz({ preview }: { preview: ArithmeticAlgorithmPreview }) {
  const total = preview.symbolTable.reduce((s, e) => s + e.freq, 0)
  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Probability ranges">
        <div className="overflow-x-auto"><table className="w-full text-xs font-mono"><thead><tr className="border-b border-fog" style={{ background: 'var(--color-stone)' }}>{['Sym', 'Freq', 'Prob', 'Range', 'Slice'].map((col) => <th key={col} scope="col" className="px-3 py-2 text-left font-medium text-graphite" style={{ letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>)}</tr></thead><tbody>{preview.symbolTable.map((e, i) => <tr key={i} className="border-b border-fog last:border-0" style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-stone)' }}><td className="px-3 py-1.5 font-medium text-ink">{e.symbol}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{e.freq}</td><td className="px-3 py-1.5 tabular-nums text-graphite">{(e.prob * 100).toFixed(1)}%</td><td className="px-3 py-1.5 tabular-nums" style={{ color: 'var(--color-indigo)', fontSize: '0.65rem' }}>[{e.rangeLow.toFixed(4)}, {e.rangeHigh.toFixed(4)})</td><td className="px-3 py-1.5" style={{ width: '72px' }}><div style={{ height: '8px', borderRadius: '2px', background: 'var(--color-fog)', position: 'relative' }}><div style={{ position: 'absolute', left: `${e.rangeLow * 100}%`, width: `${Math.max((e.rangeHigh - e.rangeLow) * 100, 2)}%`, height: '100%', background: 'var(--color-indigo)', borderRadius: '2px', opacity: 0.7 }} /></div></td></tr>)}</tbody></table></div>
        <p className="font-mono text-xs text-graphite mt-1">Total symbols: {total}</p>
      </VizStep>
      <VizStep step={2} title="Packed bitstream">
        <div className="code-block text-xs break-all">{preview.bitstreamPreview}</div>
        <p className="font-mono text-xs text-graphite mt-1.5">{preview.totalBits} bits → <span className="text-ink">{preview.payloadBytes} bytes</span> · {preview.bitsPerSymbol} bits/symbol</p>
      </VizStep>
    </div>
  )
}

function LzwViz({ preview }: { preview: LzwAlgorithmPreview }) {
  const hasDictEntries = preview.codes.some((c) => c >= preview.dictionaryStartCode)
  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Code sequence emitted during encoding">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {preview.codes.map((code, i) => { const isDict = code >= preview.dictionaryStartCode; const label = preview.codeLabels?.[i] ?? (code < 256 ? String.fromCharCode(code) : `[${code}]`); return (<div key={i} className="flex flex-col items-center gap-0.5"><span className="font-mono text-xs px-2 py-0.5 rounded border" style={{ background: isDict ? 'var(--color-indigo-subtle)' : 'var(--color-stone)', borderColor: isDict ? '#BBC0F0' : 'var(--color-fog)', color: isDict ? 'var(--color-indigo)' : 'var(--color-ink)' }}>{code}</span><span className="font-mono text-graphite" style={{ fontSize: '0.6rem' }}>{label}</span></div>) })}
          {preview.totalCodes > 32 && <span className="font-mono text-xs text-graphite self-end pb-3">…+{preview.totalCodes - 32} more</span>}
        </div>
        {!hasDictEntries && <p className="font-mono text-xs text-graphite">All codes are ASCII literals.</p>}
      </VizStep>
      <VizStep step={2} title="Result"><p className="font-mono text-xs text-graphite">{preview.totalCodes} codes → <span className="text-ink">{preview.payloadBytes} bytes</span>{preview.finalDictSize !== undefined && <> · Dict grew from 256 to {preview.finalDictSize}</>}</p></VizStep>
    </div>
  )
}

function PatternSubViz({ preview }: { preview: PatternAlgorithmPreview }) {
  if (!preview.beneficial) return (
    <VizStep step={1} title="Pattern scan result"><p className="font-mono text-xs text-graphite">No pattern reduces total size. Input stored as-is.</p></VizStep>
  )
  return (
    <div className="flex flex-col gap-4">
      <VizStep step={1} title="Pattern detection">
        {preview.patterns.map((p, i) => (<div key={i} className="rounded p-3 border border-fog font-mono text-xs mb-2" style={{ background: 'var(--color-stone)' }}><div className="flex items-center gap-2"><span style={{ color: 'var(--color-indigo)', fontSize: '1rem' }}>{p.token}</span><span className="text-graphite">→</span><span className="text-ink font-medium">{JSON.stringify(p.pattern)}</span><span className="text-graphite">({p.bytes} bytes)</span></div></div>))}
      </VizStep>
      <VizStep step={2} title="Substitution">
        <div className="code-block text-xs overflow-auto max-h-32 break-all whitespace-pre-wrap">{preview.transformedOutput ?? preview.encodedPreview}</div>
        <p className="font-mono text-xs text-graphite mt-1.5">Payload: <span className="text-ink">{preview.payloadBytes} bytes</span></p>
      </VizStep>
    </div>
  )
}

function VizStep({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="font-mono font-medium flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center"
          style={{ background: 'var(--color-indigo-subtle)', color: 'var(--color-indigo)', border: '1px solid #BBC0F0', fontSize: '0.6rem' }}>
          {step}
        </span>
        <span className="font-mono text-xs text-graphite">{title}</span>
      </div>
      <div className="pl-7">{children}</div>
    </div>
  )
}

// ── Comparison Table ──────────────────────────────────────────────────────────

function ComparisonTable({ results, bestId }: { results: Record<string, CompressionResult>; bestId: string | null }) {
  const sorted = algorithms.map((a) => ({ algo: a, result: results[a.id] })).filter((x) => x.result)
  return (
    <div className="rounded border border-fog overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs font-mono" aria-label="Algorithm comparison">
          <thead>
            <tr className="border-b border-fog" style={{ background: 'var(--color-surface)' }}>
              {['Algorithm', 'Original', 'Final .cae', 'Ratio', 'Saved', 'Time'].map((col) => (
                <th key={col} scope="col" className="px-3 py-2 font-medium text-graphite"
                  style={{ textAlign: col === 'Algorithm' ? 'left' : 'right', letterSpacing: '0.06em', fontSize: '0.6rem', textTransform: 'uppercase' }}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ algo, result }) => {
              const isBest = algo.id === bestId
              const isExp = result.savedPercent < 0
              const toneName = result.error ? 'warning' : fileTone(result)
              const tone = RESULT_TONES[toneName]
              return (
                <tr key={algo.id} className="border-b border-fog last:border-0"
                  style={{ background: isBest ? '#F7FBF9' : isExp ? '#FFF8F8' : 'transparent' }}>
                  <td className="px-3 py-2.5 text-left">
                    <span className="font-sans text-xs font-medium text-ink">{algo.displayName}</span>
                    {isBest && <span className="ml-2 font-mono" style={{ fontSize: '0.55rem', letterSpacing: '0.08em', color: RESULT_TONES.success.text }}>BEST</span>}
                    {result.error && <span className="ml-2" style={{ color: RESULT_TONES.warning.text, fontSize: '0.6rem' }}>ERR</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-graphite">{result.originalBytes}B</td>
                  <td className="px-3 py-2.5 text-right tabular-nums" style={{ color: tone.text }}>{result.compressedBytes}B</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-medium" style={{ color: tone.text }}>{result.ratio.toFixed(2)}×</td>
                  <td className="px-3 py-2.5 text-right tabular-nums" style={{ color: tone.text }}>{result.savedPercent > 0 ? '+' : ''}{result.savedPercent.toFixed(1)}%</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-graphite">{result.runtimeMs.toFixed(2)}ms</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function ArrowLeftIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
