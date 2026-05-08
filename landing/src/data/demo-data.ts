export interface DemoResult {
  algorithmId: string
  originalBytes: number
  compressedBytes: number
  ratio: number
  savedPercent: number
  runtimeMs: number
}

export interface DemoInput {
  label: string
  text: string
  results: DemoResult[]
}

export const SAMPLE_INPUT: DemoInput = {
  label: 'to be or not to be that is the question',
  text: 'to be or not to be that is the question',
  results: [
    {
      algorithmId: 'huffman',
      originalBytes: 40,
      compressedBytes: 22,
      ratio: 1.82,
      savedPercent: 45.0,
      runtimeMs: 0.8,
    },
    {
      algorithmId: 'shannon-fano',
      originalBytes: 40,
      compressedBytes: 23,
      ratio: 1.74,
      savedPercent: 42.5,
      runtimeMs: 0.6,
    },
    {
      algorithmId: 'arithmetic',
      originalBytes: 40,
      compressedBytes: 21,
      ratio: 1.90,
      savedPercent: 47.5,
      runtimeMs: 1.8,
    },
    {
      algorithmId: 'lzw',
      originalBytes: 40,
      compressedBytes: 32,
      ratio: 1.25,
      savedPercent: 20.0,
      runtimeMs: 0.9,
    },
    {
      algorithmId: 'rle',
      originalBytes: 40,
      compressedBytes: 54,
      ratio: 0.74,
      savedPercent: -35.0,
      runtimeMs: 0.1,
    },
    {
      algorithmId: 'pattern-sub',
      originalBytes: 40,
      compressedBytes: 34,
      ratio: 1.18,
      savedPercent: 15.0,
      runtimeMs: 0.4,
    },
    {
      algorithmId: 'simple-rep',
      originalBytes: 40,
      compressedBytes: 37,
      ratio: 1.08,
      savedPercent: 7.5,
      runtimeMs: 0.2,
    },
  ],
}

export const DUMMY_INPUT: DemoInput = {
  label: 'aabbccaabbccaabbccaabbcc',
  text: 'aabbccaabbccaabbccaabbcc',
  results: [
    {
      algorithmId: 'huffman',
      originalBytes: 24,
      compressedBytes: 15,
      ratio: 1.6,
      savedPercent: 37.5,
      runtimeMs: 0.5,
    },
    {
      algorithmId: 'shannon-fano',
      originalBytes: 24,
      compressedBytes: 15,
      ratio: 1.6,
      savedPercent: 37.5,
      runtimeMs: 0.4,
    },
    {
      algorithmId: 'arithmetic',
      originalBytes: 24,
      compressedBytes: 14,
      ratio: 1.71,
      savedPercent: 41.7,
      runtimeMs: 1.1,
    },
    {
      algorithmId: 'lzw',
      originalBytes: 24,
      compressedBytes: 10,
      ratio: 2.4,
      savedPercent: 58.3,
      runtimeMs: 0.6,
    },
    {
      algorithmId: 'rle',
      originalBytes: 24,
      compressedBytes: 12,
      ratio: 2.0,
      savedPercent: 50.0,
      runtimeMs: 0.1,
    },
    {
      algorithmId: 'pattern-sub',
      originalBytes: 24,
      compressedBytes: 9,
      ratio: 2.67,
      savedPercent: 62.5,
      runtimeMs: 0.3,
    },
    {
      algorithmId: 'simple-rep',
      originalBytes: 24,
      compressedBytes: 12,
      ratio: 2.0,
      savedPercent: 50.0,
      runtimeMs: 0.2,
    },
  ],
}

export const resultsByAlgorithm = (input: DemoInput): Record<string, DemoResult> =>
  Object.fromEntries(input.results.map((r) => [r.algorithmId, r]))
