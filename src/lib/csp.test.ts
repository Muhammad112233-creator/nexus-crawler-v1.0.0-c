import { buildCsp } from '@/lib/csp'

describe('buildCsp', () => {
  const policy = buildCsp()

  it('blocks plugins, frames, form posts and default sources', () => {
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("frame-src 'none'")
    expect(policy).toContain("form-action 'none'")
  })

  it('only allows scripts from the same origin and never eval or inline', () => {
    expect(policy).toContain("script-src 'self'")
    expect(policy).not.toContain('unsafe-eval')
    const scriptDirective = policy.split('; ').find((part) => part.startsWith('script-src'))
    expect(scriptDirective).not.toContain('unsafe-inline')
  })

  it('allows http(s) connections so the crawler can fetch user-chosen origins', () => {
    expect(policy).toContain("connect-src 'self' http: https:")
  })

  it('accepts a restricted connect-src list', () => {
    expect(buildCsp({ connectSrc: ["'self'", 'https://example.test'] })).toContain(
      "connect-src 'self' https://example.test",
    )
  })
})
