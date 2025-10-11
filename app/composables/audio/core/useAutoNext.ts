/**
 * Auto-Next Logic Composable
 * 
 * Handles automatic track progression:
 * - Auto-next execution logic
 * - Audio end handling
 * - Background next track support
 */

import { AndroidTrackTransitionManager, type TrackTransitionContext } from '../managers/AndroidTrackTransitionManager'
import type { MediaSessionManager } from '../media-session/MediaSessionManager'
import { PlaybackStateManager } from '../managers/PlaybackStateManager'
import type { SessionRecoveryService, MediaSessionError } from '../recovery/SessionRecoveryService'

export interface AutoNextReturn {
  executeNextTrackLogic: () => Promise<void>
  handleAudioEnd: () => Promise<void>
  handleBackgroundNext: () => Promise<void>
  executeSimpleTransition: () => Promise<void>
  setAutoPlayMetadataCallback: (callback: (surahId: number, reciterId: number) => Promise<void>) => void
}

export const useAutoNext = (
  // Dependencies from other composables
  playerMode: Ref<'autoNext' | 'shuffle' | 'loop' | 'none'>,
  currentSurah: Ref<number | null>,
  currentReciter: Ref<number | null>,
  isInitialized: Ref<boolean>,
  instanceCount: Ref<number>,
  // Manager instances
  trackTransitionManager: { value: AndroidTrackTransitionManager | null },
  mediaSessionManager: { value: MediaSessionManager | null },
  playbackStateManager: { value: PlaybackStateManager | null },
  sessionRecoveryService: { value: SessionRecoveryService | null },
  // Functions
  initializeMediaSessionManager: () => MediaSessionManager | undefined,
  handleMediaSessionError: (errorType: MediaSessionError['type'], context?: Record<string, any>) => Promise<boolean>,
  loadAudio: (surahId: number, reciterId: number) => Promise<void>,
  play: () => Promise<void>,
  playRandomSurah: () => Promise<void>
) => {
  // Flag to track if auto-next is in progress
  let autoNextInProgress = false

  // Callback for auto-play metadata updates
  let autoPlayMetadataCallback: ((surahId: number, reciterId: number) => Promise<void>) | null = null

  const setAutoPlayMetadataCallback = (callback: (surahId: number, reciterId: number) => Promise<void>) => {
    autoPlayMetadataCallback = callback
  }

  // Execute simple transition fallback
  const executeSimpleTransition = async () => {
    console.log('[AutoNext] Executing simple transition fallback')

    try {
      switch (playerMode.value) {
        case 'shuffle':
          await playRandomSurah()
          break
        case 'autoNext':
          if (currentSurah.value && currentReciter.value) {
            const nextSurahId = currentSurah.value === 114 ? 1 : currentSurah.value + 1
            await loadAudio(nextSurahId, currentReciter.value)
            await play()
          }
          break
        case 'loop':
          if (currentSurah.value && currentReciter.value) {
            await loadAudio(currentSurah.value, currentReciter.value)
            await play()
          }
          break
        default:
          console.log('[AutoNext] No auto-progression for mode:', playerMode.value)
      }
    } catch (error) {
      console.error('[AutoNext] Simple transition failed:', error)
    }
  }

  // Main auto-next logic execution
  const executeNextTrackLogic = async () => {
    console.log('[MediaSession] Background next track triggered, mode:', playerMode.value)
    
    // Set flag to prevent cleanup during auto-next
    autoNextInProgress = true

    try {
      if (!trackTransitionManager.value || !currentSurah.value || !currentReciter.value) {
        console.warn('[MediaSession] Missing transition manager or track info - player may have been cleaned up')
        
        // If we're missing critical components but audio should continue, try to reinitialize
        if (!trackTransitionManager.value && currentSurah.value && currentReciter.value) {
          console.log('[MediaSession] Attempting to reinitialize audio player components for auto-next')
          
          try {
            // Reinitialize MediaSession if needed
            if (!mediaSessionManager.value) {
              console.log('[MediaSession] Reinitializing MediaSession manager')
              const manager = initializeMediaSessionManager()
              if (manager) {
                await manager.initialize()
                
                // Initialize PlaybackStateManager
                playbackStateManager.value = new PlaybackStateManager(manager)
                
                // Initialize AndroidTrackTransitionManager
                const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
                trackTransitionManager.value = new AndroidTrackTransitionManager(
                  manager,
                  playbackStateManager.value,
                  androidConfig
                )
                
                console.log('[MediaSession] Audio player components reinitialized successfully')
                isInitialized.value = true
                instanceCount.value = 1 // Ensure we have at least one active instance
              } else {
                console.error('[MediaSession] Failed to reinitialize MediaSession manager')
                autoNextInProgress = false
                return
              }
            } else if (!trackTransitionManager.value && playbackStateManager.value) {
              // Just reinitialize transition manager
              const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
              trackTransitionManager.value = new AndroidTrackTransitionManager(
                mediaSessionManager.value,
                playbackStateManager.value,
                androidConfig
              )
              console.log('[MediaSession] Transition manager reinitialized successfully')
            }
          } catch (error) {
            console.error('[MediaSession] Failed to reinitialize audio player components:', error)
            autoNextInProgress = false
            return
          }
        } else {
          console.log('[MediaSession] Cannot proceed with auto-next - missing required data')
          autoNextInProgress = false
          return
        }
      }

      // Final check to ensure we have all required components
      if (!trackTransitionManager.value) {
        console.error('[MediaSession] Transition manager still null after reinitialize attempt')
        autoNextInProgress = false
        return
      }

      // Ensure we have valid surah and reciter IDs (non-null numbers)
      const surahId = currentSurah.value
      const reciterId = currentReciter.value
      
      if (surahId === null || reciterId === null) {
        console.warn('[MediaSession] Invalid surah or reciter ID')
        autoNextInProgress = false
        return
      }

      let transitionContext: TrackTransitionContext | null = null

      // Create transition context based on playback mode
      switch (playerMode.value) {
        case 'shuffle':
          console.log('[MediaSession] Executing shuffle mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.value.handleShuffleTransition(
            surahId,
            reciterId
          )
          break
        case 'autoNext':
          console.log('[MediaSession] Executing autoNext mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.value.handleSequentialTransition(
            surahId,
            reciterId,
            'next'
          )
          break
        case 'loop':
          console.log('[MediaSession] Executing loop mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.value.handleLoopTransition(
            surahId,
            reciterId
          )
          break
        case 'none':
        default:
          console.log('[MediaSession] Default: playing next surah with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.value.handleSequentialTransition(
            surahId,
            reciterId,
            'next'
          )
          break
      }

      if (transitionContext) {
        // Execute the transition
        const result = await trackTransitionManager.value.executeTransition(transitionContext)

        if (result.success) {
          // Load the new track
          await loadAudio(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)

          // Auto-play the loaded track
          console.log('[MediaSession] Auto-playing next track after transition')
          await play()

          // Update metadata if callback is available
          if (autoPlayMetadataCallback) {
            await autoPlayMetadataCallback(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)
          }
        } else {
          console.warn('[MediaSession] Transition failed, attempting recovery:', result.error)
          
          // Attempt recovery using SessionRecoveryService
          const recoverySuccess = await handleMediaSessionError('action_handler_failed', {
            source: 'track_transition_failure',
            playbackMode: playerMode.value,
            error: result.error
          })

          if (!recoverySuccess) {
            // Fallback to simple transition
            await executeSimpleTransition()
          } else {
            // Retry the transition after recovery
            console.log('[MediaSession] Retrying transition after recovery')
            const retryResult = await trackTransitionManager.value.executeTransition(transitionContext)
            if (!retryResult.success) {
              await executeSimpleTransition()
            }
          }
        }
      } else {
        console.warn('[MediaSession] Failed to create transition context')
        await executeSimpleTransition()
      }
    } catch (error) {
      console.error('[MediaSession] Background progression failed:', error)
      // Update MediaSession to indicate error/pause state
      if (mediaSessionManager.value) {
        mediaSessionManager.value.updatePlaybackState('paused')
      }
    } finally {
      // Clear the auto-next flag
      autoNextInProgress = false
      console.log('[MediaSession] Auto-next process completed, flag cleared')
    }
  }

  // Handle background next track (MediaSession compatibility)
  const handleBackgroundNext = async () => {
    console.log('[MediaSession] Background next track triggered, mode:', playerMode.value)
    await executeNextTrackLogic()
  }

  // Handle audio end with player mode support
  const handleAudioEnd = async () => {
    console.log('[HowlerPlayer] Audio ended, player mode:', playerMode.value)

    // For background compatibility: Use MediaSession nexttrack for auto-progression
    // This ensures auto-progression works even when page is backgrounded/minimized
    const needsAutoProgression = ['loop', 'shuffle', 'autoNext'].includes(playerMode.value)

    if (needsAutoProgression) {
      // Check if we have the necessary components for auto-progression
      if (!currentSurah.value || !currentReciter.value) {
        console.warn('[HowlerPlayer] Cannot auto-progress: missing surah or reciter info')
        return
      }
      
      console.log('[HowlerPlayer] Auto-progression needed, calling handleBackgroundNext for background compatibility')
      // Use the MediaSession-compatible handler which works in background
      await handleBackgroundNext()
    } else {
      console.log('[HowlerPlayer] No auto-progression mode active')
      // Update MediaSession to indicate no further action
      if (mediaSessionManager.value) {
        mediaSessionManager.value.updatePlaybackState('none')
      }
    }
  }

  return {
    executeNextTrackLogic,
    handleAudioEnd,
    handleBackgroundNext,
    executeSimpleTransition,
    setAutoPlayMetadataCallback,
    // Expose the flag for cleanup logic
    get autoNextInProgress() { return autoNextInProgress }
  }
}