/**
 * Browser notifications.
 *
 * Permission is only ever requested from an explicit action — a button that
 * says what enabling notifications does — never on load. When permission is
 * missing or denied, callers fall back to sound + the ringing overlay, which
 * need no permission at all.
 */
export function notificationsSupported(): boolean {
  return typeof window.Notification === 'function'
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (!notificationsSupported()) return 'unsupported'
  return window.Notification.permission
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!notificationsSupported()) return 'unsupported'
  try {
    return await window.Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

/** Fire and forget: a failed notification is never a failed timer. */
export function fireNotification(title: string, body: string): void {
  if (!notificationsSupported() || window.Notification.permission !== 'granted') return
  // The tag is the title: two open tabs announce the same thing once.
  const options = { body, silent: false, tag: title }
  try {
    const notification = new window.Notification(title, options)
    notification.onclick = () => window.focus()
  } catch {
    // Android only shows notifications sent through the service worker. The
    // overlay and the beep carry the message either way.
    void navigator.serviceWorker
      ?.getRegistration()
      .then((registration) => registration?.showNotification(title, options))
      .catch(() => {})
  }
}
