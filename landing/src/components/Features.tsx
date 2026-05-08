'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

const features = [
  {
    title: '7 lossless algorithms implemented from scratch',
    desc: 'Huffman, Shannon-Fano, Arithmetic Coding, LZW, RLE, Pattern Substitution, and Simple Repetition — each a self-contained module with no shared state.',
  },
  {
    title: 'Uniform API contract across all algorithms',
    desc: 'Every algorithm takes a raw string and returns an identical 3-tuple: compressed data, original size, compressed size. One calling convention, zero exceptions.',
  },
  {
    title: 'Real-time metrics: ratio, size delta, runtime',
    desc: 'The GUI surfaces compression ratio, original bytes, compressed bytes, and execution time for every algorithm on every run.',
  },
  {
    title: 'File upload and live algorithm comparison',
    desc: 'Paste text directly or upload a text file. Switch algorithms in the dropdown and see metrics update without re-entering input.',
  },
  {
    title: 'Strategy pattern — no if/elif chains',
    desc: 'ALGORITHM_MAP dispatches to function references. Adding an algorithm means adding one dict entry. The GUI never branches on algorithm name.',
  },
  {
    title: 'Comprehensive test suite per algorithm',
    desc: 'Edge cases first: empty string, single character, all-identical characters. Then the general case. All algorithms tested against the same contract.',
  },
  {
    title: 'Pure Python — zero external dependencies',
    desc: 'Standard library only: no numpy, no Cython, no C extensions. The complete project runs with a bare Python 3 install.',
  },
]

export default function Features() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section
      id="features"
      className="py-14 sm:py-24"
      style={{ background: 'var(--color-surface)' }}
      aria-labelledby="features-heading"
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
            Capabilities
          </motion.p>
          <motion.h2
            variants={shouldReduceMotion ? undefined : fadeUp(0.04)}
            id="features-heading"
            className="font-sans font-light text-ink leading-tight"
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}
          >
            What the project demonstrates.
          </motion.h2>
        </motion.div>

        <motion.ul
          variants={shouldReduceMotion ? undefined : staggerContainer(0.055)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          aria-label="Project capabilities"
        >
          {features.map((feature, i) => (
            <motion.li
              key={feature.title}
              variants={shouldReduceMotion ? undefined : fadeUp()}
            >
              <div className="grid py-6 gap-4 items-start" style={{ gridTemplateColumns: '2.5rem 1fr' }}>
                <span
                  className="font-mono tabular-nums pt-0.5"
                  style={{ fontSize: '0.65rem', color: 'var(--color-fog)' }}
                  aria-hidden="true"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <p className="font-medium text-ink text-sm leading-snug mb-1">{feature.title}</p>
                  <p className="text-sm text-graphite leading-relaxed" style={{ maxWidth: '64ch' }}>
                    {feature.desc}
                  </p>
                </div>
              </div>
              {i < features.length - 1 && <hr className="divider" />}
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  )
}
