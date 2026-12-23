import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireNotification } from './notify.ts'

describe('fireNotification', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('goes through the service worker where the page may not notify itself', async () => {
    // Chrome on Android: `new Notification` throws for every page.
    class Refusing {
      static permission = 'granted'
      constructor() {
        throw new TypeError('Illegal constructor')
      }
    }
    const showNotification = vi.fn(() => Promise.resolve())
    vi.stubGlobal('Notification', Refusing)
    vi.stubGlobal(
      'navigator',
      Object.assign(Object.create(navigator) as Navigator, {
        serviceWorker: { getRegistration: () => Promise.resolve({ showNotification }) },
      }),
    )
    fireNotification('tick · Tea', "5m — time's up")
    await vi.waitFor(() => expect(showNotification).toHaveBeenCalled())
  })
})
