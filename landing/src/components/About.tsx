'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

export default function About() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section
      id="about"
      className="py-14 sm:py-24"
      style={{ background: 'var(--color-surface)' }}
      aria-labelledby="about-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.07)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          className="max-w-2xl"
        >
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp()} className="section-eyebrow mb-6">
            About
          </motion.p>

          <motion.h2
            variants={shouldReduceMotion ? undefined : fadeUp(0.04)}
            id="about-heading"
            className="font-sans font-light text-ink leading-tight mb-6"
            style={{ fontSize: 'clamp(1.5rem, 3vw, 2.2rem)' }}
          >
            Built to make algorithmic tradeoffs visible.
          </motion.h2>

          <motion.div
            variants={shouldReduceMotion ? undefined : fadeUp(0.06)}
            className="flex flex-col gap-4 text-base text-graphite leading-relaxed"
            style={{ maxWidth: '58ch' }}
          >
            <p>
              This project exists because reading about compression is different
              from watching it run. I built it to make the differences between
              algorithms concrete: same input, same interface, different
              outcomes. You can see Arithmetic Coding outperform Huffman by a
              small margin and watch RLE expand the same string both compress.
            </p>
            <p>
              It demonstrates systems thinking — strict layer separation,
              enforced API contracts, and a strategy-pattern dispatch that makes
              adding the eighth algorithm a one-line change. It also demonstrates
              that performance and clean architecture are not competing goals.
            </p>
          </motion.div>

          <motion.div
            variants={shouldReduceMotion ? undefined : fadeUp(0.09)}
            className="mt-8 pt-8 border-t border-fog"
          >
            <p className="section-eyebrow mb-4">Technical areas</p>
            <div className="flex flex-wrap gap-2">
              {[
                'Algorithms',
                'Systems thinking',
                'Performance analysis',
                'UX design',
                'Clean architecture',
                'Python',
                'Test-driven development',
              ].map((tag) => (
                <span
                  key={tag}
                  className="category-chip"
                  style={{ fontSize: '0.7rem', padding: '3px 10px' }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </motion.div>

          <motion.div
            variants={shouldReduceMotion ? undefined : fadeUp(0.11)}
            className="mt-8 flex flex-wrap gap-4"
          >
            <a
              href="https://github.com/hmohamed080"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-ink border border-fog px-4 py-2.5 rounded hover:border-graphite hover:bg-stone transition-all duration-150"
            >
              <GitHubIcon />
              GitHub Profile
            </a>
            <a
              href="YOUR_PORTFOLIO_URL"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-ink border border-fog px-4 py-2.5 rounded hover:border-graphite hover:bg-stone transition-all duration-150"
            >
              <PortfolioIcon />
              Portfolio
            </a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

function GitHubIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  )
}

function PortfolioIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="15 3 21 3 21 9" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="10" y1="14" x2="21" y2="3" strokeLinecap="round" />
    </svg>
  )
}
