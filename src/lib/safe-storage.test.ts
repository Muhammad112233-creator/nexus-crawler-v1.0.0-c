import { safeLocalStorage } from '@/lib/safe-storage'

describe('safeLocalStorage', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('reads, writes and removes values like localStorage', () => {
    safeLocalStorage.setItem('k', 'v')
    expect(safeLocalStorage.getItem('k')).toBe('v')
    safeLocalStorage.removeItem('k')
    expect(safeLocalStorage.getItem('k')).toBeNull()
  })

  it('returns null instead of throwing when reads are blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(safeLocalStorage.getItem('k')).toBeNull()
  })

  it('swallows quota and access errors on write and remove', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(() => safeLocalStorage.setItem('k', 'v')).not.toThrow()
    expect(() => safeLocalStorage.removeItem('k')).not.toThrow()
  })
})
