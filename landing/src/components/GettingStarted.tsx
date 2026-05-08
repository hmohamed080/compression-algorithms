'use client'

import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

const steps = [
  {
    label: '01 — Clone the repository',
    code: `git clone https://github.com/hmohamed080/compression-algorithms.git
cd compression-algorithms`,
  },
  {
    label: '02 — Run the landing page demo',
    code: `cd landing
npm install
npm run dev
# → Open http://localhost:3000`,
  },
  {
    label: '03 — Use the demo',
    code: `# 1. Enter text: type or paste any text into the input area
# 2. Upload a file: drop any .txt / .py / .json / .md file
# 3. Generate sample: choose a type (repeated, pattern, numbers…)
#    and a size, then click Generate
# 4. Select an algorithm or toggle "Compare all"
# 5. Results update instantly — no page reload needed`,
  },
  {
    label: '04 — Run the Python GUI',
    code: `# From the project root (requires Python 3.8+ with Tkinter)
python gui.py`,
  },
  {
    label: '05 — Run the test suite',
    code: `# Install pytest once
pip install pytest

# Run all tests
python -m pytest tests/

# Run with verbose output
python -m pytest tests/test_algoritms.py -v`,
  },
]

export default function GettingStarted() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section id="getting-started" className="py-14 sm:py-24" style={{ background: 'var(--color-stone)' }} aria-labelledby="getting-started-heading">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div variants={shouldReduceMotion ? undefined : staggerContainer(0.05)} initial="hidden" whileInView="visible" viewport={VIEWPORT} className="mb-8 sm:mb-14">
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp()} className="section-eyebrow mb-4">Get started</motion.p>
          <motion.h2 variants={shouldReduceMotion ? undefined : fadeUp(0.04)} id="getting-started-heading" className="font-sans font-light text-ink leading-tight mb-3" style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}>
            Up and running in five steps.
          </motion.h2>
          <motion.p variants={shouldReduceMotion ? undefined : fadeUp(0.06)} className="text-graphite leading-relaxed" style={{ maxWidth: '56ch' }}>
            The web demo runs entirely in the browser — no backend required. The Python GUI runs locally with no external dependencies beyond the standard library.
          </motion.p>
        </motion.div>

        <motion.div variants={shouldReduceMotion ? undefined : staggerContainer(0.07)} initial="hidden" whileInView="visible" viewport={VIEWPORT} className="flex flex-col gap-6">
          {steps.map((step) => (
            <motion.div key={step.label} variants={shouldReduceMotion ? undefined : fadeUp()} className="flex flex-col sm:grid gap-2 sm:gap-4" style={{ gridTemplateColumns: '14rem 1fr' }}>
              <p className="font-mono pt-3.5" style={{ fontSize: '0.65rem', color: 'var(--color-graphite)', letterSpacing: '0.06em' }}>
                {step.label}
              </p>
              <CodeBlock code={step.code} />
            </motion.div>
          ))}
        </motion.div>

        <motion.div variants={shouldReduceMotion ? undefined : fadeUp(0.1)} initial="hidden" whileInView="visible" viewport={VIEWPORT} className="mt-12 p-5 rounded-lg border border-fog" style={{ background: 'var(--color-surface)' }}>
          <p className="section-eyebrow mb-3">Requirements</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <p className="font-mono text-xs font-medium text-ink mb-2">Web demo</p>
              {['Node.js 18+', 'npm 9+', 'Any modern browser'].map((r) => (
                <div key={r} className="flex items-center gap-2 mb-1">
                  <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: 'var(--color-indigo)' }} aria-hidden="true" />
                  <span className="font-mono text-xs text-graphite">{r}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="font-mono text-xs font-medium text-ink mb-2">Python GUI</p>
              {['Python 3.8+', 'Tkinter (bundled with Python)', 'pytest (for tests only)'].map((r) => (
                <div key={r} className="flex items-center gap-2 mb-1">
                  <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: 'var(--color-graphite)' }} aria-hidden="true" />
                  <span className="font-mono text-xs text-graphite">{r}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }
  return (
    <div className="relative group">
      <pre className="code-block text-xs overflow-x-auto"><code>{code}</code></pre>
      <button onClick={handleCopy} className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-150 font-mono text-graphite hover:text-ink" style={{ fontSize: '0.65rem', letterSpacing: '0.06em' }} aria-label="Copy code">
        {copied ? 'COPIED' : 'COPY'}
      </button>
    </div>
  )
}
