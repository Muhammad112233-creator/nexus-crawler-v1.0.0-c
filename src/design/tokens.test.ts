import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { contrastRatio } from '@/lib/color'
import { colors, contrastRequirements, cssVariableName, type ColorToken } from '@/design/tokens'

const css = readFileSync(resolve(process.cwd(), 'src/styles/index.css'), 'utf8')

describe('design tokens', () => {
  it('keeps the brand colours from the specification', () => {
    expect(colors.background).toBe('#080b14')
    expect(colors.card).toBe('#111827')
    expect(colors.primary).toBe('#00d4ff')
    expect(colors.accent).toBe('#8b5cf6')
    expect(colors.success).toBe('#22c55e')
  })

  it('maps camelCase tokens to CSS custom properties', () => {
    expect(cssVariableName('accentSoft')).toBe('--color-accent-soft')
    expect(cssVariableName('primaryForeground')).toBe('--color-primary-foreground')
  })

  it.each(Object.entries(colors) as Array<[ColorToken, string]>)(
    'index.css declares %s as %s',
    (token, hex) => {
      expect(css).toContain(`${cssVariableName(token)}: ${hex};`)
    },
  )

  it.each(contrastRequirements)(
    '$note: $foreground on $background meets $minimum:1',
    ({ foreground, background, minimum }) => {
      expect(contrastRatio(colors[foreground], colors[background])).toBeGreaterThanOrEqual(minimum)
    },
  )
})
