import type { Variants } from 'framer-motion'

export const fadeUp = (delay = 0): Variants => ({
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1], delay },
  },
})

export const fadeIn = (delay = 0): Variants => ({
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1], delay },
  },
})

export const staggerContainer = (staggerChildren = 0.06): Variants => ({
  hidden: {},
  visible: { transition: { staggerChildren } },
})

export const VIEWPORT = { once: true, margin: '-80px' }
