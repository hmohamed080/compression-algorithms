export type SampleType = 'repeated' | 'pattern' | 'numbers' | 'random' | 'mixed'

export const SAMPLE_TYPES: Record<SampleType, { label: string; description: string }> = {
  repeated: { label: 'Repeated text', description: 'Same phrase repeated — great for RLE and LZW' },
  pattern: { label: 'Pattern-based', description: 'Short cycling pattern — good for most algorithms' },
  numbers: { label: 'Numeric sequence', description: 'Digit sequences — tests entropy algorithms' },
  random: { label: 'Random text', description: 'Low-redundancy input — shows algorithm limits' },
  mixed: { label: 'Mixed content', description: 'Repeated block + random tail — real-world approximation' },
}

export const SAMPLE_SIZES = [100, 500, 1_000, 5_000] as const
export type SampleSize = typeof SAMPLE_SIZES[number]

const PHRASES = [
  'the quick brown fox jumps over the lazy dog ',
  'compression algorithms transform data efficiently ',
  'to be or not to be that is the question ',
]

const PATTERN_UNITS = ['abcabc', 'xyzxyz', '123123', 'hello world ']

function rng(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff }
}

export function generateSample(type: SampleType, size: SampleSize): string {
  const rand = rng(Date.now() & 0xffff)

  switch (type) {
    case 'repeated': {
      const phrase = PHRASES[Math.floor(rand() * PHRASES.length)]
      return phrase.repeat(Math.ceil(size / phrase.length)).slice(0, size)
    }
    case 'pattern': {
      const unit = PATTERN_UNITS[Math.floor(rand() * PATTERN_UNITS.length)]
      return unit.repeat(Math.ceil(size / unit.length)).slice(0, size)
    }
    case 'numbers': {
      const digits = Array.from({ length: size }, () => String(Math.floor(rand() * 10))).join('')
      return digits
    }
    case 'random': {
      const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?'
      return Array.from({ length: size }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('')
    }
    case 'mixed': {
      const half = Math.floor(size / 2)
      const phrase = PHRASES[0]
      const repeated = phrase.repeat(Math.ceil(half / phrase.length)).slice(0, half)
      const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789 '
      const random = Array.from({ length: size - half }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('')
      return repeated + random
    }
  }
}
