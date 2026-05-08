// Structured per-algorithm educational data returned by the backend
export type RleRun = { symbol: string; count: number }
export type RleCommand = { run: number; command: string }
export type PrefixCodeEntry = { symbol: string; freq: number; code: string }
export type PrefixEncodingStep = { symbol: string; code: string }
export type PrefixPartitionGroup = {
  depth: number
  prefix: string
  left: { bit: string; weight: number; symbols: string[] }
  right: { bit: string; weight: number; symbols: string[] }
}
export type PrefixTreePath = { symbol: string; path: string[]; code: string }
export type ArithmeticSymbol = { symbol: string; freq: number; prob: number; rangeLow: number; rangeHigh: number }
export type ArithmeticIntervalStep = { symbol: string; low: number; high: number; width: number }
export type PatternEntry = { token: string; pattern: string; bytes: number }
export type LzwDictEntry = { code: number; entry: string; triggeredBy: string }
export type LzwCodeGrowth = { step: number; emittedCode: number; addedCode: number | null; dictionarySize: number }

export type RleAlgorithmPreview = { type: 'rle' | 'simple-rep'; runs: RleRun[]; commands?: RleCommand[]; totalRuns: number; payloadBytes: number }
export type PrefixAlgorithmPreview = {
  type: 'prefix'; algorithmName: string
  codeTable: PrefixCodeEntry[]; encodingSteps?: PrefixEncodingStep[]
  partitionGroups?: PrefixPartitionGroup[]; treePreview?: PrefixTreePath[]
  bitstreamPreview: string; totalBits: number; payloadBytes: number; symbolCount: number; averageBitsPerSymbol?: number
}
export type ArithmeticAlgorithmPreview = {
  type: 'arithmetic'; symbolTable: ArithmeticSymbol[]
  intervalSteps?: ArithmeticIntervalStep[]
  finalInterval?: ArithmeticIntervalStep | { low: number; high: number; width: number }
  bitstreamPreview: string; packedPayloadPreview?: string; totalBits: number; bitsPerSymbol: number; payloadBytes: number
}
export type LzwAlgorithmPreview = {
  type: 'lzw'; codes: number[]; codeLabels?: string[]
  totalCodes: number; payloadBytes: number; dictionaryStartCode: number
  dictionaryAdditions?: LzwDictEntry[]; codeGrowth?: LzwCodeGrowth[]; finalDictSize?: number
}
export type PatternAlgorithmPreview = {
  type: 'pattern-sub'; beneficial: boolean; patterns: PatternEntry[]; replacementDictionary?: PatternEntry[]
  encodedPreview: string; transformedOutput?: string; payloadBytes: number
}
export type AlgorithmPreview = RleAlgorithmPreview | PrefixAlgorithmPreview | ArithmeticAlgorithmPreview | LzwAlgorithmPreview | PatternAlgorithmPreview

export interface CompressionResult {
  algorithm?: string
  originalSize?: number
  compressedSize?: number
  payloadSize?: number
  metadataSize?: number
  containerOverhead?: number
  binaryEfficiency?: number
  compressedPayload?: Uint8Array
  containerFile?: Uint8Array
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
  compressedSizeLabel?: string
  compressedSizeSub?: string
  resultNote?: string
  sizeKind?: 'stored-bytes' | 'estimated-theoretical-bits'
  ratio: number
  savedPercent: number
  runtimeMs: number
  error?: string
}

export type AlgorithmFn = (data: string) => CompressionResult
export type ByteAlgorithmFn = (input: Uint8Array, fileInfo?: CompressionFileInfo) => CompressionResult

export interface CompressionFileInfo {
  originalFileName?: string
  originalMimeType?: string
}

export function makeResult(
  data: string,
  compressedData: string,
  compressedBytes: number,
  runtimeMs: number,
  meta: Partial<CompressionResult> = {},
): CompressionResult {
  const originalBytes = new TextEncoder().encode(data).length
  const cBytes = originalBytes === 0 ? 0 : Math.max(compressedBytes, 1)
  const ratio = originalBytes === 0 || cBytes === 0 ? 1 : Math.round((originalBytes / cBytes) * 100) / 100
  const savedPercent = originalBytes === 0 ? 0 : Math.round(((originalBytes - cBytes) / originalBytes) * 1000) / 10
  return {
    compressedData,
    originalBytes,
    compressedBytes: cBytes,
    ratio,
    savedPercent,
    runtimeMs: Math.round(runtimeMs * 100) / 100,
    originalSize: originalBytes,
    compressedSize: cBytes,
    ...meta,
  }
}

export function makeError(data: string, message: string): CompressionResult {
  const originalBytes = new TextEncoder().encode(data).length
  return { compressedData: '', originalBytes, compressedBytes: originalBytes, ratio: 1, savedPercent: 0, runtimeMs: 0, error: message }
}
