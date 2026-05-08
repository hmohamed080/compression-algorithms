'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion'
import { algorithms, algorithmById } from '@/lib/algorithms/index'
import type { CompressionResult } from '@/lib/algorithms/types'
import { compressForDownload, decompressCae } from '@/lib/algorithms/app-codec'
import { generateSample, SAMPLE_TYPES, SAMPLE_SIZES, type SampleType, type SampleSize } from '@/lib/sample-generator'
import { saveResultSession, loadResultSession } from '@/lib/result-store'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

type DemoScreen = 'input' | 'loading'
type InputMode = 'text' | 'file' | 'sample' | 'compressed'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const STEP_DURATIONS = [250, 350, 350, 250] as const
const MIN_LOADING_MS = 1200

const DEFAULT_LOADING_STEPS = [
  'Sending input to FastAPI backend',
  'Running compression algorithm',
  'Building .cae container',
  'Verifying restoration',
  'Preparing result page',
] as const

const ALGO_LOADING_STEPS: Record<string, readonly string[]> = {
  huffman:        ['Sending input to FastAPI backend', 'Analyzing character frequencies',    'Building Huffman prefix tree',     'Packing .cae container', 'Verifying restoration'],
  'shannon-fano': ['Sending input to FastAPI backend', 'Computing symbol probabilities',     'Applying Shannon-Fano splitting',  'Packing .cae container', 'Verifying restoration'],
  arithmetic:     ['Sending input to FastAPI backend', 'Building probability intervals',     'Encoding final interval value',    'Packing .cae container', 'Verifying restoration'],
  lzw:            ['Sending input to FastAPI backend', 'Initializing compression dictionary','Encoding code stream',             'Packing .cae container', 'Verifying restoration'],
  rle:            ['Sending input to FastAPI backend', 'Detecting character runs',           'Encoding run-length pairs',        'Packing .cae container', 'Verifying restoration'],
  'simple-rep':   ['Sending input to FastAPI backend', 'Scanning for repetitions',           'Encoding repetition commands',     'Packing .cae container', 'Verifying restoration'],
  'pattern-sub':  ['Sending input to FastAPI backend', 'Scanning for repeated substrings',   'Building substitution dictionary', 'Packing .cae container', 'Verifying restoration'],
}

// ── useGlobalDragDrop hook ────────────────────────────────────────────────────
//
// Attaches all drag/drop listeners to `window` on mount via a single useEffect.
// The overlay is purely visual (pointer-events: none); the window listener owns
// the drop. Uses a useRef counter so it never causes spurious re-renders.

interface GlobalDragDropOptions {
  onDragActive: () => void
  onDragInactive: () => void
  onDrop: (file: File) => void
}

function useGlobalDragDrop({ onDragActive, onDragInactive, onDrop }: GlobalDragDropOptions): void {
  const dragCounterRef = useRef(0)

  // Stable refs — updated after every render so listeners never go stale
  const activeRef = useRef(onDragActive)
  const inactiveRef = useRef(onDragInactive)
  const dropRef = useRef(onDrop)
  useEffect(() => { activeRef.current = onDragActive })
  useEffect(() => { inactiveRef.current = onDragInactive })
  useEffect(() => { dropRef.current = onDrop })

  useEffect(() => {
    const reset = () => {
      dragCounterRef.current = 0
      inactiveRef.current()
    }

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return
      e.preventDefault()
      dragCounterRef.current++
      // Only activate on the 0→1 transition. Moving the cursor between child
      // elements fires repeated dragenter events — all increment the counter but
      // the overlay is already visible, so no duplicate setState call is needed.
      if (dragCounterRef.current === 1) activeRef.current()
    }

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
      // ⚠️  Do NOT call activeRef() here.
      // After every drop/cancel, browsers emit a burst of stray dragover events.
      // The old "safety net" activeRef() call re-activated the overlay from those
      // stray events, leaving isPageDragging stuck at true. dragenter is the
      // correct and sufficient signal to show the overlay.
    }

    const onDragLeave = (e: DragEvent) => {
      // Only reset when the cursor genuinely exits the browser window.
      // relatedTarget is null (or a non-document node) when leaving to the OS;
      // it points to a document node when moving between page elements.
      if (e.relatedTarget != null && document.contains(e.relatedTarget as Node)) return
      reset()
    }

    const onWindowDrop = (e: DragEvent) => {
      e.preventDefault()
      reset()
      const file = e.dataTransfer?.files[0]
      if (file) dropRef.current(file)
    }

    const onDragEnd = () => reset()
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') reset() }
    const onBlur = () => reset()
    const onFocus = () => reset()
    const onVisibility = () => { if (document.hidden) reset() }

    // Permanent safety net: any pointer interaction while the counter is still
    // positive means the drag ended without us receiving the expected events
    // (common when dragging from external apps on some OS/browser combos).
    // Force-reset so the overlay never stays stuck waiting for a dragend that
    // won't arrive. This is why clicking "instantly unblocked" the UI before.
    const onPointerDown = () => {
      if (dragCounterRef.current > 0) reset()
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onWindowDrop)
    window.addEventListener('dragend', onDragEnd)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pointerdown', onPointerDown)

    return () => {
      reset()
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onWindowDrop)
      window.removeEventListener('dragend', onDragEnd)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function CompressionDemo() {
  const router = useRouter()
  const shouldReduceMotion = useReducedMotion()

  const [screen, setScreen] = useState<DemoScreen>('input')
  const [loadingStep, setLoadingStep] = useState(0)
  const [activeLoadingSteps, setActiveLoadingSteps] = useState<readonly string[]>(DEFAULT_LOADING_STEPS)

  const [inputMode, setInputMode] = useState<InputMode>('text')
  const [inputText, setInputText] = useState('to be or not to be that is the question whether tis nobler in the mind')
  const [selectedAlgo, setSelectedAlgo] = useState<string>('huffman')
  const [compareAll, setCompareAll] = useState(false)
  const [sampleType, setSampleType] = useState<SampleType>('repeated')
  const [sampleSize, setSampleSize] = useState<SampleSize>(500)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileMimeType, setFileMimeType] = useState<string | null>(null)
  const [inputBytes, setInputBytes] = useState<Uint8Array>(() =>
    encoder.encode('to be or not to be that is the question whether tis nobler in the mind'),
  )
  const [restoredBytes, setRestoredBytes] = useState<Uint8Array | null>(null)
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  // ── Drag state — dragover-timer approach (most reliable cross-browser) ────────
  // dragover fires ~every 100ms while dragging. We show the overlay when it fires,
  // and hide it 200ms after the last dragover (meaning the drag left the window).
  const [isPageDragging, setIsPageDragging] = useState(false)

  const [backendWakingUp, setBackendWakingUp] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const compressedInputRef = useRef<HTMLInputElement>(null)
  const requestIdRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Abort any in-flight compression request on unmount
  useEffect(() => () => { abortControllerRef.current?.abort() }, [])

  // ── URL param restore ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const restore = params.get('restore') === 'true'
    const scrollTo = params.get('scrollTo')
    if (restore) {
      const session = loadResultSession()
      if (session?.inputText) {
        setInputText(session.inputText)
        setInputBytes(encoder.encode(session.inputText))
        setSelectedAlgo(session.selectedAlgo)
        if (params.get('compareAll') === 'true') setCompareAll(true)
      }
    }
    if (scrollTo === 'demo') {
      setTimeout(() => document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    }
    if (restore || scrollTo) window.history.replaceState({}, '', window.location.pathname)
  }, [])

  // ── Global drag/drop — delegated to the reusable hook ────────────────────────
  // The hook owns ALL drag state. The overlay below is purely visual.

  useGlobalDragDrop({
    onDragActive:   () => setIsPageDragging(true),
    onDragInactive: () => setIsPageDragging(false),
    onDrop: (file) => {
      setUploadError(null)
      processDroppedFile(file)
    },
  })

  // ── File processing ────────────────────────────────────────────────────────────

  const processRegularFile = useCallback((file: File) => {
    setIsUploading(true)
    setUploadError(null)
    setFileName(file.name)
    setFileMimeType(file.type || 'application/octet-stream')
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const bytes = new Uint8Array(ev.target?.result as ArrayBuffer)
        setInputBytes(bytes)
        setInputText(decoder.decode(bytes))
      } catch {
        setFileName(null)
        setUploadError('Could not add this file. Please try another one.')
      } finally {
        setIsUploading(false)
      }
    }
    reader.onerror = () => {
      setFileName(null)
      setUploadError('Could not add this file. Please try another one.')
      setIsUploading(false)
    }
    reader.readAsArrayBuffer(file)
  }, [])

  const processCompressedFile = useCallback((file: File) => {
    setIsUploading(true)
    setUploadError(null)
    setRestoredBytes(null)
    setRestoreMessage(null)
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const restored = await decompressCae(new Uint8Array(ev.target?.result as ArrayBuffer))
        setRestoredBytes(restored.bytes)
        setInputBytes(restored.bytes)
        setInputText(decoder.decode(restored.bytes))
        setFileName(restored.originalFileName ?? file.name.replace(/\.cae$/i, ''))
        setFileMimeType(restored.originalMimeType ?? 'application/octet-stream')
        setRestoreMessage(`Restored · ${algorithmById[restored.algorithm]?.displayName ?? restored.algorithm}`)
      } catch (err) {
        const msg = err instanceof Error && err.message.length < 100 ? err.message : ''
        setUploadError(msg || 'Could not restore this file. It may be corrupt or not a valid .cae archive.')
      } finally {
        setIsUploading(false)
      }
    }
    reader.onerror = () => {
      setUploadError('Could not add this file. Please try another one.')
      setIsUploading(false)
    }
    reader.readAsArrayBuffer(file)
  }, [])

  // Auto-detect file type and route to the correct processor + switch tab
  const processDroppedFile = useCallback((file: File) => {
    const isCae = file.name.toLowerCase().endsWith('.cae')
    setInputMode(isCae ? 'compressed' : 'file')
    if (isCae) processCompressedFile(file)
    else processRegularFile(file)
  }, [processRegularFile, processCompressedFile])

  // ── Input handlers ─────────────────────────────────────────────────────────

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) processRegularFile(f)
    e.target.value = ''
  }
  const handleCompressedUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) processCompressedFile(f)
    e.target.value = ''
  }
  const handleGenerate = () => {
    const text = generateSample(sampleType, sampleSize)
    setInputText(text); setInputBytes(encoder.encode(text))
    setFileName(null); setFileMimeType(null); setRestoredBytes(null); setRestoreMessage(null)
  }
  const handleTextChange = (value: string) => {
    setInputText(value); setInputBytes(encoder.encode(value))
    setFileName(null); setFileMimeType('text/plain;charset=utf-8'); setRestoredBytes(null); setRestoreMessage(null)
  }

  // ── Compress ──────────────────────────────────────────────────────────────────

  const handleCancelCompress = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setBackendWakingUp(false)
    setScreen('input')
  }

  const handleCompress = async (forceCompareAll?: boolean) => {
    if (inputBytes.byteLength === 0) return

    // Abort any previous in-flight request before starting a new one
    abortControllerRef.current?.abort()
    const ctrl = new AbortController()
    abortControllerRef.current = ctrl

    const isCompareAll = forceCompareAll ?? compareAll
    setActiveLoadingSteps(isCompareAll ? DEFAULT_LOADING_STEPS : (ALGO_LOADING_STEPS[selectedAlgo] ?? DEFAULT_LOADING_STEPS))
    setScreen('loading')
    setLoadingStep(0)
    setBackendWakingUp(false)
    const startTime = Date.now()
    const reqId = ++requestIdRef.current
    const fileInfo = { originalFileName: fileName ?? undefined, originalMimeType: fileMimeType ?? undefined }

    let apiResult: Record<string, CompressionResult> | null = null
    let apiErrorMsg: string | null = null
    let apiDone = false
    const apiPromise = (async () => {
      try {
        apiResult = isCompareAll
          ? Object.fromEntries(await Promise.all(algorithms.map(async (a) => [a.id, await compressForDownload(a.id, inputBytes, fileInfo, ctrl.signal)] as const)))
          : { [selectedAlgo]: await compressForDownload(selectedAlgo, inputBytes, fileInfo, ctrl.signal) }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        apiErrorMsg = err instanceof Error ? err.message : String(err)
      } finally {
        apiDone = true
      }
    })()

    for (let i = 1; i <= 4; i++) {
      await sleep(STEP_DURATIONS[i - 1])
      if (reqId !== requestIdRef.current || ctrl.signal.aborted) return
      setLoadingStep(i)
    }

    // Animation complete — if backend hasn't responded yet, show waking-up state
    if (!apiDone) setBackendWakingUp(true)

    await apiPromise
    if (reqId !== requestIdRef.current || ctrl.signal.aborted) return

    setBackendWakingUp(false)
    const elapsed = Date.now() - startTime
    if (elapsed < MIN_LOADING_MS) await sleep(MIN_LOADING_MS - elapsed)
    if (reqId !== requestIdRef.current || ctrl.signal.aborted) return

    const ob = inputBytes.byteLength
    const results: Record<string, CompressionResult> = apiResult ?? {
      [selectedAlgo]: { compressedData: '', originalBytes: ob, compressedBytes: ob, ratio: 1, savedPercent: 0, runtimeMs: 0, error: apiErrorMsg ?? 'Compression backend unavailable' },
    }
    saveResultSession(results, inputText, selectedAlgo, isCompareAll, fileName, fileMimeType)
    router.push('/results')
  }

  const algoName = algorithmById[selectedAlgo]?.displayName ?? selectedAlgo
  const isRestoreMode = inputMode === 'compressed'
  const showCompressActions = !isRestoreMode

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <section
      id="demo"
      className="relative py-16 sm:py-28 overflow-hidden"
      style={{ background: 'var(--color-stone)' }}
      aria-labelledby="demo-heading">

      <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
        style={{ background: 'radial-gradient(ellipse 70% 40% at 50% 0%, rgba(59,78,194,0.05) 0%, transparent 70%)' }} />

      {/* ── Drop overlay — purely visual, pointer-events: none everywhere ── */}
      {/* The window.drop listener (in useGlobalDragDrop) owns the actual drop.   */}
      {/* pointer-events: none lets drag events pass through to window correctly.  */}
      <AnimatePresence>
        {isPageDragging && (
          <motion.div
            key="drop-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{
              background: 'rgba(15,15,30,0.55)',
              // pointer-events:none is CRITICAL — lets drag events reach window
              pointerEvents: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
            aria-hidden="true">

            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center gap-5 text-center max-w-sm w-full mx-6 rounded-2xl border-2 border-dashed px-10 py-14"
              style={{
                pointerEvents: 'none',
                userSelect: 'none',
                borderColor: 'rgba(255,255,255,0.4)',
                background: 'rgba(255,255,255,0.06)',
              }}>

              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                style={{ pointerEvents: 'none' }}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
                  <polyline points="17 8 12 3 7 8" strokeLinecap="round" strokeLinejoin="round" />
                  <line x1="12" y1="3" x2="12" y2="15" strokeLinecap="round" />
                </svg>
              </motion.div>

              <div style={{ pointerEvents: 'none' }}>
                <p className="font-sans font-medium text-xl" style={{ color: 'rgba(255,255,255,0.95)' }}>
                  Drop file to add it
                </p>
                <p className="font-mono text-xs mt-1.5" style={{ color: 'rgba(255,255,255,0.55)' }}>
                  We&apos;ll attach it and prepare it for compression
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">

        {/* Section header */}
        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.05)}
          initial="hidden" whileInView="visible" viewport={VIEWPORT}
          className="mb-8 sm:mb-14 text-center">
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp()} className="section-eyebrow mb-5">Try it</motion.p>
          <motion.h2
            variants={shouldReduceMotion ? undefined : fadeUp(0.04)}
            id="demo-heading"
            className="font-sans font-light text-ink leading-tight mb-4"
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}>
            Compress and compare.
          </motion.h2>
          <motion.p
            variants={shouldReduceMotion ? undefined : fadeUp(0.06)}
            className="text-graphite leading-relaxed mb-6 mx-auto"
            style={{ maxWidth: '52ch' }}>
            Real algorithms running live on the Python FastAPI backend. Enter text, upload a file, or generate sample data — then compress.
          </motion.p>
          <motion.div
            variants={shouldReduceMotion ? undefined : fadeUp(0.1)}
            className="inline-flex items-center gap-2 rounded-full border border-fog px-3.5 py-1.5 font-mono text-xs text-graphite">
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: 'var(--color-indigo)' }} aria-hidden="true" />
            Python FastAPI · 7 algorithms active
          </motion.div>
        </motion.div>

        <AnimatePresence mode="wait">

          {/* ── INPUT SCREEN ── */}
          {screen === 'input' && (
            <motion.div
              key="input"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>

              <div className="max-w-2xl mx-auto">
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{
                    background: 'var(--color-stone)',
                    border: '1px solid var(--color-fog)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03), 0 4px 20px rgba(0,0,0,0.05)',
                  }}>

                  {/* Input mode tabs */}
                  <div
                    className="flex overflow-x-auto"
                    role="tablist" aria-label="Input mode"
                    style={{ borderBottom: '1px solid var(--color-fog)', background: 'var(--color-surface)' }}>
                    {(['text', 'file', 'sample', 'compressed'] as InputMode[]).map((mode) => {
                      const labels: Record<InputMode, string> = { text: 'Enter text', file: 'Upload file', sample: 'Generate sample', compressed: 'Upload .cae' }
                      const active = inputMode === mode
                      return (
                        <button
                          key={mode}
                          onClick={() => setInputMode(mode)}
                          role="tab" aria-selected={active}
                          className="relative px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors duration-150"
                          style={{ color: active ? 'var(--color-ink)' : 'var(--color-graphite)' }}>
                          {labels[mode]}
                          {active && (
                            <motion.div
                              layoutId="tab-underline"
                              className="absolute bottom-0 left-0 right-0 h-px"
                              style={{ background: 'var(--color-indigo)' }}
                              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-4">

                    {/* Text */}
                    {inputMode === 'text' && (
                      <div className="flex flex-col gap-2">
                        <textarea
                          value={inputText}
                          onChange={(e) => handleTextChange(e.target.value)}
                          placeholder="Type or paste any text to compress…"
                          className="w-full font-mono text-sm text-ink rounded-lg p-3 resize-none h-40 transition-all duration-150"
                          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-fog)', outline: 'none' }}
                          onFocus={(e) => { e.target.style.borderColor = 'var(--color-indigo)'; e.target.style.boxShadow = '0 0 0 3px rgba(59,78,194,0.08)' }}
                          onBlur={(e) => { e.target.style.borderColor = 'var(--color-fog)'; e.target.style.boxShadow = 'none' }}
                          aria-label="Text input for compression"
                        />
                        <div className="flex justify-between font-mono text-xs text-graphite px-0.5">
                          <span>{inputText.length.toLocaleString()} chars</span>
                          <span>{inputBytes.byteLength.toLocaleString()} bytes</span>
                        </div>
                      </div>
                    )}

                    {/* File upload */}
                    {inputMode === 'file' && (
                      <div className="flex flex-col gap-3">
                        <button
                          type="button"
                          aria-label="Upload a file — click to browse"
                          disabled={isUploading}
                          onClick={() => !isUploading && fileInputRef.current?.click()}
                          className="rounded-xl border border-dashed flex flex-col items-center justify-center gap-3 w-full transition-all duration-150"
                          style={{
                            minHeight: 148,
                            borderColor: 'var(--color-fog)',
                            background: 'transparent',
                            cursor: isUploading ? 'default' : 'pointer',
                          }}
                          onMouseEnter={(e) => {
                            if (!isUploading) {
                              e.currentTarget.style.borderColor = 'var(--color-graphite)'
                              e.currentTarget.style.background = 'var(--color-surface)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = 'var(--color-fog)'
                            e.currentTarget.style.background = 'transparent'
                          }}>
                          {isUploading ? (
                            <div className="flex flex-col items-center gap-2">
                              <SpinnerIcon />
                              <p className="font-mono text-xs text-graphite">Reading file…</p>
                            </div>
                          ) : (
                            <>
                              <UploadIcon />
                              <div className="text-center px-4">
                                <p className="text-sm font-medium text-ink">
                                  {fileName ? `${fileName} · ready` : 'Click to browse or drag a file anywhere on the page'}
                                </p>
                                <p className="text-xs text-graphite mt-1">Any text file — .txt .md .py .js .json .csv .log</p>
                              </div>
                            </>
                          )}
                          <input ref={fileInputRef} type="file" className="sr-only" onChange={handleFileUpload} aria-hidden="true" />
                        </button>

                        {uploadError && (
                          <p className="font-mono text-xs" style={{ color: '#C0392B' }}>{uploadError}</p>
                        )}
                        {!uploadError && fileName && !isUploading && (
                          <div className="flex justify-between font-mono text-xs text-graphite px-0.5">
                            <span className="truncate max-w-[60%]" title={fileName}>{fileName}</span>
                            <span>{inputBytes.byteLength.toLocaleString()} bytes</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* .cae restore */}
                    {inputMode === 'compressed' && (
                      <div className="flex flex-col gap-3">
                        {!restoredBytes && (
                          <button
                            type="button"
                            aria-label="Upload a .cae file to restore — click to browse"
                            disabled={isUploading}
                            onClick={() => !isUploading && compressedInputRef.current?.click()}
                            className="rounded-xl border border-dashed flex flex-col items-center justify-center gap-3 w-full transition-all duration-150"
                            style={{
                              minHeight: 148,
                              borderColor: 'var(--color-fog)',
                              background: 'transparent',
                              cursor: isUploading ? 'default' : 'pointer',
                            }}
                            onMouseEnter={(e) => {
                              if (!isUploading) {
                                e.currentTarget.style.borderColor = 'var(--color-graphite)'
                                e.currentTarget.style.background = 'var(--color-surface)'
                              }
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.borderColor = 'var(--color-fog)'
                              e.currentTarget.style.background = 'transparent'
                            }}>
                            {isUploading ? (
                              <div className="flex flex-col items-center gap-2">
                                <SpinnerIcon />
                                <p className="font-mono text-xs text-graphite">Restoring…</p>
                              </div>
                            ) : (
                              <>
                                <UploadIcon />
                                <div className="text-center px-4">
                                  <p className="text-sm font-medium text-ink">
                                    Click to browse or drag a .cae file anywhere on the page
                                  </p>
                                  <p className="text-xs text-graphite mt-1">CAE metadata is read and original bytes are restored exactly</p>
                                </div>
                              </>
                            )}
                            <input ref={compressedInputRef} type="file" accept=".cae" className="sr-only" onChange={handleCompressedUpload} aria-hidden="true" />
                          </button>
                        )}

                        {uploadError && (
                          <p className="font-mono text-xs" style={{ color: '#C0392B' }}>{uploadError}</p>
                        )}

                        <AnimatePresence>
                          {restoredBytes && !uploadError && (
                            <motion.div
                              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                              className="flex flex-col gap-3">
                              <div
                                className="rounded-lg px-4 py-3 flex items-center justify-between"
                                style={{ background: '#F2FBF6', border: '1px solid #BBE4CC' }}>
                                <div className="flex items-center gap-2.5">
                                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                                    <circle cx="7" cy="7" r="7" fill="#16A34A" />
                                    <path d="M4 7l2 2 4-4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                  <p className="font-mono text-xs font-medium" style={{ color: '#166534' }}>{restoreMessage}</p>
                                </div>
                                <button
                                  onClick={() => { setRestoredBytes(null); setRestoreMessage(null); setFileName(null); setUploadError(null) }}
                                  className="font-mono text-xs text-graphite hover:text-ink transition-colors duration-150 ml-4"
                                  aria-label="Upload another file">
                                  ✕
                                </button>
                              </div>
                              <button
                                onClick={() => dlBytes(restoredBytes, fileName || 'restored.txt', fileMimeType || 'application/octet-stream')}
                                className="inline-flex items-center gap-2 text-sm font-medium bg-ink text-stone px-4 py-2.5 rounded-lg hover:bg-graphite transition-colors duration-150 self-start">
                                <DownloadIcon /> Download restored file
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    {/* Sample generator */}
                    {inputMode === 'sample' && (
                      <div className="flex flex-col gap-4">
                        <div>
                          <p className="section-eyebrow mb-2">Sample type</p>
                          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Sample data type">
                            {(Object.entries(SAMPLE_TYPES) as Array<[SampleType, { label: string; description: string }]>).map(([type, info]) => (
                              <label key={type} className="flex items-start gap-3 cursor-pointer">
                                <input type="radio" name="sampleType" value={type} checked={sampleType === type} onChange={() => setSampleType(type)} className="mt-0.5" style={{ accentColor: 'var(--color-indigo)' }} />
                                <div>
                                  <span className="text-sm font-medium text-ink">{info.label}</span>
                                  <span className="text-xs text-graphite ml-2">{info.description}</span>
                                </div>
                              </label>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="section-eyebrow mb-2">Size</p>
                          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Sample size">
                            {SAMPLE_SIZES.map((s) => (
                              <button key={s} onClick={() => setSampleSize(s)}
                                className="font-mono text-xs px-3 py-1.5 rounded-md border transition-all duration-150"
                                style={{
                                  background: sampleSize === s ? 'var(--color-indigo)' : 'transparent',
                                  color: sampleSize === s ? '#fff' : 'var(--color-graphite)',
                                  borderColor: sampleSize === s ? 'var(--color-indigo)' : 'var(--color-fog)',
                                  boxShadow: sampleSize === s ? '0 0 0 2px var(--color-indigo-subtle)' : 'none',
                                }}
                                aria-pressed={sampleSize === s}>
                                {s.toLocaleString()} chars
                              </button>
                            ))}
                          </div>
                        </div>
                        <button onClick={handleGenerate}
                          className="inline-flex items-center gap-2 text-sm font-medium bg-ink text-stone px-4 py-2 rounded-lg hover:bg-graphite transition-colors duration-150 self-start">
                          <RefreshIcon /> Generate sample
                        </button>
                        {inputText && (
                          <div className="code-block text-xs overflow-hidden max-h-16">
                            {inputText.slice(0, 200)}{inputText.length > 200 ? '…' : ''}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Algorithm selector — hidden in restore mode */}
                    <AnimatePresence initial={false}>
                      {showCompressActions && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                          style={{ overflow: 'hidden' }}>
                          <div className="border-t border-fog pt-4">
                            <div className="flex items-center justify-between mb-3">
                              <p className="section-eyebrow">Algorithm</p>
                              <button
                                onClick={() => setCompareAll(!compareAll)}
                                className="font-mono text-xs transition-colors duration-150 rounded px-2 py-1"
                                style={{ color: compareAll ? 'var(--color-indigo)' : 'var(--color-graphite)', background: compareAll ? 'var(--color-indigo-subtle)' : 'transparent' }}
                                aria-pressed={compareAll}>
                                {compareAll ? '✓ Compare all' : 'Compare all'}
                              </button>
                            </div>
                            {!compareAll && (
                              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Select algorithm">
                                {algorithms.map((algo) => {
                                  const active = selectedAlgo === algo.id
                                  return (
                                    <button
                                      key={algo.id}
                                      onClick={() => setSelectedAlgo(algo.id)}
                                      className="text-xs font-medium px-3 py-1.5 rounded-md border transition-all duration-200"
                                      style={{
                                        background: active ? 'var(--color-indigo)' : 'transparent',
                                        color: active ? '#fff' : 'var(--color-graphite)',
                                        borderColor: active ? 'var(--color-indigo)' : 'var(--color-fog)',
                                        boxShadow: active ? '0 0 0 3px var(--color-indigo-subtle), 0 1px 6px rgba(59,78,194,0.18)' : 'none',
                                      }}
                                      aria-pressed={active}>
                                      {algo.displayName}
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Compress CTA — hidden in restore mode */}
                    <AnimatePresence initial={false}>
                      {showCompressActions && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                          style={{ overflow: 'hidden' }}>
                          <div className="border-t border-fog pt-4">
                            <motion.button
                              onClick={() => handleCompress()}
                              disabled={inputBytes.byteLength === 0 || isUploading}
                              whileHover={inputBytes.byteLength > 0 && !isUploading ? { scale: 1.01 } : {}}
                              whileTap={inputBytes.byteLength > 0 && !isUploading ? { scale: 0.99 } : {}}
                              transition={{ duration: 0.12 }}
                              className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium bg-ink text-stone px-6 py-3 rounded-xl transition-colors duration-150"
                              style={{
                                opacity: (inputBytes.byteLength === 0 || isUploading) ? 0.38 : 1,
                                cursor: (inputBytes.byteLength === 0 || isUploading) ? 'not-allowed' : 'pointer',
                              }}>
                              {isUploading ? 'Reading file…' : compareAll ? 'Compress with all algorithms' : `Compress with ${algoName}`}
                              {!isUploading && <ArrowRightIcon />}
                            </motion.button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── LOADING SCREEN ── */}
          {screen === 'loading' && (
            <motion.div
              key="loading"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}>
              <div className="py-10 sm:py-16 flex flex-col items-center" style={{ minHeight: '320px' }}>
                <div className="w-full max-w-xs">
                  <p className="section-eyebrow mb-5 text-center">Compressing</p>
                  <p className="font-sans font-light text-ink text-xl text-center mb-1 leading-tight">
                    {compareAll ? 'Running all algorithms' : algoName}
                  </p>
                  <p className="font-mono text-xs text-graphite text-center mb-10">via Python FastAPI engine</p>
                  <div className="flex flex-col gap-3.5" role="status" aria-label="Compression progress">
                    {activeLoadingSteps.map((step, i) => {
                      const done = i < loadingStep
                      const active = i === loadingStep
                      return (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.3, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                          className="flex items-center gap-3">
                          <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                            {done && (
                              <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.2 }}>
                                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                  <circle cx="8" cy="8" r="8" fill="var(--color-indigo)" />
                                  <path d="M5 8l2 2 4-4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </motion.div>
                            )}
                            {active && (
                              <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.85, ease: 'linear' }}>
                                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                                  <circle cx="7" cy="7" r="6" stroke="var(--color-fog)" strokeWidth="2" />
                                  <path d="M7 1a6 6 0 0 1 6 6" stroke="var(--color-indigo)" strokeWidth="2" strokeLinecap="round" />
                                </svg>
                              </motion.div>
                            )}
                            {!done && !active && (
                              <div className="w-3.5 h-3.5 rounded-full border border-fog" style={{ background: 'var(--color-surface)' }} />
                            )}
                          </div>
                          <span className="font-mono text-xs transition-colors duration-300"
                            style={{ color: done ? 'var(--color-indigo)' : active ? 'var(--color-ink)' : 'var(--color-graphite)' }}>
                            {step}
                          </span>
                        </motion.div>
                      )
                    })}
                  </div>

                  {/* Backend cold-start indicator — appears after animation finishes if backend is still pending */}
                  <AnimatePresence>
                    {backendWakingUp && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="mt-6 flex items-center gap-2.5 justify-center">
                        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }}>
                          <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                            <circle cx="7" cy="7" r="6" stroke="var(--color-fog)" strokeWidth="2" />
                            <path d="M7 1a6 6 0 0 1 6 6" stroke="var(--color-graphite)" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </motion.div>
                        <span className="font-mono text-xs text-graphite">Waking up compression engine…</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Cancel button */}
                  <div className="mt-8 flex justify-center">
                    <button
                      onClick={handleCancelCompress}
                      className="font-mono text-xs text-graphite hover:text-ink transition-colors duration-150 px-3 py-1.5 rounded-md hover:bg-surface"
                      aria-label="Cancel compression">
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </section>
  )
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function dlBytes(bytes: Uint8Array, filename: string, mimeType: string) {
  const copy = new Uint8Array(bytes.byteLength); copy.set(bytes)
  const blob = new Blob([copy.buffer as ArrayBuffer], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function SpinnerIcon() {
  return (
    <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.85, ease: 'linear' }}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="8" stroke="var(--color-fog)" strokeWidth="2" />
        <path d="M10 2a8 8 0 0 1 8 8" stroke="var(--color-indigo)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </motion.div>
  )
}

function UploadIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-graphite)" strokeWidth="1.5" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="17 8 12 3 7 8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12" y1="3" x2="12" y2="15" strokeLinecap="round" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" />
    </svg>
  )
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 3v5h-5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 21v-5h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
