export type AlgorithmCategory = 'Entropy Coding' | 'Dictionary' | 'Pattern'

export interface Algorithm {
  id: string
  displayName: string
  module: string
  category: AlgorithmCategory
  tagline: string
  description: string
  bestFor: string
  complexity: string
}

export const algorithms: Algorithm[] = [
  {
    id: 'huffman',
    displayName: 'Huffman Coding',
    module: 'huffman.py',
    category: 'Entropy Coding',
    tagline: 'Optimal prefix-free codes from character frequency trees.',
    description:
      'Constructs a binary tree from character frequencies, assigning shorter bit codes to common characters and longer codes to rare ones. The resulting prefix-free encoding is provably optimal for symbol-by-symbol compression and approaches the theoretical entropy lower bound.',
    bestFor: 'Text and data with uneven character distributions',
    complexity: 'O(n log n) build, O(n) encode',
  },
  {
    id: 'shannon-fano',
    displayName: 'Shannon–Fano',
    module: 'shannon_fano.py',
    category: 'Entropy Coding',
    tagline: 'Recursive probability splitting for prefix-free codes.',
    description:
      'Divides characters into two groups of roughly equal cumulative probability, assigning a bit to each split recursively. A historical precursor to Huffman coding, Shannon–Fano produces near-optimal but not always optimal prefix-free codes. Useful as a direct algorithmic contrast to Huffman.',
    bestFor: 'Comparative study with Huffman coding',
    complexity: 'O(n log n) build, O(n) encode',
  },
  {
    id: 'arithmetic',
    displayName: 'Arithmetic Coding',
    module: 'arithmetic_coding.py',
    category: 'Entropy Coding',
    tagline: 'Encodes the entire message as a single fractional number.',
    description:
      'Represents the complete input as a single fractional value in [0, 1) by progressively narrowing an interval based on symbol probabilities. Unlike prefix codes, it can encode fractional bits per symbol, making it the closest practical method to the Shannon entropy limit. More computationally intensive than tree-based methods.',
    bestFor: 'Maximum compression ratio on any input',
    complexity: 'O(n) with arbitrary precision arithmetic',
  },
  {
    id: 'lzw',
    displayName: 'LZW',
    module: 'lzw.py',
    category: 'Dictionary',
    tagline: 'Dictionary compression that builds itself during encoding.',
    description:
      'Scans the input and replaces recurring byte sequences with numeric dictionary codes, expanding the dictionary on every unmatched sequence. The dictionary is implicit — the decoder reconstructs it from the output stream alone, requiring no metadata overhead. Powers GIF and TIFF file formats.',
    bestFor: 'Text and data with repeating substrings',
    complexity: 'O(n) encode and decode',
  },
  {
    id: 'rle',
    displayName: 'Run-Length Encoding',
    module: 'rle.py',
    category: 'Pattern',
    tagline: 'Replaces consecutive identical characters with count pairs.',
    description:
      'Transforms runs of repeated characters into a count–character pair: "AAAA" becomes "4A". Maximally efficient on uniform or binary data — monochrome images, scan output, bitmap sequences — and will expand data that has no consecutive runs, revealing a fundamental tradeoff in compression algorithm design.',
    bestFor: 'Uniform data: binary images, scan data, repetitive sequences',
    complexity: 'O(n) — fastest algorithm in the set',
  },
  {
    id: 'pattern-sub',
    displayName: 'Pattern Substitution',
    module: 'pattern_substitution.py',
    category: 'Pattern',
    tagline: 'Builds an explicit substitution table for recurring substrings.',
    description:
      'Scans the input for recurring substrings above a minimum length and replaces each occurrence with a compact token. A substitution table is prepended to the output, encoding the full mapping. Effective when the same phrases, identifiers, or byte patterns repeat across the input at specific offsets.',
    bestFor: 'Structured text, source code, protocol data with repeated phrases',
    complexity: 'O(n²) scan, O(n) substitution',
  },
  {
    id: 'simple-rep',
    displayName: 'Simple Repetition',
    module: 'simple_repetition.py',
    category: 'Pattern',
    tagline: 'Foundational repetition encoding as an educational baseline.',
    description:
      'Identifies repeated character sequences and represents them with a frequency-based notation. Designed as a pedagogical starting point that makes the mechanics of repetition-based compression transparent before advancing to more sophisticated methods. Its output directly exposes the relationship between input structure and compression gain.',
    bestFor: 'Understanding the fundamentals of repetition-based compression',
    complexity: 'O(n) — minimal overhead, maximum transparency',
  },
]

export const algorithmById = Object.fromEntries(algorithms.map((a) => [a.id, a]))
