import { describe, expect, it } from 'vitest'
import { problemReportUrl } from './report'

describe('problemReportUrl', () => {
  it('opens the bug form with the details filled in', () => {
    const url = new URL(problemReportUrl({ summary: 'The tool stopped', where: 'Signature', technical: 'Reason: crashed' }))
    expect(url.origin + url.pathname).toBe('https://github.com/CoderKundu/formready/issues/new')
    expect(url.searchParams.get('template')).toBe('bug-report.yml')
    expect(url.searchParams.get('title')).toBe('Problem: The tool stopped')
    expect(url.searchParams.get('exam')).toBe('Signature')
    expect(url.searchParams.get('what')).toContain('FormReady showed: The tool stopped')
    expect(url.searchParams.get('what')).toContain('Reason: crashed')
    expect(url.searchParams.get('what')).toMatch(/Version: \S+/)
  })

  it('keeps long technical details short enough for a URL', () => {
    expect(problemReportUrl({ summary: 'x', technical: 'a'.repeat(50_000) }).length).toBeLessThan(8000)
  })
})
