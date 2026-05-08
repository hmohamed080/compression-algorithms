'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { algorithms } from '@/lib/algorithms/index'
import { fadeUp, staggerContainer, VIEWPORT } from '@/lib/motion'

export default function AlgorithmShowcase() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <section
      id="algorithms"
      className="py-14 sm:py-24"
      style={{ background: 'var(--color-surface)' }}
      aria-labelledby="algorithms-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.04)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
        >
          <motion.p
            variants={shouldReduceMotion ? undefined : fadeUp()}
            className="section-eyebrow mb-4"
          >
            Algorithms
          </motion.p>
          <motion.h2
            variants={shouldReduceMotion ? undefined : fadeUp(0.04)}
            id="algorithms-heading"
            className="font-sans font-light text-ink leading-tight mb-3"
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}
          >
            Seven algorithms. One interface.
          </motion.h2>
          <motion.p
            variants={shouldReduceMotion ? undefined : fadeUp(0.06)}
            className="text-graphite leading-relaxed mb-8 sm:mb-14"
            style={{ maxWidth: '56ch' }}
          >
            Each algorithm is independently implemented behind an identical API
            contract: string in, 3-tuple out. The same input runs through all
            seven with no changes to the calling code.
          </motion.p>
        </motion.div>

        <motion.div
          variants={shouldReduceMotion ? undefined : staggerContainer(0.055)}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT}
          role="list"
          aria-label="Compression algorithms"
        >
          {algorithms.map((algo, i) => (
            <motion.div
              key={algo.id}
              variants={shouldReduceMotion ? undefined : fadeUp()}
              role="listitem"
              className="group"
            >
              <div
                className="flex flex-col sm:grid items-start py-6 gap-3 sm:gap-4 cursor-default transition-colors duration-150 rounded-sm px-2 -mx-2"
                style={{
                  gridTemplateColumns: '2.5rem 1fr auto',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--color-indigo-subtle)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                }}
              >
                <span
                  className="font-mono text-xs tabular-nums pt-0.5"
                  style={{ color: 'var(--color-fog)' }}
                  aria-hidden="true"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-3 mb-1">
                    <h3 className="font-sans font-medium text-base text-ink">
                      {algo.displayName}
                    </h3>
                    <span className="font-mono text-graphite" style={{ fontSize: '0.7rem' }}>
                      {algo.module}
                    </span>
                  </div>
                  <p className="text-sm text-graphite leading-relaxed" style={{ maxWidth: '62ch' }}>
                    {algo.description}
                  </p>
                  <p className="text-xs text-graphite mt-2 font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    Best for: {algo.bestFor}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2 pt-0.5">
                  <span
                    className={`category-chip ${
                      algo.category === 'Entropy Coding' ? 'category-chip--entropy' : ''
                    }`}
                  >
                    {algo.category}
                  </span>
                  <span className="font-mono text-graphite opacity-0 group-hover:opacity-100 transition-opacity duration-200 text-right" style={{ fontSize: '0.65rem' }}>
                    {algo.complexity}
                  </span>
                </div>
              </div>
              {i < algorithms.length - 1 && <hr className="divider" />}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
