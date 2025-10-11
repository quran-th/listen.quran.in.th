/**
 * Wake Lock Utility Functions
 * 
 * Handles screen wake lock management for audio playback
 */

let wakeLock: WakeLockSentinel | null = null

export const acquireWakeLock = async (): Promise<void> => {
  if (!import.meta.client || !('wakeLock' in navigator)) return

  try {
    wakeLock = await navigator.wakeLock.request('screen')
    console.log('[WakeLock] Acquired')
    
    wakeLock.addEventListener('release', () => {
      console.log('[WakeLock] Released by browser')
    })
  } catch (error) {
    console.warn('[WakeLock] Failed to acquire:', error)
  }
}

export const releaseWakeLock = (): void => {
  if (wakeLock) {
    wakeLock.release()
    wakeLock = null
    console.log('[WakeLock] Released programmatically')
  }
}