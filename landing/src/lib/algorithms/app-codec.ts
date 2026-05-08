import type { CompressionFileInfo, CompressionResult, AlgorithmPreview } from './types'

const API_BASE = process.env.NEXT_PUBLIC_COMPRESSION_API_URL ?? 'http://127.0.0.1:8000'

// Maximum time we'll wait for the Python backend to respond.
// Set generously so cold-start containers (e.g. Railway free tier) have time to wake.
const API_TIMEOUT_MS = 30_000

// Combine two AbortSignals so aborting either one aborts the result.
function mergeSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  const ctrl = new AbortController()
  if (a.aborted || b.aborted) { ctrl.abort(); return ctrl.signal }
  const abort = () => ctrl.abort()
  a.addEventListener('abort', abort, { once: true })
  b.addEventListener('abort', abort, { once: true })
  return ctrl.signal
}

// Wraps fetch with a hard timeout and a merged external signal.
// Throws a user-readable error on timeout; re-throws AbortError for user-initiated cancel.
async function apiFetch(
  url: string,
  init: RequestInit & { signal?: AbortSignal },
): Promise<Response> {
  const timeoutCtrl = new AbortController()
  const timer = setTimeout(
    () => timeoutCtrl.abort(new DOMException('timeout', 'TimeoutError')),
    API_TIMEOUT_MS,
  )

  const signal = init.signal
    ? mergeSignals(init.signal, timeoutCtrl.signal)
    : timeoutCtrl.signal

  try {
    const res = await fetch(url, { ...init, signal })
    if (!res.ok) throw new Error(await errorMessage(res))
    return res
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      // Distinguish user-cancel (external signal) from our timeout
      if (timeoutCtrl.signal.aborted) {
        throw new Error(
          'Backend is taking longer than expected. ' +
          'Make sure the Python server is running and try again.',
        )
      }
      // Re-throw so callers can check signal.aborted
      throw err
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function compressForDownload(
  algorithmId: string,
  input: Uint8Array,
  fileInfo: CompressionFileInfo = {},
  signal?: AbortSignal,
): Promise<CompressionResult> {
  const form = new FormData()
  form.append('algorithm', algorithmId)
  form.append(
    'file',
    new Blob([toArrayBuffer(input)], { type: fileInfo.originalMimeType || 'application/octet-stream' }),
    fileInfo.originalFileName || 'input.bin',
  )
  const res = await apiFetch(`${API_BASE}/compress`, { method: 'POST', body: form, signal })
  const data = await res.json()
  return fromApiResult(data)
}

export async function decompressCae(
  containerFile: Uint8Array,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; algorithm: string; originalFileName?: string; originalMimeType?: string }> {
  const form = new FormData()
  form.append(
    'file',
    new Blob([toArrayBuffer(containerFile)], { type: 'application/vnd.compression-algorithms-explorer' }),
    'compressed.cae',
  )
  const res = await apiFetch(`${API_BASE}/decompress`, { method: 'POST', body: form, signal })
  const data = await res.json()
  return {
    bytes: base64ToBytes(data.restoredBase64),
    algorithm: data.algorithm,
    originalFileName: data.originalFileName,
    originalMimeType: data.originalMimeType,
  }
}

function fromApiResult(data: any): CompressionResult {
  const containerFile = base64ToBytes(data.containerBase64)
  const compressedPayload = base64ToBytes(data.payloadBase64)
  return {
    algorithm: data.algorithm,
    originalSize: data.originalSize,
    compressedSize: data.compressedSize,
    payloadSize: data.payloadSize,
    metadataSize: data.metadataSize,
    containerOverhead: data.containerOverhead,
    binaryEfficiency: data.binaryEfficiency,
    compressedPayload,
    containerFile,
    wasCompressed: data.wasCompressed,
    canDecompress: data.canDecompress,
    restoredPreview: data.restoredPreview,
    notes: data.notes ?? [],
    algorithmPreview: data.algorithmPreview as AlgorithmPreview | undefined,
    algorithmOutput: data.algorithmOutput as string | undefined,
    status: data.status === 'beneficial' ? 'compressed' : data.status === 'neutral' ? 'stored-original' : 'expanded',
    compressedData: data.preview,
    originalBytes: data.originalSize,
    compressedBytes: data.compressedSize,
    ratio: data.ratio,
    savedPercent: data.savedPercent,
    runtimeMs: data.runtimeMs,
  }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer as ArrayBuffer
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json()
    return data.detail || response.statusText
  } catch {
    return response.statusText
  }
}
