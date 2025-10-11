/**
 * useAndroidShuffleIntegration - Integration composable for Android shuffle functionality
 * 
 * Provides enhanced shuffle functionality that maintains media session state
 * and handles Android-specific requirements for lock screen behavior
 */

import { AndroidTrackTransitionManager } from '../managers/AndroidTrackTransitionManager'
import { AndroidShuffleManager } from '../managers/AndroidShuffleManager'
import type { MediaSessionManager } from '../media-session/MediaSessionManager'
import type { PlaybackStateManager } from '../managers/PlaybackStateManager'

export interface ShuffleIntegrationOptions {
  availableSurahs?: number[]
  excludeRecent?: boolean
  maxRetries?: number
  fallbackToSequential?: boolean
}

export interface ShuffleIntegrationResult {
  success: boolean
  selectedSurahId?: number
  error?: string
  fallbackUsed: boolean
  executionTime: number
}

export const useAndroidShuffleIntegration = (
  mediaSessionManager: MediaSessionManager,
  playbackStateManager: PlaybackStateManager
) => {
  let transitionManager: AndroidTrackTransitionManager | null = null
  let shuffleManager: AndroidShuffleManager | null = null

  /**
   * Initialize the shuffle integration
   */
  const initializeShuffleIntegration = () => {
    if (!transitionManager) {
      const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
      transitionManager = new AndroidTrackTransitionManager(
        mediaSessionManager,
        playbackStateManager,
        androidConfig
      )
    }

    if (!shuffleManager) {
      shuffleManager = new AndroidShuffleManager(transitionManager)
    }
  }

  /**
   * Execute enhanced shuffle with Android optimizations
   */
  const executeEnhancedShuffle = async (
    currentSurahId: number,
    reciterId: number,
    options: ShuffleIntegrationOptions = {}
  ): Promise<ShuffleIntegrationResult> => {
    initializeShuffleIntegration()

    if (!shuffleManager || !currentSurahId || !reciterId) {
      return {
        success: false,
        error: 'Invalid parameters or shuffle manager not initialized',
        fallbackUsed: false,
        executionTime: 0
      }
    }

    try {
      const shuffleResult = await shuffleManager.executeShuffleTransition(
        currentSurahId,
        reciterId,
        {
          availableSurahs: options.availableSurahs || Array.from({ length: 114 }, (_, i) => i + 1),
          excludeCurrentTrack: true,
          maxRetries: options.maxRetries || 3,
          fallbackToSequential: options.fallbackToSequential !== false
        }
      )

      return {
        success: shuffleResult.success,
        selectedSurahId: shuffleResult.selectedSurahId,
        error: shuffleResult.error,
        fallbackUsed: shuffleResult.fallbackUsed,
        executionTime: shuffleResult.executionTime
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown shuffle error',
        fallbackUsed: false,
        executionTime: 0
      }
    }
  }

  /**
   * Execute shuffle for background/lock screen scenarios
   */
  const executeBackgroundShuffle = async (
    currentSurahId: number,
    reciterId: number,
    options: ShuffleIntegrationOptions = {}
  ): Promise<ShuffleIntegrationResult> => {
    console.log('[AndroidShuffleIntegration] Executing background shuffle')
    
    // Use enhanced shuffle with background optimizations
    return await executeEnhancedShuffle(currentSurahId, reciterId, {
      ...options,
      maxRetries: 2, // Fewer retries in background to prevent delays
      fallbackToSequential: true // Always fallback in background
    })
  }

  /**
   * Get shuffle statistics and status
   */
  const getShuffleStatus = () => {
    if (!shuffleManager) {
      return {
        initialized: false,
        isShuffling: false,
        recentlyPlayed: [],
        historySize: 0
      }
    }

    const stats = shuffleManager.getShuffleStats()
    return {
      initialized: true,
      isShuffling: stats.isShuffling,
      recentlyPlayed: stats.recentlyPlayed,
      historySize: stats.historySize
    }
  }

  /**
   * Clear shuffle history
   */
  const clearShuffleHistory = () => {
    if (shuffleManager) {
      shuffleManager.clearShuffleHistory()
    }
  }

  /**
   * Set shuffle history size
   */
  const setShuffleHistorySize = (size: number) => {
    if (shuffleManager) {
      shuffleManager.setHistorySize(size)
    }
  }

  /**
   * Check if shuffle is currently in progress
   */
  const isShuffleInProgress = (): boolean => {
    return shuffleManager?.isShuffleInProgress() || false
  }

  /**
   * Cleanup shuffle integration resources
   */
  const cleanupShuffleIntegration = () => {
    if (shuffleManager) {
      shuffleManager.cleanup()
      shuffleManager = null
    }
    
    if (transitionManager) {
      transitionManager.cleanup()
      transitionManager = null
    }
  }

  return {
    executeEnhancedShuffle,
    executeBackgroundShuffle,
    getShuffleStatus,
    clearShuffleHistory,
    setShuffleHistorySize,
    isShuffleInProgress,
    cleanupShuffleIntegration
  }
}