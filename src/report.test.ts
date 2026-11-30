import { describe, expect, it } from 'vitest'
import { problemDetails, REPORT_URL } from './report'

describe('problem reports', () => {
  it('opens the bug form without carrying any details in the address', () => {
    expect([...new URL(REPORT_URL).searchParams.keys()]).toEqual(['template'])
  })

  it('lists the details to copy, with the version, and keeps them short', () => {
    const text = problemDetails({ summary: 'It stopped', where: 'Signature', technical: 'a'.repeat(50_000) })
    expect(text).toContain('FormReady showed: It stopped\nWhere: Signature')
    expect(text).toMatch(/Version: \S+/)
    expect(text.length).toBeLessThan(2000)
  })
})
