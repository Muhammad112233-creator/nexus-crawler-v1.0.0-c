import type { StateStorage } from 'zustand/middleware'

/**
 * localStorage wrapper that never throws.
 *
 * Browsers can make localStorage unavailable (private mode, blocked site data) or
 * reject writes when the quota is exceeded. Preferences are a convenience, so every
 * failure degrades to "not persisted" instead of crashing the app.
 */
export const safeLocalStorage: StateStorage = {
  getItem(name) {
    try {
      return window.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem(name, value) {
    try {
      window.localStorage.setItem(name, value)
    } catch {
      /* ignore: storage unavailable or full */
    }
  },
  removeItem(name) {
    try {
      window.localStorage.removeItem(name)
    } catch {
      /* ignore */
    }
  },
}
