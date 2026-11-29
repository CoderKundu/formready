import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// Reads a Cloudflare-style _headers file: a path pattern on its own line,
// then indented "Name: value" lines. Only the patterns this project uses
// are supported: an exact path, or a prefix ending in "*".

export interface HeaderRule {
  pattern: string
  headers: [string, string][]
}

export function parseHeaders(text: string): HeaderRule[] {
  const rules: HeaderRule[] = []
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] })
      continue
    }
    const rule = rules.at(-1)
    const colon = line.indexOf(':')
    if (!rule || colon === -1) throw new Error(`_headers: cannot read "${line.trim()}"`)
    rule.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()])
  }
  return rules
}

export function headersFor(rules: HeaderRule[], path: string): [string, string][] {
  return rules
    .filter(({ pattern }) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern))
    .flatMap((rule) => rule.headers)
}

// Makes `vite preview` send the same headers Cloudflare will.
export function previewHeadersPlugin(file: URL): Plugin {
  return {
    name: 'formready-preview-headers',
    configurePreviewServer(server) {
      const rules = parseHeaders(readFileSync(file, 'utf8'))
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname
        for (const [name, value] of headersFor(rules, path)) response.setHeader(name, value)
        next()
      })
    },
  }
}
