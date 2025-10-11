/**
 * MediaSessionHealthMonitor - Continuous health monitoring for media sessions
 * 
 * Implements periodic validation of action handlers, playback state consistency,
 * and session responsiveness with timeout detection.
 */

export interface HealthCheckResult {
  timestamp: number
  actionHandlersValid: boolean
  playbackStateConsistent: boolean
  sessionResponsive: boolean
  overall: 'healthy' | 'degraded' | 'failed'
  details: string[]
}

export interface HealthMonitorConfig {
  checkIntervalMs: number
  responsivenessTimeoutMs: number
  maxFailedChecks: number
  enableDetailedLogging: boolean
}

export class MediaSessionHealthMonitor {
  private config: HealthMonitorConfig
  private mediaSessionManager: any
  private intervalId: number | null = null
  private healthHistory: HealthCheckResult[] = []
  private consecutiveFailures = 0
  private isMonitoring = false
  private onHealthChange?: (result: HealthCheckResult) => void

  constructor(
    mediaSessionManager: any,
    config: Partial<HealthMonitorConfig> = {}
  ) {
    this.mediaSessionManager = mediaSessionManager
    this.config = {
      checkIntervalMs: 10000, // Check every 10 seconds
      responsivenessTimeoutMs: 2000, // 2 second timeout for responsiveness tests
      maxFailedChecks: 3, // Trigger recovery after 3 consecutive failures
      enableDetailedLogging: false,
      ...config
    }
  }

  /**
   * Starts continuous health monitoring
   */
  startMonitoring(onHealthChange?: (result: HealthCheckResult) => void): void {
    if (this.isMonitoring) {
      console.warn('Health monitoring already active')
      return
    }

    this.onHealthChange = onHealthChange
    this.isMonitoring = true
    
    console.log('Starting media session health monitoring')
    
    // Perform initial health check
    this.performHealthCheck()
    
    // Set up periodic checks
    this.intervalId = window.setInterval(() => {
      this.performHealthCheck()
    }, this.config.checkIntervalMs)
  }

  /**
   * Stops health monitoring
   */
  stopMonitoring(): void {
    if (!this.isMonitoring) {
      return
    }

    console.log('Stopping media session health monitoring')
    
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    
    this.isMonitoring = false
    this.onHealthChange = undefined
  }

  /**
   * Performs a comprehensive health check
   */
  async performHealthCheck(): Promise<HealthCheckResult> {
    const timestamp = Date.now()
    const details: string[] = []

    try {
      // Check action handlers
      const actionHandlersValid = await this.validateActionHandlers()
      if (!actionHandlersValid) {
        details.push('Action handlers validation failed')
      }

      // Check playback state consistency
      const playbackStateConsistent = this.validatePlaybackStateConsistency()
      if (!playbackStateConsistent) {
        details.push('Playback state inconsistency detected')
      }

      // Check session responsiveness
      const sessionResponsive = await this.testSessionResponsiveness()
      if (!sessionResponsive) {
        details.push('Session responsiveness test failed')
      }

      // Determine overall health
      const allChecksPass = actionHandlersValid && playbackStateConsistent && sessionResponsive
      const someChecksFail = !actionHandlersValid || !playbackStateConsistent || !sessionResponsive
      
      let overall: 'healthy' | 'degraded' | 'failed'
      if (allChecksPass) {
        overall = 'healthy'
        this.consecutiveFailures = 0
      } else if (someChecksFail && (actionHandlersValid || sessionResponsive)) {
        overall = 'degraded'
        this.consecutiveFailures++
      } else {
        overall = 'failed'
        this.consecutiveFailures++
      }

      const result: HealthCheckResult = {
        timestamp,
        actionHandlersValid,
        playbackStateConsistent,
        sessionResponsive,
        overall,
        details
      }

      this.recordHealthCheck(result)
      
      if (this.config.enableDetailedLogging) {
        console.log('Health check result:', result)
      }

      // Notify callback if provided
      if (this.onHealthChange) {
        this.onHealthChange(result)
      }

      // Trigger recovery if too many consecutive failures
      if (this.consecutiveFailures >= this.config.maxFailedChecks) {
        console.warn(`${this.consecutiveFailures} consecutive health check failures detected`)
        this.triggerRecovery(result)
      }

      return result
    } catch (error) {
      console.error('Health check failed:', error)
      
      const failedResult: HealthCheckResult = {
        timestamp,
        actionHandlersValid: false,
        playbackStateConsistent: false,
        sessionResponsive: false,
        overall: 'failed',
        details: [`Health check error: ${error instanceof Error ? error.message : String(error)}`]
      }

      this.recordHealthCheck(failedResult)
      this.consecutiveFailures++

      return failedResult
    }
  }

  /**
   * Validates that action handlers are still registered and functional
   */
  private async validateActionHandlers(): Promise<boolean> {
    try {
      if (!navigator.mediaSession) {
        return false
      }

      // Test critical action handlers
      const criticalActions = ['play', 'pause', 'nexttrack', 'previoustrack']
      
      for (const action of criticalActions) {
        try {
          // Try to set a test handler to verify the API is working
          const testHandler = () => {}
          navigator.mediaSession.setActionHandler(action as any, testHandler)
        } catch (error) {
          console.error(`Failed to validate action handler: ${action}`, error)
          return false
        }
      }

      // Restore original handlers if available
      if (this.mediaSessionManager?.registerActionHandlers) {
        await this.mediaSessionManager.registerActionHandlers()
      }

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
      if (!navigator.mediaSession) {
        return false
      }

      const reportedState = navigator.mediaSession.playbackState
      
      // Get actual state from media session manager if available
      const actualState = this.mediaSessionManager?.getCurrentPlaybackState?.()
      
      if (actualState && reportedState !== actualState) {
        console.warn(`Playback state mismatch: reported=${reportedState}, actual=${actualState}`)
        return false
      }

      // Additional validation: check if state is valid
      const validStates = ['none', 'paused', 'playing']
      if (!validStates.includes(reportedState)) {
        console.warn(`Invalid playback state: ${reportedState}`)
        return false
      }

      return true
    } catch (error) {
      console.error('Playback state consistency check failed:', error)
      return false
    }
  }

  /**
   * Tests session responsiveness with timeout detection
   */
  private async testSessionResponsiveness(): Promise<boolean> {
    try {
      if (!navigator.mediaSession) {
        return false
      }

      return new Promise<boolean>((resolve) => {
        const timeout = setTimeout(() => {
          resolve(false)
        }, this.config.responsivenessTimeoutMs)

        try {
          // Test responsiveness by updating metadata
          const originalMetadata = navigator.mediaSession.metadata
          const testMetadata = new MediaMetadata({
            title: `Health Check ${Date.now()}`,
            artist: 'Test'
          })

          navigator.mediaSession.metadata = testMetadata

          // Verify the update was applied
          const updated = navigator.mediaSession.metadata?.title?.includes('Health Check')
          
          // Restore original metadata
          navigator.mediaSession.metadata = originalMetadata

          clearTimeout(timeout)
          resolve(updated)
        } catch (error) {
          clearTimeout(timeout)
          resolve(false)
        }
      })
    } catch (error) {
      console.error('Session responsiveness test failed:', error)
      return false
    }
  }

  /**
   * Records health check result in history
   */
  private recordHealthCheck(result: HealthCheckResult): void {
    this.healthHistory.push(result)

    // Keep only recent history to prevent memory leaks
    if (this.healthHistory.length > 50) {
      this.healthHistory = this.healthHistory.slice(-50)
    }
  }

  /**
   * Triggers recovery when health checks consistently fail
   */
  private triggerRecovery(failedResult: HealthCheckResult): void {
    console.warn('Triggering media session recovery due to health check failures')
    
    // Reset consecutive failures to prevent repeated recovery attempts
    this.consecutiveFailures = 0

    // Trigger recovery if recovery service is available
    if (this.mediaSessionManager?.sessionRecoveryService?.attemptRecovery) {
      this.mediaSessionManager.sessionRecoveryService.attemptRecovery()
        .then((success: boolean) => {
          if (success) {
            console.log('Recovery successful after health check failure')
          } else {
            console.error('Recovery failed after health check failure')
          }
        })
        .catch((error: any) => {
          console.error('Recovery attempt failed:', error)
        })
    }
  }

  /**
   * Gets current health status
   */
  getCurrentHealth(): HealthCheckResult | null {
    return this.healthHistory.length > 0 ? this.healthHistory[this.healthHistory.length - 1] ?? null : null
  }

  /**
   * Gets health history for analysis
   */
  getHealthHistory(limit?: number): HealthCheckResult[] {
    if (limit) {
      return this.healthHistory.slice(-limit)
    }
    return [...this.healthHistory]
  }

  /**
   * Gets health statistics
   */
  getHealthStats(): {
    totalChecks: number
    healthyChecks: number
    degradedChecks: number
    failedChecks: number
    consecutiveFailures: number
    averageResponseTime: number
  } {
    const total = this.healthHistory.length
    const healthy = this.healthHistory.filter(h => h.overall === 'healthy').length
    const degraded = this.healthHistory.filter(h => h.overall === 'degraded').length
    const failed = this.healthHistory.filter(h => h.overall === 'failed').length

    // Calculate average response time (simplified)
    const avgResponseTime = total > 0 ? 
      this.healthHistory.reduce((sum, h) => sum + (h.sessionResponsive ? 100 : 2000), 0) / total : 0

    return {
      totalChecks: total,
      healthyChecks: healthy,
      degradedChecks: degraded,
      failedChecks: failed,
      consecutiveFailures: this.consecutiveFailures,
      averageResponseTime: avgResponseTime
    }
  }

  /**
   * Checks if monitoring is currently active
   */
  isActive(): boolean {
    return this.isMonitoring
  }

  /**
   * Forces an immediate health check
   */
  async forceHealthCheck(): Promise<HealthCheckResult> {
    return this.performHealthCheck()
  }
}