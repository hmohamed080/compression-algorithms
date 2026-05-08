import type { CompressionResult, AlgorithmPreview } from './algorithms/types'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ResultSession {
  results: Record<string, SerializedResult>
  inputText: string
  selectedAlgo: string
  compareAll: boolean
  fileName: string | null
  fileMimeType: string | null
  timestamp: number
}

export interface SerializedResult {
  algorithm?: string
  originalSize?: number
  compressedSize?: number
  payloadSize?: number
  metadataSize?: number
  containerOverhead?: number
  binaryEfficiency?: number
  wasCompressed?: boolean
  canDecompress?: boolean
  restoredPreview?: string
  notes?: string[]
  algorithmPreview?: AlgorithmPreview
  algorithmOutput?: string
  status?: 'compressed' | 'stored-original' | 'expanded'
  compressedData: string
  originalBytes: number
  compressedBytes: number
  ratio: number
  savedPercent: number
  runtimeMs: number
  error?: string
  containerBase64?: string
}

const SESSION_KEY = 'cae_result_session'

// ── Binary helpers ────────────────────────────────────────────────────────────

function uint8ToBase64(arr: Uint8Array): string {
  const CHUNK = 8192
  let binary = ''
  for (let i = 0; i < arr.length; i += CHUNK) {
    binary += String.fromCharCode(...arr.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// ── Save / Load ───────────────────────────────────────────────────────────────

export function saveResultSession(
  results: Record<string, CompressionResult>,
  inputText: string,
  selectedAlgo: string,
  compareAll: boolean,
  fileName: string | null,
  fileMimeType: string | null,
): void {
  const serialized: Record<string, SerializedResult> = {}
  for (const [id, r] of Object.entries(results)) {
    const { containerFile, compressedPayload: _cp, ...rest } = r
    serialized[id] = {
      ...rest,
      containerBase64: containerFile ? uint8ToBase64(containerFile) : undefined,
    }
  }
  const session: ResultSession = {
    results: serialized,
    inputText,
    selectedAlgo,
    compareAll,
    fileName,
    fileMimeType,
    timestamp: Date.now(),
  }
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // Storage may be full; silently ignore
  }
}

export function loadResultSession(): ResultSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as ResultSession
  } catch {
    return null
  }
}

export function hydrateResults(session: ResultSession): Record<string, CompressionResult> {
  const hydrated: Record<string, CompressionResult> = {}
  for (const [id, r] of Object.entries(session.results)) {
    hydrated[id] = {
      ...r,
      containerFile: r.containerBase64 ? base64ToUint8(r.containerBase64) : undefined,
    } as CompressionResult
  }
  return hydrated
}
