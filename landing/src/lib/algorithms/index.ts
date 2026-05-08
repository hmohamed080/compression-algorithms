import type { CompressionResult } from './types'

export type { CompressionResult } from './types'

export type AlgorithmCategory = 'Entropy Coding' | 'Dictionary' | 'Pattern'

export interface AlgorithmEntry {
  id: string
  displayName: string
  module: string
  category: AlgorithmCategory
  tagline: string
  description: string
  bestFor: string
  complexity: string
}

export const algorithms: AlgorithmEntry[] = [
  {
    id: 'huffman',
    displayName: 'Huffman Coding',
    module: 'huffman.py',
    category: 'Entropy Coding',
    tagline: 'Optimal prefix-free codes from character frequency trees.',
    description: 'Constructs a binary tree from character frequencies, assigning shorter bit codes to common characters. The resulting encoding is provably optimal for symbol-by-symbol compression.',
    bestFor: 'Text with uneven character distributions',
    complexity: 'O(n log n) build - O(n) encode',
  },
  {
    id: 'shannon-fano',
    displayName: 'Shannon-Fano',
    module: 'shannon_fano.py',
    category: 'Entropy Coding',
    tagline: 'Recursive probability splitting for prefix-free codes.',
    description: 'Divides characters into two groups of roughly equal cumulative probability, assigning bits recursively. A historical precursor to Huffman; near-optimal but not always optimal.',
    bestFor: 'Comparative study with Huffman coding',
    complexity: 'O(n log n) build - O(n) encode',
  },
  {
    id: 'arithmetic',
    displayName: 'Arithmetic Coding',
    module: 'arithmetic_coding.py',
    category: 'Entropy Coding',
    tagline: 'Encodes the entire message as a single fractional number.',
    description: 'Represents the complete input as a fractional value in [0,1) by progressively narrowing a probability interval. Theoretically closest to the Shannon entropy limit and can encode fractional bits per symbol.',
    bestFor: 'Maximum compression ratio on any input',
    complexity: 'O(n) - near-entropy limit',
  },
  {
    id: 'lzw',
    displayName: 'LZW',
    module: 'lzw.py',
    category: 'Dictionary',
    tagline: 'Dictionary compression that builds itself during encoding.',
    description: 'Replaces recurring byte sequences with numeric dictionary codes, expanding the dictionary on each unmatched sequence. The decoder reconstructs the dictionary from the stream with no metadata overhead. Powers GIF and TIFF.',
    bestFor: 'Text and data with repeating substrings',
    complexity: 'O(n) encode and decode',
  },
  {
    id: 'rle',
    displayName: 'Run-Length Encoding',
    module: 'rle.py',
    category: 'Pattern',
    tagline: 'Replaces consecutive identical characters with count pairs.',
    description: 'Transforms runs of repeated characters into count-byte pairs. Maximally efficient on uniform data. Will expand data with no consecutive runs, demonstrating a fundamental compression tradeoff.',
    bestFor: 'Binary images, scan data, repetitive sequences',
    complexity: 'O(n) - fastest in the set',
  },
  {
    id: 'pattern-sub',
    displayName: 'Pattern Substitution',
    module: 'pattern_substitution.py',
    category: 'Pattern',
    tagline: 'Builds an explicit substitution table for recurring substrings.',
    description: 'Scans for recurring substrings and replaces each with a compact token. A substitution table is prepended to the output. Effective when phrases or byte patterns repeat across the input.',
    bestFor: 'Structured text, source code, protocol data',
    complexity: 'O(n^2) scan - O(n) substitution',
  },
  {
    id: 'simple-rep',
    displayName: 'Simple Repetition',
    module: 'simple_repetition.py',
    category: 'Pattern',
    tagline: 'Foundational repetition encoding as an educational baseline.',
    description: 'Identifies repeated character sequences and encodes them with a frequency-based notation. Designed as a pedagogical starting point that makes repetition-based compression mechanics transparent.',
    bestFor: 'Understanding compression fundamentals',
    complexity: 'O(n^2) pattern scan',
  },
]

export const algorithmById = Object.fromEntries(algorithms.map((a) => [a.id, a]))
