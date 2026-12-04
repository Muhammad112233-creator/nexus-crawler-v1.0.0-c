/**
 * Design tokens - single source of truth for colours used from TypeScript
 * (Recharts, canvas/SVG graphs). The same values live in `src/styles/index.css`;
 * `tokens.test.ts` fails if the two ever drift apart.
 *
 * Accessibility note: the brand purple (#8b5cf6) only reaches 4.1:1 on card
 * surfaces, so it is used for fills, borders and glows. Purple TEXT uses
 * `accentSoft`, which clears WCAG AA.
 */
export const colors = {
  background: '#080b14',
  foreground: '#e6edf7',
  card: '#111827',
  cardForeground: '#e6edf7',
  popover: '#0d1424',
  popoverForeground: '#e6edf7',
  primary: '#00d4ff',
  primaryForeground: '#031018',
  accent: '#8b5cf6',
  accentSoft: '#a78bfa',
  accentSolid: '#7c3aed',
  success: '#22c55e',
  successForeground: '#04140a',
  warning: '#f59e0b',
  destructive: '#ef4444',
  destructiveSolid: '#b91c1c',
  muted: '#1a2338',
  mutedForeground: '#94a3b8',
  border: '#1f2a44',
  input: '#5b6b8c',
  ring: '#00d4ff',
} as const

export type ColorToken = keyof typeof colors

/** camelCase token -> CSS custom property name, e.g. accentSoft -> --color-accent-soft */
export function cssVariableName(token: ColorToken): string {
  return `--color-${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
}

export interface ContrastRequirement {
  foreground: ColorToken
  background: ColorToken
  /** 4.5 for body text, 3 for large text and UI component boundaries (WCAG 2.1 AA). */
  minimum: number
  note: string
}

export const contrastRequirements: readonly ContrastRequirement[] = [
  { foreground: 'foreground', background: 'background', minimum: 4.5, note: 'Body text on page' },
  { foreground: 'cardForeground', background: 'card', minimum: 4.5, note: 'Body text on cards' },
  { foreground: 'popoverForeground', background: 'popover', minimum: 4.5, note: 'Text in popovers' },
  { foreground: 'mutedForeground', background: 'background', minimum: 4.5, note: 'Secondary text on page' },
  { foreground: 'mutedForeground', background: 'card', minimum: 4.5, note: 'Secondary text on cards' },
  { foreground: 'mutedForeground', background: 'muted', minimum: 4.5, note: 'Secondary text on muted fills' },
  { foreground: 'primary', background: 'background', minimum: 4.5, note: 'Cyan text on page' },
  { foreground: 'primary', background: 'card', minimum: 4.5, note: 'Cyan text on cards' },
  { foreground: 'primaryForeground', background: 'primary', minimum: 4.5, note: 'Primary button label' },
  { foreground: 'accentSoft', background: 'background', minimum: 4.5, note: 'Purple text on page' },
  { foreground: 'accentSoft', background: 'card', minimum: 4.5, note: 'Purple text on cards' },
  { foreground: 'foreground', background: 'accentSolid', minimum: 4.5, note: 'Accent button label' },
  { foreground: 'success', background: 'card', minimum: 4.5, note: 'Success text on cards' },
  { foreground: 'successForeground', background: 'success', minimum: 4.5, note: 'Success fill label' },
  { foreground: 'warning', background: 'card', minimum: 4.5, note: 'Warning text on cards' },
  { foreground: 'destructive', background: 'card', minimum: 4.5, note: 'Error text on cards' },
  { foreground: 'foreground', background: 'destructiveSolid', minimum: 4.5, note: 'Destructive button label' },
  { foreground: 'input', background: 'background', minimum: 3, note: 'Input border on page (WCAG 1.4.11)' },
  { foreground: 'input', background: 'card', minimum: 3, note: 'Input border on cards (WCAG 1.4.11)' },
  { foreground: 'ring', background: 'background', minimum: 3, note: 'Focus ring on page' },
  { foreground: 'ring', background: 'card', minimum: 3, note: 'Focus ring on cards' },
]
