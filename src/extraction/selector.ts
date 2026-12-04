export const MAX_SELECTOR_LENGTH = 300

export type SelectorCheck = { ok: true } | { ok: false; error: string }

/**
 * Checks that a CSS selector is syntactically valid, using the browser's own parser against an
 * empty fragment (nothing is matched, nothing runs). Browsers differ slightly in what they accept,
 * so this tells the user what THIS browser will do.
 */
export function validateSelector(selector: string): SelectorCheck {
  const value = selector.trim()
  if (value === '') return { ok: false, error: 'Enter a CSS selector, for example  a[href^="mailto:"]  or  .contact .phone.' }
  if (value.length > MAX_SELECTOR_LENGTH) return { ok: false, error: `Selectors can be at most ${MAX_SELECTOR_LENGTH} characters.` }
  try {
    document.createDocumentFragment().querySelector(value)
    return { ok: true }
  } catch {
    return { ok: false, error: 'This is not a valid CSS selector. Check brackets, quotes and commas.' }
  }
}
