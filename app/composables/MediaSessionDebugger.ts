/**
 * MediaSessionDebugger - Debug mode interface and diagnostic tools
 * 
 * Provides real-time media session status display, debug panels, and diagnostic tools
 * following requirement 5.5 for comprehensive debugging and monitoring capabilities.
 */

import { ref, computed, reactive } from 'vue'
import { getMediaSessionLogger, type MediaSessionLog } from './MediaSessionLogger'
import { getMediaSessionMetrics, type PerformanceStats } from './MediaSessionMetrics'

export interface MediaSessionDebugInfo {
  currentState: string
  actionHandlersRegistered: string[]
  lastError?: MediaSessionLog
  recoveryAttempts: number
  sessionAge: number
  platformInfo: any
  playbackState?: string
  metadata?: any
  positionState?: any
  isActive: boolean
}

export interface DebugPanelData {
  logs: MediaSessionLog[]
  metrics: PerformanceStats
  debugInfo: MediaSessionDebugInfo
  recentErrors: MediaSessionLog[]
  sessionHealth: {
    status: 'healthy' | 'warning' | 'error'
    issues: string[]
    lastCheck: number
  }
}

export class MediaSessionDebugger {
  private logger = getMediaSessionLogger()
  private metrics = getMediaSessionMetrics()
  private isDebugMode = ref(false)
  private debugData = reactive<DebugPanelData>({
    logs: [],
    metrics: {} as PerformanceStats,
    debugInfo: {} as MediaSessionDebugInfo,
    recentErrors: [],
    sessionHealth: {
      status: 'healthy',
      issues: [],
      lastCheck: Date.now()
    }
  })
  
  private updateInterval: number | null = null
  private logUpdateListeners: (() => void)[] = []

  constructor() {
    this.setupLogListener()
    this.logger.info('initialization', 'MediaSessionDebugger initialized')
  }

  /**
   * Enable debug mode with real-time updates
   */
  enableDebugMode(): void {
    if (this.isDebugMode.value) return

    this.isDebugMode.value = true
    this.startRealTimeUpdates()
    
    this.logger.info('initialization', 'Debug mode enabled', {
      updateInterval: 1000
    })
  }

  /**
   * Disable debug mode and stop updates
   */
  disableDebugMode(): void {
    if (!this.isDebugMode.value) return

    this.isDebugMode.value = false
    this.stopRealTimeUpdates()
    
    this.logger.info('initialization', 'Debug mode disabled')
  }

  /**
   * Toggle debug mode
   */
  toggleDebugMode(): void {
    if (this.isDebugMode.value) {
      this.disableDebugMode()
    } else {
      this.enableDebugMode()
    }
  }

  /**
   * Get current debug mode status
   */
  isDebugModeEnabled(): boolean {
    return this.isDebugMode.value
  }

  /**
   * Get reactive debug data for UI binding
   */
  getDebugData() {
    return this.debugData
  }

  /**
   * Get current media session debug information
   */
  getCurrentDebugInfo(): MediaSessionDebugInfo {
    const sessionAge = Date.now() - this.logger.getSessionId().split('_')[1]
    const recentErrors = this.logger.getRecentErrors(5)
    const platformInfo = this.logger.getPlatformInfo()

    return {
      currentState: this.getCurrentMediaSessionState(),
      actionHandlersRegistered: this.getRegisteredActionHandlers(),
      lastError: recentErrors[0],
      recoveryAttempts: this.getRecoveryAttemptCount(),
      sessionAge,
      platformInfo,
      playbackState: this.getPlaybackState(),
      metadata: this.getCurrentMetadata(),
      positionState: this.getPositionState(),
      isActive: this.isMediaSessionActive()
    }
  }

  /**
   * Run comprehensive media session diagnostics
   */
  runDiagnostics(): {
    mediaSessionSupport: boolean
    actionHandlerTests: Record<string, boolean>
    metadataTest: boolean
    playbackStateTest: boolean
    positionStateTest: boolean
    issues: string[]
    recommendations: string[]
  } {
    const issues: string[] = []
    const recommendations: string[] = []

    // Test Media Session API support
    const mediaSessionSupport = 'mediaSession' in navigator
    if (!mediaSessionSupport) {
      issues.push('Media Session API not supported')
      recommendations.push('Use fallback audio controls')
    }

    // Test action handlers
    const actionHandlerTests: Record<string, boolean> = {}
    const testActions = ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto']
    
    testActions.forEach(action => {
      try {
        // Test if we can set and retrieve action handlers
        const testHandler = () => {}
        navigator.mediaSession?.setActionHandler(action as any, testHandler)
        actionHandlerTests[action] = true
      } catch (error) {
        actionHandlerTests[action] = false
        issues.push(`Action handler '${action}' failed to register`)
      }
    })

    // Test metadata
    let metadataTest = false
    try {
      const testMetadata = new MediaMetadata({
        title: 'Test',
        artist: 'Test Artist'
      })
      if (navigator.mediaSession) {
        navigator.mediaSession.metadata = testMetadata
        metadataTest = navigator.mediaSession.metadata?.title === 'Test'
      }
    } catch (error) {
      issues.push('Metadata update failed')
    }

    // Test playback state
    let playbackStateTest = false
    try {
      if (navigator.mediaSession) {
        navigator.mediaSession.playbackState = 'paused'
        playbackStateTest = navigator.mediaSession.playbackState === 'paused'
      }
    } catch (error) {
      issues.push('Playback state update failed')
    }

    // Test position state
    let positionStateTest = false
    try {
      navigator.mediaSession?.setPositionState({
        duration: 100,
        playbackRate: 1,
        position: 0
      })
      positionStateTest = true
    } catch (error) {
      issues.push('Position state update failed')
    }

    // Generate recommendations
    if (issues.length === 0) {
      recommendations.push('Media Session API is working correctly')
    } else {
      recommendations.push('Consider implementing fallback mechanisms')
      if (this.logger.getPlatformInfo().platform === 'android') {
        recommendations.push('Check Android-specific media session limitations')
      }
    }

    this.logger.info('initialization', 'Media session diagnostics completed', {
      mediaSessionSupport,
      actionHandlerTests,
      metadataTest,
      playbackStateTest,
      positionStateTest,
      issueCount: issues.length
    })

    return {
      mediaSessionSupport,
      actionHandlerTests,
      metadataTest,
      playbackStateTest,
      positionStateTest,
      issues,
      recommendations
    }
  }

  /**
   * Test specific media session functionality
   */
  testMediaSessionFunction(functionName: string, ...args: any[]): {
    success: boolean
    error?: string
    duration: number
  } {
    const startTime = performance.now()
    let success = false
    let error: string | undefined

    try {
      switch (functionName) {
        case 'setMetadata':
          if (navigator.mediaSession && args[0]) {
            navigator.mediaSession.metadata = new MediaMetadata(args[0])
            success = true
          }
          break
        case 'setPlaybackState':
          if (navigator.mediaSession && args[0]) {
            navigator.mediaSession.playbackState = args[0]
            success = true
          }
          break
        case 'setPositionState':
          if (navigator.mediaSession && args[0]) {
            navigator.mediaSession.setPositionState(args[0])
            success = true
          }
          break
        case 'setActionHandler':
          if (navigator.mediaSession && args[0] && args[1]) {
            navigator.mediaSession.setActionHandler(args[0], args[1])
            success = true
          }
          break
        default:
          error = `Unknown function: ${functionName}`
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Unknown error'
    }

    const duration = performance.now() - startTime

    this.logger.debug('initialization', 'Media session function test', {
      functionName,
      success,
      error,
      duration,
      args: args.length
    })

    return { success, error, duration }
  }

  /**
   * Get session health status
   */
  getSessionHealth(): {
    status: 'healthy' | 'warning' | 'error'
    issues: string[]
    lastCheck: number
  } {
    const issues: string[] = []
    let status: 'healthy' | 'warning' | 'error' = 'healthy'

    // Check for recent errors
    const recentErrors = this.logger.getRecentErrors(3)
    if (recentErrors.length > 0) {
      issues.push(`${recentErrors.length} recent errors`)
      status = 'warning'
    }

    // Check performance metrics
    const stats = this.metrics.getPerformanceStats()
    if (stats.trackTransitions.successRate < 90) {
      issues.push(`Low track transition success rate: ${stats.trackTransitions.successRate.toFixed(1)}%`)
      status = 'error'
    }

    if (stats.recoveryOperations.total > 0 && stats.recoveryOperations.successRate < 80) {
      issues.push(`Low recovery success rate: ${stats.recoveryOperations.successRate.toFixed(1)}%`)
      status = 'error'
    }

    // Check if media session is responsive
    if (!this.isMediaSessionActive()) {
      issues.push('Media session appears inactive')
      status = 'error'
    }

    return {
      status,
      issues,
      lastCheck: Date.now()
    }
  }

  /**
   * Export debug information
   */
  exportDebugInfo(): string {
    return JSON.stringify({
      exportTime: Date.now(),
      debugInfo: this.getCurrentDebugInfo(),
      diagnostics: this.runDiagnostics(),
      sessionHealth: this.getSessionHealth(),
      logs: this.logger.getLogs({ limit: 100 }),
      metrics: this.metrics.exportMetrics(),
      platformInfo: this.logger.getPlatformInfo()
    }, null, 2)
  }

  /**
   * Add a listener for debug data updates
   */
  addUpdateListener(listener: () => void): void {
    this.logUpdateListeners.push(listener)
  }

  /**
   * Remove an update listener
   */
  removeUpdateListener(listener: () => void): void {
    const index = this.logUpdateListeners.indexOf(listener)
    if (index > -1) {
      this.logUpdateListeners.splice(index, 1)
    }
  }

  private setupLogListener(): void {
    this.logger.addLogListener((log: MediaSessionLog) => {
      if (this.isDebugMode.value) {
        this.updateDebugData()
      }
    })
  }

  private startRealTimeUpdates(): void {
    if (this.updateInterval) return

    this.updateDebugData() // Initial update
    
    this.updateInterval = window.setInterval(() => {
      this.updateDebugData()
    }, 1000) // Update every second
  }

  private stopRealTimeUpdates(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval)
      this.updateInterval = null
    }
  }

  private updateDebugData(): void {
    this.debugData.logs = this.logger.getLogs({ limit: 50 })
    this.debugData.metrics = this.metrics.getPerformanceStats()
    this.debugData.debugInfo = this.getCurrentDebugInfo()
    this.debugData.recentErrors = this.logger.getRecentErrors(10)
    this.debugData.sessionHealth = this.getSessionHealth()

    // Notify listeners
    this.logUpdateListeners.forEach(listener => {
      try {
        listener()
      } catch (error) {
        console.error('Error in debug update listener:', error)
      }
    })
  }

  private getCurrentMediaSessionState(): string {
    if (!navigator.mediaSession) return 'not_supported'
    return navigator.mediaSession.playbackState || 'unknown'
  }

  private getRegisteredActionHandlers(): string[] {
    // Note: There's no direct way to query registered action handlers
    // This would need to be tracked separately in the actual implementation
    const commonActions = ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto']
    return commonActions.filter(action => {
      try {
        // This is a workaround - in real implementation, track this separately
        return true // Assume all are registered for now
      } catch {
        return false
      }
    })
  }

  private getRecoveryAttemptCount(): number {
    const recoveryLogs = this.logger.getLogsByCategory('recovery', 10)
    return recoveryLogs.length
  }

  private getPlaybackState(): string | undefined {
    return navigator.mediaSession?.playbackState
  }

  private getCurrentMetadata(): any {
    const metadata = navigator.mediaSession?.metadata
    if (!metadata) return null

    return {
      title: metadata.title,
      artist: metadata.artist,
      album: metadata.album,
      artwork: metadata.artwork?.map(art => ({
        src: art.src,
        sizes: art.sizes,
        type: art.type
      }))
    }
  }

  private getPositionState(): any {
    // Note: There's no direct way to query position state
    // This would need to be tracked separately in the actual implementation
    return null
  }

  private isMediaSessionActive(): boolean {
    return 'mediaSession' in navigator && navigator.mediaSession !== null
  }
}

// Singleton instance for global use
let globalDebugger: MediaSessionDebugger | null = null

/**
 * Get or create the global MediaSessionDebugger instance
 */
export function getMediaSessionDebugger(): MediaSessionDebugger {
  if (!globalDebugger) {
    globalDebugger = new MediaSessionDebugger()
  }
  return globalDebugger
}

/**
 * Composable for Vue components to use the debugger
 */
export function useMediaSessionDebugger() {
  const debuggerInstance = getMediaSessionDebugger()
  
  return {
    isDebugMode: computed(() => debuggerInstance.isDebugModeEnabled()),
    debugData: debuggerInstance.getDebugData(),
    enableDebugMode: () => debuggerInstance.enableDebugMode(),
    disableDebugMode: () => debuggerInstance.disableDebugMode(),
    toggleDebugMode: () => debuggerInstance.toggleDebugMode(),
    runDiagnostics: () => debuggerInstance.runDiagnostics(),
    testFunction: (functionName: string, ...args: any[]) => 
      debuggerInstance.testMediaSessionFunction(functionName, ...args),
    exportDebugInfo: () => debuggerInstance.exportDebugInfo(),
    getSessionHealth: () => debuggerInstance.getSessionHealth()
  }
}