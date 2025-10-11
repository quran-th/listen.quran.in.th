/**
 * AndroidShuffleManager - Handles shuffle mode track transitions on Android
 * 
 * Key features:
 * 1. Maintain media session state during random track selection
 * 2. Ensure metadata updates correctly for random tracks on lock screen
 * 3. Add error handling for shuffle selection failures with fallback to sequential play
 * 4. Optimize for Android lock screen behavior
 */

import type { AndroidTrackTransitionManager, TrackTransitionContext, TrackInfo } from './AndroidTrackTransitionManager'
import { BackgroundExecutionManager } from './BackgroundExecutionManager'

export interface ShuffleConfiguration {
  availableSurahs: number[]
  excludeCurrentTrack: boolean
  maxRetries: number
  fallbackToSequential: boolean
}

export interface ShuffleResult {
  success: boolean
  selectedSurahId?: number
  error?: string
  fallbackUsed: boolean
  retryCount: number
  executionTime: number
}

export interface ShuffleHistory {
  recentlyPlayed: number[]
  maxHistorySize: number
}

export class AndroidShuffleManager {
  private transitionManager: AndroidTrackTransitionManager
  private backgroundExecutionManager: BackgroundExecutionManager
  private shuffleHistory: ShuffleHistory
  private isShuffling: boolean = false

  constructor(transitionManager: AndroidTrackTransitionManager) {
    this.transitionManager = transitionManager
    this.backgroundExecutionManager = new BackgroundExecutionManager()
    this.shuffleHistory = {
      recentlyPlayed: [],
      maxHistorySize: 10 // Remember last 10 tracks to avoid immediate repeats
    }
  }

  /**
   * Execute shuffle track selection with Android optimizations
   */
  async executeShuffleTransition(
    currentSurahId: number,
    reciterId: number,
    config: ShuffleConfiguration
  ): Promise<ShuffleResult> {
    const startTime = Date.now()
    
    if (this.isShuffling) {
      console.warn('[AndroidShuffle] Shuffle already in progress')
      return {
        success: false,
        error: 'Shuffle operation already in progress',
        fallbackUsed: false,
        retryCount: 0,
        executionTime: 0
      }
    }

    console.log('[AndroidShuffle] Starting shuffle transition')
    this.isShuffling = true

    try {
      // Use background execution protection for shuffle operation
      const backgroundResult = await this.backgroundExecutionManager.executeShuffleOperation(
        () => this.performShuffleSelection(currentSurahId, reciterId, config),
        5000 // 5 second timeout
      )

      if (backgroundResult.success && backgroundResult.result) {
        return {
          ...backgroundResult.result,
          executionTime: Date.now() - startTime
        }
      } else {
        throw new Error(backgroundResult.error || 'Background execution failed')
      }
    } catch (error) {
      console.error('[AndroidShuffle] Shuffle transition failed:', error)
      
      // Attempt fallback to sequential play if configured
      if (config.fallbackToSequential) {
        console.log('[AndroidShuffle] Falling back to sequential play')
        return await this.fallbackToSequentialPlay(currentSurahId, reciterId, startTime)
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown shuffle error',
        fallbackUsed: false,
        retryCount: 0,
        executionTime: Date.now() - startTime
      }
    } finally {
      this.isShuffling = false
    }
  }

  /**
   * Perform shuffle selection with retry logic
   */
  private async performShuffleSelection(
    currentSurahId: number,
    reciterId: number,
    config: ShuffleConfiguration
  ): Promise<ShuffleResult> {
    let retryCount = 0
    const maxRetries = config.maxRetries || 3

    while (retryCount < maxRetries) {
      try {
        const selectedSurahId = await this.selectRandomSurah(currentSurahId, config)
        
        if (selectedSurahId) {
          // Create transition context for the selected track
          const transitionContext = await this.createShuffleTransitionContext(
            currentSurahId,
            selectedSurahId,
            reciterId
          )

          if (transitionContext) {
            // Execute the transition
            const transitionResult = await this.transitionManager.executeTransition(transitionContext)
            
            if (transitionResult.success) {
              // Update shuffle history
              this.updateShuffleHistory(selectedSurahId)
              
              return {
                success: true,
                selectedSurahId,
                fallbackUsed: false,
                retryCount,
                executionTime: 0 // Will be set by caller
              }
            } else {
              throw new Error(`Transition failed: ${transitionResult.error}`)
            }
          } else {
            throw new Error('Failed to create transition context')
          }
        } else {
          throw new Error('Failed to select random surah')
        }
      } catch (error) {
        retryCount++
        console.warn(`[AndroidShuffle] Shuffle attempt ${retryCount} failed:`, error)
        
        if (retryCount < maxRetries) {
          // Brief delay before retry
          await this.delay(500 * retryCount) // Exponential backoff
        }
      }
    }

    throw new Error(`Shuffle failed after ${maxRetries} attempts`)
  }  /**

   * Select random surah with smart avoidance of recently played tracks
   */
  private async selectRandomSurah(
    currentSurahId: number,
    config: ShuffleConfiguration
  ): Promise<number | null> {
    try {
      // Get available surahs (default to 1-114 if not provided)
      const availableSurahs = config.availableSurahs.length > 0 
        ? config.availableSurahs 
        : Array.from({ length: 114 }, (_, i) => i + 1)

      // Filter out current track if requested
      let candidateSurahs = config.excludeCurrentTrack 
        ? availableSurahs.filter(id => id !== currentSurahId)
        : availableSurahs

      // Filter out recently played tracks to avoid immediate repeats
      const recentlyPlayedSet = new Set(this.shuffleHistory.recentlyPlayed)
      const nonRecentSurahs = candidateSurahs.filter(id => !recentlyPlayedSet.has(id))

      // Use non-recent surahs if available, otherwise use all candidates
      const finalCandidates = nonRecentSurahs.length > 0 ? nonRecentSurahs : candidateSurahs

      if (finalCandidates.length === 0) {
        console.warn('[AndroidShuffle] No candidate surahs available for shuffle')
        return null
      }

      // Select random surah from candidates
      const randomIndex = Math.floor(Math.random() * finalCandidates.length)
      const selectedSurahId = finalCandidates[randomIndex]

      console.log(`[AndroidShuffle] Selected surah ${selectedSurahId} from ${finalCandidates.length} candidates`)
      return selectedSurahId || null
    } catch (error) {
      console.error('[AndroidShuffle] Error selecting random surah:', error)
      return null
    }
  }

  /**
   * Create transition context for shuffle operation
   */
  private async createShuffleTransitionContext(
    currentSurahId: number,
    selectedSurahId: number,
    reciterId: number
  ): Promise<TrackTransitionContext | null> {
    try {
      const context: TrackTransitionContext = {
        currentTrack: {
          surahId: currentSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${currentSurahId}`,
          artist: `นักอ่าน ${reciterId}`,
          album: 'อัลกุรอาน - Al-Quran'
        },
        nextTrack: {
          surahId: selectedSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${selectedSurahId}`,
          artist: `นักอ่าน ${reciterId}`,
          album: 'อัลกุรอาน - Al-Quran',
          artwork: [
            {
              src: '/cover.jpg',
              sizes: '512x512',
              type: 'image/jpeg'
            }
          ]
        },
        playbackMode: 'shuffle',
        transitionReason: 'shuffle',
        lockScreenActive: this.isLockScreenActive(),
        backgroundMode: this.isBackgroundMode()
      }

      return context
    } catch (error) {
      console.error('[AndroidShuffle] Error creating transition context:', error)
      return null
    }
  }

  /**
   * Fallback to sequential play when shuffle fails
   */
  private async fallbackToSequentialPlay(
    currentSurahId: number,
    reciterId: number,
    startTime: number
  ): Promise<ShuffleResult> {
    try {
      console.log('[AndroidShuffle] Executing sequential fallback')
      
      // Use the transition manager's sequential transition method
      const sequentialContext = await this.transitionManager.handleSequentialTransition(
        currentSurahId,
        reciterId,
        'next'
      )

      if (sequentialContext) {
        const transitionResult = await this.transitionManager.executeTransition(sequentialContext)
        
        if (transitionResult.success) {
          return {
            success: true,
            selectedSurahId: sequentialContext.nextTrack.surahId,
            fallbackUsed: true,
            retryCount: 0,
            executionTime: Date.now() - startTime
          }
        }
      }

      throw new Error('Sequential fallback failed')
    } catch (error) {
      return {
        success: false,
        error: `Fallback failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        fallbackUsed: true,
        retryCount: 0,
        executionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Update shuffle history to avoid immediate repeats
   */
  private updateShuffleHistory(surahId: number): void {
    // Add to recently played
    this.shuffleHistory.recentlyPlayed.unshift(surahId)
    
    // Trim to max size
    if (this.shuffleHistory.recentlyPlayed.length > this.shuffleHistory.maxHistorySize) {
      this.shuffleHistory.recentlyPlayed = this.shuffleHistory.recentlyPlayed.slice(0, this.shuffleHistory.maxHistorySize)
    }

    console.log(`[AndroidShuffle] Updated history, recent tracks: ${this.shuffleHistory.recentlyPlayed.slice(0, 5)}`)
  }

  /**
   * Get shuffle statistics
   */
  getShuffleStats(): {
    recentlyPlayed: number[]
    historySize: number
    isShuffling: boolean
  } {
    return {
      recentlyPlayed: [...this.shuffleHistory.recentlyPlayed],
      historySize: this.shuffleHistory.recentlyPlayed.length,
      isShuffling: this.isShuffling
    }
  }

  /**
   * Clear shuffle history
   */
  clearShuffleHistory(): void {
    this.shuffleHistory.recentlyPlayed = []
    console.log('[AndroidShuffle] Shuffle history cleared')
  }

  /**
   * Set shuffle history size
   */
  setHistorySize(size: number): void {
    this.shuffleHistory.maxHistorySize = Math.max(1, Math.min(50, size)) // Clamp between 1-50
    
    // Trim current history if needed
    if (this.shuffleHistory.recentlyPlayed.length > this.shuffleHistory.maxHistorySize) {
      this.shuffleHistory.recentlyPlayed = this.shuffleHistory.recentlyPlayed.slice(0, this.shuffleHistory.maxHistorySize)
    }
  }

  /**
   * Check if device is on lock screen
   */
  private isLockScreenActive(): boolean {
    if (typeof document === 'undefined') return false
    return document.hidden || document.visibilityState === 'hidden'
  }

  /**
   * Check if app is in background mode
   */
  private isBackgroundMode(): boolean {
    if (typeof document === 'undefined') return false
    return document.visibilityState === 'hidden'
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Check if shuffle is currently in progress
   */
  isShuffleInProgress(): boolean {
    return this.isShuffling
  }

  /**
   * Cleanup shuffle manager resources
   */
  cleanup(): void {
    this.isShuffling = false
    this.backgroundExecutionManager.cleanup()
    console.log('[AndroidShuffle] Cleanup complete')
  }
}