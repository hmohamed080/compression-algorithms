'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

const layers = [
  {
    label: 'Presentation',
    file: 'gui.py',
    role: 'Tkinter interface',
    items: [
      'Text input and file upload',
      'Algorithm dropdown selector',
      'Before / after metrics display',
      'Zero compression logic',
    ],
  },
  {
    label: 'Logic',
    file: 'algorithms/',
    role: 'Compression engine',
    items: [
      'huffman.py',
      'shannon_fano.py',
      'lzw.py',
      'rle.py',
      'arithmetic_coding.py',
      'pattern_substitution.py',
      'simple_repetition.py',
    ],
  },
  {
    label: 'Tests',
    file: 'tests/',
    role: 'Verification layer',
    items: [
      'test_algoritms.py',
      'Edge cases: empty, single char, uniform',
      'Output tuple contract enforcement',
      'Size unit consistency checks',
    ],
  },
]

const CONTRACT = `def algorithm_name(data: str) -> tuple:
    # Returns: (compressed_data, original_size, compressed_size)
    ...`

export default function Architecture() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section
      id="architecture"
      className="py-14 sm:py-24"
      style={{ background: 'var(--color-surface)' }}
      aria-labelledby="architecture-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.05)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          className="mb-8 sm:mb-14"
        >
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp()} className="section-eyebrow mb-4">
            Architecture
          </motion.p>
          <motion.h2
            variants={shouldReduceMotion ? undefined : fadeUp(0.04)}
            id="architecture-heading"
            className="font-sans font-light text-ink leading-tight mb-3"
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}
          >
            Clean separation. Real constraints.
          </motion.h2>
          <motion.p
            variants={shouldReduceMotion ? undefined : fadeUp(0.06)}
            className="text-graphite leading-relaxed"
            style={{ maxWidth: '60ch' }}
          >
            Strict MVC architecture enforced at the file level. The GUI imports
            algorithms but contains no compression logic. Each algorithm module
            is independently developed and independently testable.
          </motion.p>
        </motion.div>

        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.07)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          className="grid md:grid-cols-3 gap-px rounded-lg overflow-hidden border border-fog mb-8 sm:mb-12"
          style={{ background: 'var(--color-fog)' }}
          role="list"
          aria-label="Architecture layers"
        >
          {layers.map((layer, i) => (
            <motion.div
              key={layer.label}
              variants={shouldReduceMotion ? undefined : fadeUp()}
              role="listitem"
              className="p-6 flex flex-col gap-4"
              style={{ background: 'var(--color-stone)' }}
            >
              <div>
                <p className="section-eyebrow mb-1">{layer.label} layer</p>
                <p className="font-mono text-sm font-medium text-ink">{layer.file}</p>
                <p className="text-xs text-graphite mt-0.5">{layer.role}</p>
              </div>
              <ul className="flex flex-col gap-1.5" aria-label={`${layer.label} layer contents`}>
                {layer.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-graphite">
                    <span
                      className="mt-1.5 flex-shrink-0 w-1 h-1 rounded-full"
                      style={{ background: i === 0 ? 'var(--color-graphite)' : i === 1 ? 'var(--color-indigo)' : 'var(--color-fog)' }}
                      aria-hidden="true"
                    />
                    <span className={i === 1 ? 'font-mono' : ''}>{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.06)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          className="grid md:grid-cols-2 gap-8 md:gap-12"
        >
          <motion.div variants={shouldReduceMotion ? undefined : fadeUp()}>
            <p className="section-eyebrow mb-4">API contract</p>
            <pre className="code-block text-sm">
              <code>{CONTRACT}</code>
            </pre>
            <p className="text-xs text-graphite mt-3 leading-relaxed">
              Every algorithm in the codebase implements this exact signature.
              The GUI calls each through the same strategy pattern with no
              algorithm-specific branching.
            </p>
          </motion.div>

          <motion.div variants={shouldReduceMotion ? undefined : fadeUp(0.05)} className="flex flex-col gap-6">
            <div>
              <p className="section-eyebrow mb-3">Design decisions</p>
              <ul className="flex flex-col gap-4">
                {[
                  {
                    title: 'Strategy pattern for algorithm dispatch',
                    desc: 'ALGORITHM_MAP dict maps dropdown labels to function references. No if/elif chains; adding an algorithm is one dict entry.',
                  },
                  {
                    title: 'Size units enforced at the contract level',
                    desc: 'The tuple\'s second and third values must be in the same unit across all algorithms. Mixing breaks the metrics display.',
                  },
                  {
                    title: 'Edge cases tested before the happy path',
                    desc: 'Empty string, single character, and all-identical characters are covered in the test suite before general case testing.',
                  },
                ].map((item) => (
                  <li key={item.title} className="flex gap-3">
                    <span className="mt-1 flex-shrink-0 w-1 h-1 rounded-full bg-indigo" style={{ marginTop: '7px' }} aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-ink leading-snug">{item.title}</p>
                      <p className="text-xs text-graphite mt-1 leading-relaxed">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
