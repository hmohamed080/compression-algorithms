'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, VIEWPORT } from '@/lib/motion'

export default function Footer() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <footer style={{ background: 'var(--color-ink)' }} aria-label="Site footer">
      {/* Closing GitHub CTA */}
      <div
        className="border-b py-12 px-4 sm:py-16 sm:px-6"
        style={{ borderColor: 'rgba(220,220,228,0.12)' }}
      >
        <motion.div
          variants={shouldReduceMotion ? undefined : fadeUp()}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
        >
          <div>
            <p
              className="font-sans font-light leading-tight mb-2"
              style={{ fontSize: 'clamp(1.3rem, 2.5vw, 1.8rem)', color: 'var(--color-stone)' }}
            >
              Explore the codebase.
            </p>
            <p className="text-sm" style={{ color: 'var(--color-graphite)' }}>
              Architecture docs, algorithm implementations, and the full test suite.
            </p>
          </div>
          <a
            href="https://github.com/hmohamed080/compression-algorithms"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 text-sm font-medium px-5 py-2.5 rounded transition-colors duration-150 flex-shrink-0"
            style={{
              background: 'var(--color-stone)',
              color: 'var(--color-ink)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--color-fog)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--color-stone)'
            }}
          >
            <GitHubIcon />
            View on GitHub
          </a>
        </motion.div>
      </div>

      {/* Footer links */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <span
          className="font-mono text-xs"
          style={{ color: 'rgba(100,100,122,0.7)', letterSpacing: '0.08em' }}
        >
          COMPRESSION ALGORITHMS EXPLORER
        </span>

        <div className="flex items-center gap-6">
          <a
            href="https://github.com/hmohamed080/compression-algorithms"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs transition-colors duration-150"
            style={{ color: 'var(--color-graphite)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-stone)' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--color-graphite)' }}
          >
            GitHub
          </a>
          <a
            href="YOUR_PORTFOLIO_URL"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs transition-colors duration-150"
            style={{ color: 'var(--color-graphite)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-stone)' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--color-graphite)' }}
          >
            Portfolio
          </a>
          <span
            className="font-mono text-xs"
            style={{ color: 'rgba(100,100,122,0.5)' }}
          >
            © 2026
          </span>
        </div>
      </div>
    </footer>
  )
}

function GitHubIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  )
}
