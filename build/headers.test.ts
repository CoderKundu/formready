import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { headersFor, parseHeaders } from './headers.ts'

const rules = parseHeaders(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'))
const get = (path: string, name: string) => headersFor(rules, path).find(([key]) => key === name)?.[1]

describe('public/_headers', () => {
  it('sends a strict content security policy on every page', () => {
    const csp = get('/', 'Content-Security-Policy')!
    // No background requests to another site, and no JavaScript eval.
    expect(csp).toContain("connect-src 'self';")
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain("'unsafe-eval'")
    expect(get('/?exam=upsc', 'X-Frame-Options')).toBe('DENY')
  })

  it('caches hashed assets for a year, and nothing else', () => {
    expect(get('/assets/index-abc.js', 'Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect(get('/assets/index-abc.js', 'Content-Security-Policy')).toBeDefined()
    expect(get('/sw.js', 'Cache-Control')).toBeUndefined()
    expect(get('/', 'Cache-Control')).toBeUndefined()
  })
})

describe('parseHeaders', () => {
  it('rejects a header line with no name', () => {
    expect(() => parseHeaders('/*\n  nonsense')).toThrow('cannot read')
  })
})
