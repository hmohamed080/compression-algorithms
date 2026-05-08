import { describe, expect, it } from 'vitest'
import { algorithms, algorithmById } from '../index'

describe('backend algorithm contract', () => {
  it('keeps the frontend registry metadata-only', () => {
    expect(algorithms).toHaveLength(7)
    for (const algorithm of algorithms) {
      expect(algorithmById[algorithm.id]).toBe(algorithm)
      expect(algorithm.module).toMatch(/\.py$/)
      expect('compress' in algorithm).toBe(false)
    }
  })
})
