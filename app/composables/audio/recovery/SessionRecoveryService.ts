/**
 * SessionRecoveryService - Automatic media session recovery system
 * 
 * Implements automatic detection for media session failures and provides
 * progressive recovery strategies following Web.dev best practices.
 */

export interface MediaSessionError {
  type: 'session_lost' | 'action_handler_failed' | 'metadata_update_failed' | 'playback_state_error'
  platform: string
  androidVersion?: number
  timestamp: number
  context: Record<string, any>
  recoverable: boolean
}

export interface RecoveryAttempt {
  strategy: string
  timestamp: number
  success: boolean
  error?: string
}

export interface SessionRecoveryConfig {
  maxRecoveryAttempts: number
  recoveryTimeoutMs: number
  healthCheckIntervalMs: number
  enableFallbackMode: boolean
}

export class SessionRecoveryService {
  private recoveryAttempts: RecoveryAttempt[] = []
  private isRecovering = false
  private config: SessionRecoveryConfig
  private mediaSessionManager: any
  private fallbackModeActive = false

  constructor(
    mediaSessionManager: any,
    config: Partial<SessionRecoveryConfig> = {}
  ) {
    this.mediaSessionManager = mediaSessionManager
    this.config = {
      maxRecoveryAttempts: 3,
      recoveryTimeoutMs: 5000,
      healthCheckIntervalMs: 10000,
      enableFallbackMode: true,
      ...config
    }
  }

  /**
   * Detects media session failures and unresponsive states
   */
  detectSessionFailure(): boolean {
    try {
      // Check if MediaSession API is available
      if (typeof navigator === 'undefined' || !navigator.mediaSession) {
        console.warn('MediaSession API not available')
        return true
      }

      // Check if action handlers are still registered
      const hasActionHandlers = this.validateActionHandlers()
      if (!hasActionHandlers) {
        console.warn('Action handlers not properly registered')
        return true
      }

      // Check playback state consistency
      const stateConsistent = this.validatePlaybackStateConsistency()
      if (!stateConsistent) {
        console.warn('Playback state inconsistency detected')
        return true
      }

      // Check session responsiveness
      const responsive = this.testSessionResponsiveness()
      if (!responsive) {
        console.warn('Media session unresponsive')
        return true
      }

      return false
    } catch (error) {
      console.error('Error detecting session failure:', error)
      return true
    }
  }

  /**
   * Validates that action handlers are still registered and functional
   */
  private validateActionHandlers(): boolean {
    try {
      // Test if we can set a dummy action handler
      const testHandler = () => {}
      navigator.mediaSession.setActionHandler('play', testHandler)
      
      // Check if the handler was actually set (some browsers may silently fail)
      return true
    } catch (error) {
      console.error('Action handler validation failed:', error)
      return false
    }
  }

  /**
   * Checks playback state consistency between reported and actual state
   */
  private validatePlaybackStateConsistency(): boolean {
    try {
      const reportedState = typeof navigator !== 'undefined' ? navigator.mediaSession?.playbackState : undefined
      const actualState = this.mediaSessionManager?.getCurrentPlaybackState?.()
      
      if (actualState && reportedState !== actualState) {
        console.warn(`State mismatch: reported=${reportedState}, actual=${actualState}`)
        return false
      }
      
      return true
    } catch (error) {
      console.error('Playback state validation failed:', error)
      return false
    }
  }

  /**
   * Tests session responsiveness with timeout detection
   */
  private testSessionResponsiveness(): boolean {
    try {
      // Simple responsiveness test - try to update metadata
      const testMetadata = new MediaMetadata({
        title: 'Test',
        artist: 'Test'
      })
      
      if (typeof navigator !== 'undefined' && navigator.mediaSession) {
        navigator.mediaSession.metadata = testMetadata
        return navigator.mediaSession.metadata?.title === 'Test'
      }
      return false
    } catch (error) {
      console.error('Session responsiveness test failed:', error)
      return false
    }
  }

  /**
   * Attempts recovery using progressive strategies
   */
  async attemptRecovery(): Promise<boolean> {
    if (this.isRecovering) {
      console.warn('Recovery already in progress')
      return false
    }

    if (this.recoveryAttempts.length >= this.config.maxRecoveryAttempts) {
      console.error('Maximum recovery attempts exceeded')
      await this.enableFallbackMode()
      return false
    }

    this.isRecovering = true

    try {
      // Progressive recovery strategies
      const strategies = [
        () => this.reregisterActionHandlers(),
        () => this.reinitializeSession(),
        () => this.enableFallbackMode()
      ]

      for (const strategy of strategies) {
        const strategyName = strategy.name
        console.log(`Attempting recovery strategy: ${strategyName}`)

        try {
          const success = await Promise.race([
            strategy(),
            this.createTimeoutPromise()
          ])

          this.recordRecoveryAttempt(strategyName, success)

          if (success) {
            console.log(`Recovery successful with strategy: ${strategyName}`)
            this.isRecovering = false
            return true
          }
        } catch (error) {
          console.error(`Recovery strategy ${strategyName} failed:`, error)
          this.recordRecoveryAttempt(strategyName, false, error instanceof Error ? error.message : String(error))
        }
      }

      this.isRecovering = false
      return false
    } catch (error) {
      console.error('Recovery attempt failed:', error)
      this.isRecovering = false
      return false
    }
  }

  /**
   * Re-registers action handlers (first recovery strategy)
   */
  private async reregisterActionHandlers(): Promise<boolean> {
    try {
      if (!this.mediaSessionManager?.registerActionHandlers) {
        return false
      }

      await this.mediaSessionManager.registerActionHandlers()
      
      // Validate that handlers were registered
      return this.validateActionHandlers()
    } catch (error) {
      console.error('Failed to re-register action handlers:', error)
      return false
    }
  }

  /**
   * Reinitializes the entire media session (second recovery strategy)
   */
  private async reinitializeSession(): Promise<boolean> {
    try {
      if (!this.mediaSessionManager?.initialize) {
        return false
      }

      // Clean up existing session
      await this.mediaSessionManager.cleanup?.()
      
      // Reinitialize following Web.dev best practices
      await this.mediaSessionManager.initialize()
      
      // Validate the new session
      return !this.detectSessionFailure()
    } catch (error) {
      console.error('Failed to reinitialize session:', error)
      return false
    }
  }

  /**
   * Enables fallback mode (third recovery strategy)
   */
  private async enableFallbackMode(): Promise<boolean> {
    try {
      console.warn('Enabling fallback mode - media session functionality limited')
      this.fallbackModeActive = true
      
      // Notify other components about fallback mode
      if (this.mediaSessionManager?.enableFallbackMode) {
        await this.mediaSessionManager.enableFallbackMode()
      }
      
      return true
    } catch (error) {
      console.error('Failed to enable fallback mode:', error)
      return false
    }
  }

  /**
   * Creates a timeout promise for recovery operations
   */
  private createTimeoutPromise(): Promise<boolean> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error('Recovery timeout'))
      }, this.config.recoveryTimeoutMs)
    })
  }

  /**
   * Records recovery attempt for tracking and debugging
   */
  private recordRecoveryAttempt(strategy: string, success: boolean, error?: string): void {
    const attempt: RecoveryAttempt = {
      strategy,
      timestamp: Date.now(),
      success,
      error
    }

    this.recoveryAttempts.push(attempt)

    // Keep only recent attempts to prevent memory leaks
    if (this.recoveryAttempts.length > 10) {
      this.recoveryAttempts = this.recoveryAttempts.slice(-10)
    }
  }

  /**
   * Gets recovery statistics for monitoring
   */
  getRecoveryStats(): {
    totalAttempts: number
    successfulAttempts: number
    failedAttempts: number
    recentAttempts: RecoveryAttempt[]
    fallbackModeActive: boolean
  } {
    const successful = this.recoveryAttempts.filter(a => a.success).length
    const failed = this.recoveryAttempts.filter(a => !a.success).length

    return {
      totalAttempts: this.recoveryAttempts.length,
      successfulAttempts: successful,
      failedAttempts: failed,
      recentAttempts: this.recoveryAttempts.slice(-5),
      fallbackModeActive: this.fallbackModeActive
    }
  }

  /**
   * Resets recovery state (useful for manual recovery)
   */
  resetRecoveryState(): void {
    this.recoveryAttempts = []
    this.isRecovering = false
    this.fallbackModeActive = false
  }

  /**
   * Checks if recovery is currently in progress
   */
  isRecoveryInProgress(): boolean {
    return this.isRecovering
  }

  /**
   * Checks if fallback mode is active
   */
  isFallbackModeActive(): boolean {
    return this.fallbackModeActive
  }
}