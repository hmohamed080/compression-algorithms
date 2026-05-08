'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, fadeIn, staggerContainer } from '@/lib/motion'

const ALGO_NAMES = [
  'Huffman Coding',
  'Shannon–Fano',
  'LZW',
  'Run-Length Encoding',
  'Arithmetic Coding',
  'Pattern Substitution',
  'Simple Repetition',
]

export default function Hero() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section
      className="relative min-h-screen flex flex-col justify-center overflow-hidden"
      style={{ background: 'var(--color-stone)' }}
      aria-label="Hero"
    >
      {/* Subtle technical grid */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(var(--color-fog) 1px, transparent 1px),
            linear-gradient(90deg, var(--color-fog) 1px, transparent 1px)
          `,
          backgroundSize: '72px 72px',
          opacity: 0.45,
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 w-full pt-20 pb-14 sm:pt-28 sm:pb-24">
        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.09)}
          initial="hidden"
          animate="visible"
          className="flex flex-col items-start gap-5 sm:gap-6 max-w-3xl"
        >
          <motion.p
            variants={shouldReduceMotion ? undefined : fadeIn(0)}
            className="section-eyebrow"
          >
            Compression Algorithms Explorer
          </motion.p>

          <motion.h1
            variants={shouldReduceMotion ? undefined : fadeUp(0.05)}
            className="font-sans font-light text-ink leading-[1.05] tracking-tight"
            style={{ fontSize: 'clamp(1.9rem, 7vw, 4.5rem)' }}
          >
            See how compression
            <br />
            algorithms transform data.
          </motion.h1>

          <motion.p
            variants={shouldReduceMotion ? undefined : fadeUp(0.1)}
            className="text-graphite text-base sm:text-lg leading-relaxed max-w-2xl"
            style={{ maxWidth: '60ch' }}
          >
            An interactive tool for testing, comparing, and understanding seven
            classic lossless compression techniques. Built in Python with a
            clean MVC architecture and a uniform algorithm API.
          </motion.p>

          <motion.div
            variants={shouldReduceMotion ? undefined : fadeUp(0.15)}
            className="flex flex-wrap gap-4 pt-2"
          >
            <a
              href="https://github.com/hmohamed080/compression-algorithms"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 bg-ink text-stone text-sm font-medium px-5 py-2.5 rounded hover:bg-graphite transition-colors duration-150"
            >
              <GitHubIcon />
              View on GitHub
            </a>
            <a
              href="#algorithms"
              className="inline-flex items-center gap-2 text-sm font-medium text-ink border border-fog px-5 py-2.5 rounded hover:border-graphite hover:bg-surface transition-all duration-150"
            >
              Explore algorithms
              <ArrowDownIcon />
            </a>
          </motion.div>

          <motion.div
            variants={shouldReduceMotion ? undefined : fadeIn(0.3)}
            className="pt-8 border-t border-fog w-full"
          >
            <p className="section-eyebrow mb-3">Implemented algorithms</p>
            <div className="flex flex-wrap gap-x-4 gap-y-2 sm:gap-x-6">
              {ALGO_NAMES.map((name, i) => (
                <span
                  key={name}
                  className="font-mono text-xs text-graphite flex items-center gap-2"
                >
                  <span className="font-mono text-fog" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {name}
                </span>
              ))}
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

function GitHubIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  )
}

function ArrowDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M8 3v10M3 9l5 4 5-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
