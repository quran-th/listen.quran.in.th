/**
 * AndroidTrackTransitionManager - Handles track transitions on Android devices
 * 
 * Key principles:
 * 1. Maintain media session continuity during track changes
 * 2. Follow proper sequence: metadata → maintain playing state → load new track → update position
 * 3. Add Android version detection and manufacturer-specific adaptations
 * 4. Implement Web Locks API integration to prevent browser suspension
 */

import type { MediaSessionManager } from '../media-session/MediaSessionManager'
import type { PlaybackStateManager } from './PlaybackStateManager'
import { WebLocksManager } from '../utils/WebLocksManager'

export interface TrackTransitionContext {
  currentTrack: TrackInfo
  nextTrack: TrackInfo
  playbackMode: PlaybackMode
  transitionReason: 'track_ended' | 'user_next' | 'user_previous' | 'shuffle' | 'loop'
  lockScreenActive: boolean
  backgroundMode: boolean
}

export interface TrackInfo {
  surahId: number
  reciterId: number
  title: string
  artist: string
  album?: string
  artwork?: MediaImage[]
}

export type PlaybackMode = 'autoNext' | 'shuffle' | 'loop' | 'none'

export interface AndroidConfiguration {
  androidVersion: number
  deviceManufacturer: string
  requiresActionHandlerReregistration: boolean
  hasStrictBackgroundLimits: boolean
  metadataUpdateDelay: number
  playbackStateTransitionDelay: number
  supportsWebLocks: boolean
}

export interface TransitionResult {
  success: boolean
  error?: string
  fallbackUsed: boolean
  transitionTime: number
}

export class AndroidTrackTransitionManager {
  private mediaSessionManager: MediaSessionManager
  private playbackStateManager: PlaybackStateManager
  private androidConfig: AndroidConfiguration
  private webLocksManager: WebLocksManager
  private isTransitioning: boolean = false
  private transitionTimeout: number | null = null

  constructor(
    mediaSessionManager: MediaSessionManager,
    playbackStateManager: PlaybackStateManager,
    androidConfig: AndroidConfiguration
  ) {
    this.mediaSessionManager = mediaSessionManager
    this.playbackStateManager = playbackStateManager
    this.androidConfig = androidConfig
    this.webLocksManager = new WebLocksManager()
  }

  /**
   * Execute track transition with Android-specific optimizations
   * Following Web.dev best practices and Android manufacturer adaptations
   */
  async executeTransition(context: TrackTransitionContext): Promise<TransitionResult> {
    const startTime = Date.now()
    
    if (this.isTransitioning) {
      console.warn('[AndroidTrackTransition] Transition already in progress')
      return {
        success: false,
        error: 'Transition already in progress',
        fallbackUsed: false,
        transitionTime: 0
      }
    }

    console.log('[AndroidTrackTransition] Starting transition:', context)

    try {
      this.isTransitioning = true
      
      // Use Web Locks API to prevent browser suspension during transition
      if (this.webLocksManager.isWebLocksSupported() && this.androidConfig.supportsWebLocks) {
        return await this.executeWithWebLocks(context, startTime)
      } else {
        return await this.executeWithoutWebLocks(context, startTime)
      }
    } catch (error) {
      console.error('[AndroidTrackTransition] Transition failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        fallbackUsed: !this.webLocksManager.isWebLocksSupported(),
        transitionTime: Date.now() - startTime
      }
    } finally {
      this.isTransitioning = false
      this.clearTransitionTimeout()
    }
  }

  /**
   * Execute transition with Web Locks API protection
   */
  private async executeWithWebLocks(context: TrackTransitionContext, startTime: number): Promise<TransitionResult> {
    const lockResult = await this.webLocksManager.executeTrackTransition(
      () => this.performTransition(context, startTime),
      8000 // 8 second timeout for track transitions
    )

    if (lockResult.success && lockResult.result) {
      return lockResult.result
    } else {
      // Fallback to execution without locks
      console.warn('[AndroidTrackTransition] Web Locks execution failed, falling back')
      return await this.executeWithoutWebLocks(context, startTime)
    }
  }

  /**
   * Execute transition without Web Locks API (fallback)
   */
  private async executeWithoutWebLocks(context: TrackTransitionContext, startTime: number): Promise<TransitionResult> {
    return await this.performTransition(context, startTime)
  }

  /**
   * Perform the actual track transition following Web.dev sequence
   */
  private async performTransition(context: TrackTransitionContext, startTime: number): Promise<TransitionResult> {
    try {
      // Set transition timeout
      this.setTransitionTimeout()

      // Step 1: Prepare for transition
      await this.prepareForTransition(context)

      // Step 2: Update metadata FIRST (Web.dev recommendation)
      await this.updateMetadataForTransition(context)

      // Step 3: Maintain playing state during transition (Android requirement)
      await this.maintainPlayingStateDuringTransition()

      // Step 4: Load new track
      await this.loadNewTrack(context)

      // Step 5: Update position state when ready
      await this.updatePositionStateAfterTransition()

      // Step 6: Handle manufacturer-specific requirements
      await this.handleManufacturerSpecificRequirements()

      const transitionTime = Date.now() - startTime
      console.log(`[AndroidTrackTransition] Transition completed in ${transitionTime}ms`)

      return {
        success: true,
        fallbackUsed: !this.webLocksManager.isWebLocksSupported(),
        transitionTime
      }
    } catch (error) {
      console.error('[AndroidTrackTransition] Transition step failed:', error)
      
      // Attempt recovery
      await this.attemptTransitionRecovery(context)
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Transition failed',
        fallbackUsed: !this.webLocksManager.isWebLocksSupported(),
        transitionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Prepare for track transition
   */
  private async prepareForTransition(context: TrackTransitionContext): Promise<void> {
    console.log('[AndroidTrackTransition] Preparing for transition')

    // Validate transition context
    if (!context.nextTrack || !context.nextTrack.surahId || !context.nextTrack.reciterId) {
      throw new Error('Invalid next track information')
    }

    // Check if action handlers need re-registration (MIUI requirement)
    if (this.androidConfig.requiresActionHandlerReregistration) {
      console.log('[AndroidTrackTransition] Re-registering action handlers for MIUI')
      this.mediaSessionManager.reregisterActionHandlers()
    }

    // Validate media session is still active
    if (!this.mediaSessionManager.validateActionHandlers()) {
      console.warn('[AndroidTrackTransition] Action handlers validation failed, attempting recovery')
      this.mediaSessionManager.reregisterActionHandlers()
    }
  }

  /**
   * Update metadata before state changes (Web.dev best practice)
   */
  private async updateMetadataForTransition(context: TrackTransitionContext): Promise<void> {
    console.log('[AndroidTrackTransition] Updating metadata for transition')

    // Apply manufacturer-specific delay if needed
    if (this.androidConfig.metadataUpdateDelay > 0) {
      await this.delay(this.androidConfig.metadataUpdateDelay)
    }

    // Update MediaSession metadata
    this.mediaSessionManager.updateMetadata({
      title: context.nextTrack.title,
      artist: context.nextTrack.artist,
      album: context.nextTrack.album || 'อัลกุรอาน - Al-Quran',
      artwork: context.nextTrack.artwork || [
        {
          src: '/cover.jpg',
          sizes: '512x512',
          type: 'image/jpeg'
        }
      ]
    })

    // Small delay to ensure metadata is processed (Android requirement)
    await this.delay(50)
  }

  /**
   * Maintain playing state during transition (critical for Android lock screen)
   */
  private async maintainPlayingStateDuringTransition(): Promise<void> {
    console.log('[AndroidTrackTransition] Maintaining playing state during transition')

    // Keep MediaSession in 'playing' state to maintain lock screen presence
    this.mediaSessionManager.updatePlaybackState('playing')

    // Update PlaybackStateManager to indicate transition
    await this.playbackStateManager.updatePlaybackState({
      isPlaying: true,
      isLoading: true,
      isBuffering: true
    })

    // Apply playback state transition delay if configured
    if (this.androidConfig.playbackStateTransitionDelay > 0) {
      await this.delay(this.androidConfig.playbackStateTransitionDelay)
    }
  }

  /**
   * Load new track (this will be called by the audio player)
   */
  private async loadNewTrack(context: TrackTransitionContext): Promise<void> {
    console.log('[AndroidTrackTransition] Loading new track:', context.nextTrack)

    // This method serves as a coordination point
    // The actual audio loading will be handled by the audio player
    // We just ensure the transition context is properly maintained

    // For Android 12+ with strict background limits
    if (this.androidConfig.hasStrictBackgroundLimits && context.backgroundMode) {
      console.log('[AndroidTrackTransition] Applying Android 12+ background optimizations')
      
      // Minimize processing during background mode
      await this.delay(100) // Brief pause to allow system processing
    }
  }

  /**
   * Update position state after successful track load
   */
  private async updatePositionStateAfterTransition(): Promise<void> {
    console.log('[AndroidTrackTransition] Updating position state after transition')

    // Reset position to beginning of new track
    this.mediaSessionManager.updatePositionState({
      duration: 0, // Will be updated when audio loads
      position: 0,
      playbackRate: 1.0
    })
  }

  /**
   * Handle manufacturer-specific requirements
   */
  private async handleManufacturerSpecificRequirements(): Promise<void> {
    switch (this.androidConfig.deviceManufacturer) {
      case 'samsung':
        console.log('[AndroidTrackTransition] Applying Samsung-specific optimizations')
        // Samsung devices sometimes need extra time for MediaSession updates
        await this.delay(100)
        break

      case 'xiaomi':
        console.log('[AndroidTrackTransition] Applying Xiaomi MIUI optimizations')
        // MIUI sometimes loses action handlers, ensure they're still registered
        if (!this.mediaSessionManager.validateActionHandlers()) {
          this.mediaSessionManager.reregisterActionHandlers()
        }
        break

      case 'huawei':
        console.log('[AndroidTrackTransition] Applying Huawei optimizations')
        // Huawei devices may have aggressive power management
        await this.delay(150)
        break

      case 'oneplus':
        console.log('[AndroidTrackTransition] Applying OnePlus optimizations')
        // OnePlus devices generally work well with standard implementation
        break

      default:
        console.log('[AndroidTrackTransition] Using standard Android optimizations')
        break
    }
  }

  /**
   * Attempt recovery from transition failure
   */
  private async attemptTransitionRecovery(context: TrackTransitionContext): Promise<void> {
    console.log('[AndroidTrackTransition] Attempting transition recovery')

    try {
      // Reset MediaSession to a known good state
      this.mediaSessionManager.updatePlaybackState('paused')
      
      // Re-register action handlers
      this.mediaSessionManager.reregisterActionHandlers()
      
      // Update PlaybackStateManager to error state
      await this.playbackStateManager.handleError('Track transition failed, attempting recovery')
      
      // Brief delay before potential retry
      await this.delay(1000)
      
    } catch (recoveryError) {
      console.error('[AndroidTrackTransition] Recovery attempt failed:', recoveryError)
    }
  }

  /**
   * Handle shuffle mode track selection with Android optimizations
   * This method is kept for backward compatibility but delegates to AndroidShuffleManager
   */
  async handleShuffleTransition(
    currentSurahId: number,
    reciterId: number,
    availableSurahs: number[] = []
  ): Promise<TrackTransitionContext | null> {
    console.log('[AndroidTrackTransition] Handling shuffle transition (legacy method)')

    try {
      // Generate list of available surahs (1-114) if not provided
      const surahs = availableSurahs.length > 0 ? availableSurahs : Array.from({ length: 114 }, (_, i) => i + 1)
      
      // Filter out current surah
      const availableForShuffle = surahs.filter(id => id !== currentSurahId)
      
      if (availableForShuffle.length === 0) {
        console.warn('[AndroidTrackTransition] No surahs available for shuffle')
        return null
      }

      // Select random surah
      const randomIndex = Math.floor(Math.random() * availableForShuffle.length)
      const selectedSurahId = availableForShuffle[randomIndex]

      if (!selectedSurahId) {
        throw new Error('Failed to select random surah')
      }

      console.log(`[AndroidTrackTransition] Shuffle selected surah ${selectedSurahId}`)

      // Create transition context
      const context: TrackTransitionContext = {
        currentTrack: {
          surahId: currentSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${currentSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        nextTrack: {
          surahId: selectedSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${selectedSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        playbackMode: 'shuffle',
        transitionReason: 'shuffle',
        lockScreenActive: this.isLockScreenActive(),
        backgroundMode: this.isBackgroundMode()
      }

      return context
    } catch (error) {
      console.error('[AndroidTrackTransition] Shuffle transition failed:', error)
      
      // Fallback to sequential play
      console.log('[AndroidTrackTransition] Falling back to sequential play')
      return this.handleSequentialTransition(currentSurahId, reciterId, 'next')
    }
  }

  /**
   * Handle sequential track transition (next/previous)
   */
  async handleSequentialTransition(
    currentSurahId: number,
    reciterId: number,
    direction: 'next' | 'previous'
  ): Promise<TrackTransitionContext | null> {
    console.log(`[AndroidTrackTransition] Handling ${direction} sequential transition`)

    try {
      let targetSurahId: number

      if (direction === 'next') {
        targetSurahId = currentSurahId >= 114 ? 1 : currentSurahId + 1
      } else {
        targetSurahId = currentSurahId <= 1 ? 114 : currentSurahId - 1
      }

      const context: TrackTransitionContext = {
        currentTrack: {
          surahId: currentSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${currentSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        nextTrack: {
          surahId: targetSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${targetSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        playbackMode: 'autoNext',
        transitionReason: direction === 'next' ? 'user_next' : 'user_previous',
        lockScreenActive: this.isLockScreenActive(),
        backgroundMode: this.isBackgroundMode()
      }

      return context
    } catch (error) {
      console.error('[AndroidTrackTransition] Sequential transition failed:', error)
      return null
    }
  }

  /**
   * Handle loop mode transition (restart current track)
   */
  async handleLoopTransition(
    currentSurahId: number,
    reciterId: number
  ): Promise<TrackTransitionContext | null> {
    console.log('[AndroidTrackTransition] Handling loop transition')

    try {
      const context: TrackTransitionContext = {
        currentTrack: {
          surahId: currentSurahId,
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${currentSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        nextTrack: {
          surahId: currentSurahId, // Same track for loop
          reciterId: reciterId,
          title: `ซูเราะฮ์ ${currentSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        },
        playbackMode: 'loop',
        transitionReason: 'loop',
        lockScreenActive: this.isLockScreenActive(),
        backgroundMode: this.isBackgroundMode()
      }

      return context
    } catch (error) {
      console.error('[AndroidTrackTransition] Loop transition failed:', error)
      return null
    }
  }

  /**
   * Detect if device is currently on lock screen
   */
  private isLockScreenActive(): boolean {
    if (typeof document === 'undefined') return false
    
    // Check if page is hidden (approximation for lock screen)
    return document.hidden || document.visibilityState === 'hidden'
  }

  /**
   * Detect if app is in background mode
   */
  private isBackgroundMode(): boolean {
    if (typeof document === 'undefined') return false
    
    return document.visibilityState === 'hidden'
  }

  /**
   * Set transition timeout to prevent hanging
   */
  private setTransitionTimeout(): void {
    this.clearTransitionTimeout()
    
    this.transitionTimeout = window.setTimeout(() => {
      console.error('[AndroidTrackTransition] Transition timeout reached')
      this.isTransitioning = false
    }, 10000) // 10 second timeout
  }

  /**
   * Clear transition timeout
   */
  private clearTransitionTimeout(): void {
    if (this.transitionTimeout) {
      clearTimeout(this.transitionTimeout)
      this.transitionTimeout = null
    }
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Get current transition status
   */
  isCurrentlyTransitioning(): boolean {
    return this.isTransitioning
  }

  /**
   * Create Android configuration from platform detection
   */
  static createAndroidConfiguration(): AndroidConfiguration {
    if (typeof navigator === 'undefined') {
      return {
        androidVersion: 0,
        deviceManufacturer: 'unknown',
        requiresActionHandlerReregistration: false,
        hasStrictBackgroundLimits: false,
        metadataUpdateDelay: 0,
        playbackStateTransitionDelay: 0,
        supportsWebLocks: false
      }
    }

    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'server-side-rendering'
    
    // Detect Android version
    let androidVersion = 0
    const androidMatch = userAgent.match(/Android (\d+)/)
    if (androidMatch && androidMatch[1]) {
      androidVersion = parseInt(androidMatch[1])
    }

    // Detect device manufacturer
    let deviceManufacturer = 'unknown'
    if (userAgent.includes('Samsung')) deviceManufacturer = 'samsung'
    else if (userAgent.includes('Xiaomi')) deviceManufacturer = 'xiaomi'
    else if (userAgent.includes('Huawei')) deviceManufacturer = 'huawei'
    else if (userAgent.includes('OnePlus')) deviceManufacturer = 'oneplus'

    return {
      androidVersion,
      deviceManufacturer,
      requiresActionHandlerReregistration: deviceManufacturer === 'xiaomi', // MIUI issues
      hasStrictBackgroundLimits: androidVersion >= 12, // Android 12+ restrictions
      metadataUpdateDelay: deviceManufacturer === 'samsung' ? 100 : 0, // Samsung needs delay
      playbackStateTransitionDelay: 0,
      supportsWebLocks: 'locks' in navigator
    }
  }

  /**
   * Execute shuffle transition using AndroidShuffleManager (recommended method)
   */
  async executeShuffleWithManager(
    currentSurahId: number,
    reciterId: number,
    availableSurahs: number[] = []
  ): Promise<TransitionResult> {
    // Import AndroidShuffleManager dynamically to avoid circular dependency
    const { AndroidShuffleManager } = await import('./AndroidShuffleManager')
    const shuffleManager = new AndroidShuffleManager(this)

    try {
      const shuffleResult = await shuffleManager.executeShuffleTransition(
        currentSurahId,
        reciterId,
        {
          availableSurahs: availableSurahs.length > 0 ? availableSurahs : Array.from({ length: 114 }, (_, i) => i + 1),
          excludeCurrentTrack: true,
          maxRetries: 3,
          fallbackToSequential: true
        }
      )

      return {
        success: shuffleResult.success,
        error: shuffleResult.error,
        fallbackUsed: shuffleResult.fallbackUsed,
        transitionTime: shuffleResult.executionTime
      }
    } finally {
      shuffleManager.cleanup()
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.clearTransitionTimeout()
    this.isTransitioning = false
    this.webLocksManager.cleanup()
    console.log('[AndroidTrackTransition] Cleanup complete')
  }
}