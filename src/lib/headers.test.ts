import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCsp } from './csp'

const headers = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8')
const line = (name: string): string | undefined => headers.split('\n').find((l) => l.trim().startsWith(`${name}:`))?.trim().slice(name.length + 1).trim()

describe('public/_headers (Cloudflare Pages)', () => {
  it('sends the same Content-Security-Policy as the meta tag, plus frame-ancestors', () => {
    expect(line('Content-Security-Policy')).toBe(`${buildCsp()}; frame-ancestors 'none'`)
  })

  it('sets the other protective headers', () => {
    expect(line('X-Content-Type-Options')).toBe('nosniff')
    expect(line('X-Frame-Options')).toBe('DENY')
    expect(line('Referrer-Policy')).toBe('no-referrer')
    expect(line('Permissions-Policy')).toContain('camera=()')
    expect(line('Permissions-Policy')).toContain('geolocation=()')
  })

  it('caches only the fingerprinted assets for a long time, never the HTML page', () => {
    const sections = headers.split(/\n(?=\S)/)
    const star = sections.find((s) => s.startsWith('/*'))
    const assets = sections.find((s) => s.startsWith('/assets/*'))
    expect(star).not.toContain('Cache-Control')
    expect(assets).toContain('immutable')
  })
})
