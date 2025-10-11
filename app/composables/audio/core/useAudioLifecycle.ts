/**
 * Audio Lifecycle Management Composable
 * 
 * Handles component lifecycle:
 * - Initialization and cleanup
 * - Instance counting
 * - Deferred cleanup logic
 */

import type { MediaSessionManager } from '../media-session/MediaSessionManager'
import type { AndroidTrackTransitionManager } from '../managers/AndroidTrackTransitionManager'
import type { PlaybackStateManager } from '../managers/PlaybackStateManager'
import type { SessionRecoveryService } from '../recovery/SessionRecoveryService'

export interface AudioLifecycleReturn {
  isInitialized: Ref<boolean>
  instanceCount: Ref<number>
  cleanup: () => void
  initMediaSession: () => Promise<void>
  setupVisibilityHandling: () => void
  startMediaSessionHealthCheck: () => ReturnType<typeof setInterval>
}

export const useAudioLifecycle = (
  // Manager instances (passed by reference to allow modification)
  managers: {
    mediaSessionManager: { value: MediaSessionManager | null }
    trackTransitionManager: { value: AndroidTrackTransitionManager | null }
    playbackStateManager: { value: PlaybackStateManager | null }
    sessionRecoveryService: { value: SessionRecoveryService | null }
  },
  // State dependencies
  state: {
    isPlaying: Ref<boolean>
    isLoading: Ref<boolean>
    currentHowl: Ref<any>
  },
  // Functions
  initializeMediaSessionManager: () => MediaSessionManager | undefined,
  releaseWakeLock: () => void,
  autoNextInProgress: () => boolean
) => {
  // Singleton flag to prevent multiple initializations
  const isInitialized = useState<boolean>('player-initialized', () => false)
  const instanceCount = useState<number>('player-instance-count', () => 0)

  // Store health check interval for cleanup
  let healthCheckInterval: ReturnType<typeof setInterval> | null = null

  // Initialize MediaSession and related components
  const initMediaSession = async () => {
    if (!import.meta.client) return

    try {
      const manager = initializeMediaSessionManager()
      if (manager) {
        await manager.initialize()
        console.log('[useAudioPlayer] MediaSessionManager initialized successfully')

        // Store the manager reference
        managers.mediaSessionManager.value = manager

        // Initialize PlaybackStateManager
        managers.playbackStateManager.value = new (await import('../managers/PlaybackStateManager')).PlaybackStateManager(manager)

        // Initialize AndroidTrackTransitionManager
        const { AndroidTrackTransitionManager } = await import('../managers/AndroidTrackTransitionManager')
        const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
        managers.trackTransitionManager.value = new AndroidTrackTransitionManager(
          manager,
          managers.playbackStateManager.value,
          androidConfig
        )

        // Initialize SessionRecoveryService
        const { SessionRecoveryService } = await import('../recovery/SessionRecoveryService')
        managers.sessionRecoveryService.value = new SessionRecoveryService(manager, {
          maxRecoveryAttempts: 3,
          recoveryTimeoutMs: 5000,
          healthCheckIntervalMs: 15000,
          enableFallbackMode: true
        })

        console.log('[useAudioPlayer] Track transition manager and recovery service initialized')
      }
    } catch (error) {
      console.error('[useAudioPlayer] Failed to initialize MediaSessionManager:', error)
    }
  }

  // Setup visibility handling for proper MediaSession behavior
  const setupVisibilityHandling = () => {
    if (!import.meta.client) return

    // Handle visibility changes for proper MediaSession behavior
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.isPlaying.value && managers.mediaSessionManager.value) {
        console.log('[HowlerPlayer] Page became visible - updating MediaSession state')
        managers.mediaSessionManager.value.updatePlaybackState('playing')
      }
    })

    // Handle page show event (back/forward navigation)
    window.addEventListener('pageshow', () => {
      console.log('[HowlerPlayer] Page show event - syncing audio state')
      if (state.isPlaying.value && managers.mediaSessionManager.value) {
        managers.mediaSessionManager.value.updatePlaybackState('playing')
      }
    })
  }

  // Start health monitoring for MediaSession
  const startMediaSessionHealthCheck = (): ReturnType<typeof setInterval> => {
    return setInterval(async () => {
      if (!managers.sessionRecoveryService.value) return

      const sessionFailed = managers.sessionRecoveryService.value.checkSessionHealth()

      if (sessionFailed) {
        console.warn('[useAudioPlayer] Health check detected session failure')
        // Note: handleMediaSessionError would need to be passed in or imported
        // For now, just log the issue
        console.log('[useAudioPlayer] Session recovery needed but handler not available in lifecycle')
      }
    }, 30000) // Check every 30 seconds
  }

  // Cleanup function
  const cleanup = () => {
    // Stop health check
    if (healthCheckInterval) {
      clearInterval(healthCheckInterval)
      healthCheckInterval = null
    }

    // Cleanup Howl instance
    if (state.currentHowl.value) {
      state.currentHowl.value.unload()
      state.currentHowl.value = null
    }

    // Release wake lock
    releaseWakeLock()

    // Cleanup AndroidTrackTransitionManager
    if (managers.trackTransitionManager.value) {
      managers.trackTransitionManager.value.cleanup()
      managers.trackTransitionManager.value = null
    }

    // Cleanup PlaybackStateManager
    if (managers.playbackStateManager.value) {
      managers.playbackStateManager.value.cleanup()
      managers.playbackStateManager.value = null
    }

    // Cleanup SessionRecoveryService
    if (managers.sessionRecoveryService.value) {
      managers.sessionRecoveryService.value.resetRecoveryState()
      managers.sessionRecoveryService.value = null
    }

    // Cleanup MediaSession
    if (managers.mediaSessionManager.value) {
      managers.mediaSessionManager.value.cleanup()
      managers.mediaSessionManager.value = null
    }

    console.log('[HowlerPlayer] Cleanup complete')
  }

  // Setup lifecycle hooks
  onMounted(async () => {
    if (import.meta.client) {
      instanceCount.value++
      console.log(`[useAudioPlayer] Instance mounted, count: ${instanceCount.value}`)
      
      if (!isInitialized.value) {
        console.log('[useAudioPlayer] Initializing for the first time')
        isInitialized.value = true
        
        await initMediaSession()
        setupVisibilityHandling()

        // Start health monitoring
        healthCheckInterval = startMediaSessionHealthCheck()
      } else {
        console.log('[useAudioPlayer] Already initialized, skipping initialization')
      }
    }
  })

  // Cleanup on unmount (only when last instance is unmounted)
  onUnmounted(() => {
    if (import.meta.client) {
      instanceCount.value--
      console.log(`[useAudioPlayer] Instance unmounted, count: ${instanceCount.value}`)
      
      if (instanceCount.value <= 0) {
        // Don't cleanup if audio is still playing or loading - defer cleanup until audio stops
        const howlPlaying = state.currentHowl.value ? state.currentHowl.value.playing() : false
        console.log(`[useAudioPlayer] Last instance check - isPlaying: ${state.isPlaying.value}, isLoading: ${state.isLoading.value}, currentHowl exists: ${!!state.currentHowl.value}, howl playing: ${howlPlaying}`)
        
        if (state.isPlaying.value || state.isLoading.value || state.currentHowl.value || howlPlaying || autoNextInProgress()) {
          console.log('[useAudioPlayer] Last instance unmounted but audio is active or auto-next in progress, deferring cleanup')
          instanceCount.value = 1 // Keep at least one instance active
        } else {
          console.log('[useAudioPlayer] Last instance unmounted, performing cleanup')
          cleanup()
          isInitialized.value = false
          instanceCount.value = 0
        }
      } else {
        console.log('[useAudioPlayer] Other instances still active, skipping cleanup')
      }
    }
  })

  return {
    isInitialized,
    instanceCount,
    cleanup,
    initMediaSession,
    setupVisibilityHandling,
    startMediaSessionHealthCheck
  }
}