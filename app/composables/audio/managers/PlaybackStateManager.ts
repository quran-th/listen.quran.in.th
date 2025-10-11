/**
 * PlaybackStateManager - Handles proper playback state management following Web.dev guidelines
 * 
 * Key principles:
 * 1. Update playback state immediately when starting/pausing (Web.dev recommendation)
 * 2. Ensure metadata is updated before playback state changes (MDN guideline)
 * 3. Add proper state validation and error handling
 * 4. Maintain state consistency between audio element and MediaSession
 */

import type { MediaSessionManager } from '../media-session/MediaSessionManager'

export interface PlaybackStateContext {
  isPlaying: boolean
  isLoading: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  playbackRate: number
  hasError: boolean
  errorMessage?: string
}

export interface TrackMetadata {
  title: string
  artist: string
  album?: string
  artwork?: MediaImage[]
}

export class PlaybackStateManager {
  private mediaSessionManager: MediaSessionManager
  private currentState: PlaybackStateContext
  private pendingStateChange: MediaSessionPlaybackState | null = null
  private stateChangeTimeout: number | null = null

  constructor(mediaSessionManager: MediaSessionManager) {
    this.mediaSessionManager = mediaSessionManager
    this.currentState = {
      isPlaying: false,
      isLoading: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1.0,
      hasError: false
    }
  }

  /**
   * Update playback state following Web.dev best practices:
   * 1. Validate state transition
   * 2. Update metadata first (if provided)
   * 3. Update playback state immediately
   * 4. Handle platform-specific timing requirements
   */
  async updatePlaybackState(
    newState: Partial<PlaybackStateContext>,
    metadata?: TrackMetadata
  ): Promise<void> {
    try {
      // Validate state transition
      if (!this.isValidStateTransition(newState)) {
        console.warn('[PlaybackStateManager] Invalid state transition:', newState)
        return
      }

      // Update internal state
      this.currentState = { ...this.currentState, ...newState }

      // Step 1: Update metadata BEFORE playback state (MDN guideline)
      if (metadata) {
        this.mediaSessionManager.updateMetadata(metadata)
        
        // Small delay for metadata to register (Android requirement)
        await this.waitForMetadataUpdate()
      }

      // Step 2: Determine MediaSession playback state
      const mediaSessionState = this.determineMediaSessionState()

      // Step 3: Update playback state immediately (Web.dev recommendation)
      if (mediaSessionState !== this.pendingStateChange) {
        this.mediaSessionManager.updatePlaybackState(mediaSessionState)
        this.pendingStateChange = mediaSessionState
        
        console.log(`[PlaybackStateManager] Updated state: ${mediaSessionState}`, this.currentState)
      }

      // Step 4: Update position state if playing
      if (this.currentState.isPlaying && !this.currentState.isLoading) {
        this.updatePositionState()
      }

    } catch (error) {
      console.error('[PlaybackStateManager] Failed to update playback state:', error)
      this.handleStateUpdateError(error)
    }
  }

  /**
   * Handle play action with proper state sequence
   */
  async handlePlay(metadata?: TrackMetadata): Promise<void> {
    console.log('[PlaybackStateManager] Handling play action')
    
    // Update to playing state immediately (Web.dev recommendation)
    await this.updatePlaybackState(
      {
        isPlaying: true,
        isBuffering: false,
        hasError: false,
        errorMessage: undefined
      },
      metadata
    )
  }

  /**
   * Handle pause action with proper state sequence
   */
  async handlePause(): Promise<void> {
    console.log('[PlaybackStateManager] Handling pause action')
    
    await this.updatePlaybackState({
      isPlaying: false,
      isBuffering: false
    })
  }

  /**
   * Handle loading state with proper feedback
   */
  async handleLoading(metadata?: TrackMetadata): Promise<void> {
    console.log('[PlaybackStateManager] Handling loading state')
    
    await this.updatePlaybackState(
      {
        isLoading: true,
        isPlaying: false,
        isBuffering: true,
        hasError: false,
        errorMessage: undefined
      },
      metadata
    )
  }

  /**
   * Handle buffering state
   */
  async handleBuffering(): Promise<void> {
    console.log('[PlaybackStateManager] Handling buffering state')
    
    await this.updatePlaybackState({
      isBuffering: true
    })
  }

  /**
   * Handle error state with proper cleanup
   */
  async handleError(error: string): Promise<void> {
    console.error('[PlaybackStateManager] Handling error state:', error)
    
    await this.updatePlaybackState({
      isPlaying: false,
      isLoading: false,
      isBuffering: false,
      hasError: true,
      errorMessage: error
    })

    // Set MediaSession to paused state on error
    this.mediaSessionManager.updatePlaybackState('paused')
  }

  /**
   * Handle track end with proper state transition
   */
  async handleTrackEnd(): Promise<void> {
    console.log('[PlaybackStateManager] Handling track end')
    
    await this.updatePlaybackState({
      isPlaying: false,
      isBuffering: false,
      currentTime: this.currentState.duration
    })

    // Set MediaSession to paused to trigger auto-progression
    this.mediaSessionManager.updatePlaybackState('paused')
  }

  /**
   * Update time and duration information
   */
  updateTimeInfo(currentTime: number, duration: number): void {
    if (!isFinite(currentTime) || !isFinite(duration)) {
      console.warn('[PlaybackStateManager] Invalid time info:', { currentTime, duration })
      return
    }

    this.currentState.currentTime = currentTime
    this.currentState.duration = duration

    // Update position state if playing
    if (this.currentState.isPlaying && !this.currentState.isLoading) {
      this.updatePositionState()
    }
  }

  /**
   * Update playback rate
   */
  updatePlaybackRate(rate: number): void {
    if (!isFinite(rate) || rate <= 0) {
      console.warn('[PlaybackStateManager] Invalid playback rate:', rate)
      return
    }

    this.currentState.playbackRate = rate
    
    // Update position state with new rate
    if (this.currentState.isPlaying) {
      this.updatePositionState()
    }
  }

  /**
   * Get current playback state
   */
  getCurrentState(): PlaybackStateContext {
    return { ...this.currentState }
  }

  /**
   * Validate state transition logic
   */
  private isValidStateTransition(newState: Partial<PlaybackStateContext>): boolean {
    // Can't be playing and loading at the same time
    if (newState.isPlaying && newState.isLoading) {
      return false
    }

    // Can't have negative time values
    if (newState.currentTime !== undefined && newState.currentTime < 0) {
      return false
    }

    if (newState.duration !== undefined && newState.duration < 0) {
      return false
    }

    // Playback rate must be positive
    if (newState.playbackRate !== undefined && newState.playbackRate <= 0) {
      return false
    }

    return true
  }

  /**
   * Determine appropriate MediaSession playback state
   */
  private determineMediaSessionState(): MediaSessionPlaybackState {
    if (this.currentState.hasError) {
      return 'paused'
    }

    if (this.currentState.isLoading || this.currentState.isBuffering) {
      // Return 'playing' if we're loading/buffering but intend to play
      // This maintains MediaSession continuity during transitions
      return this.currentState.isPlaying ? 'playing' : 'paused'
    }

    if (this.currentState.isPlaying) {
      return 'playing'
    }

    return 'paused'
  }

  /**
   * Update MediaSession position state
   */
  private updatePositionState(): void {
    if (this.currentState.duration > 0) {
      this.mediaSessionManager.updatePositionState({
        duration: this.currentState.duration,
        position: this.currentState.currentTime,
        playbackRate: this.currentState.playbackRate
      })
    }
  }

  /**
   * Wait for metadata to register (Android requirement)
   */
  private async waitForMetadataUpdate(): Promise<void> {
    // Small delay to ensure metadata is processed before state change
    return new Promise(resolve => setTimeout(resolve, 50))
  }

  /**
   * Handle state update errors
   */
  private handleStateUpdateError(error: unknown): void {
    console.error('[PlaybackStateManager] State update error:', error)
    
    // Try to recover by setting a safe state
    try {
      this.mediaSessionManager.updatePlaybackState('paused')
      this.currentState.hasError = true
      this.currentState.errorMessage = error instanceof Error ? error.message : 'Unknown error'
    } catch (recoveryError) {
      console.error('[PlaybackStateManager] Failed to recover from state error:', recoveryError)
    }
  }

  /**
   * Clear any pending state changes
   */
  clearPendingStateChanges(): void {
    if (this.stateChangeTimeout) {
      clearTimeout(this.stateChangeTimeout)
      this.stateChangeTimeout = null
    }
    this.pendingStateChange = null
  }

  /**
   * Reset state manager
   */
  reset(): void {
    this.clearPendingStateChanges()
    
    this.currentState = {
      isPlaying: false,
      isLoading: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1.0,
      hasError: false
    }

    this.mediaSessionManager.updatePlaybackState('none')
    console.log('[PlaybackStateManager] State reset')
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.clearPendingStateChanges()
    console.log('[PlaybackStateManager] Cleanup complete')
  }
}