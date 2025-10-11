/**
 * MediaSessionMetrics - Performance monitoring and metrics collection
 * 
 * Tracks success rates, timing data, and recovery effectiveness for media session operations
 * following requirements 5.4, 6.1, and 6.3 for performance monitoring and optimization.
 */

import { getMediaSessionLogger, type LogLevel } from './MediaSessionLogger'

export interface TrackTransitionMetric {
  id: string
  startTime: number
  endTime?: number
  duration?: number
  success: boolean
  transitionType: 'auto' | 'user_next' | 'user_previous' | 'shuffle' | 'loop'
  errorType?: string
  errorMessage?: string
  platform: string
  androidVersion?: number
  lockScreenActive: boolean
}

export interface RecoveryMetric {
  id: string
  startTime: number
  endTime?: number
  duration?: number
  success: boolean
  errorType: string
  recoveryStrategy: string
  attemptNumber: number
  platform: string
  androidVersion?: number
}

export interface MediaSessionOperationMetric {
  id: string
  operation: 'initialize' | 'update_metadata' | 'update_playback_state' | 'register_handlers' | 'position_update'
  startTime: number
  endTime?: number
  duration?: number
  success: boolean
  errorMessage?: string
  platform: string
}

export interface PerformanceStats {
  trackTransitions: {
    total: number
    successful: number
    failed: number
    successRate: number
    averageDuration: number
    byType: Record<string, { total: number; successful: number; successRate: number }>
    byPlatform: Record<string, { total: number; successful: number; successRate: number }>
  }
  recoveryOperations: {
    total: number
    successful: number
    failed: number
    successRate: number
    averageDuration: number
    byErrorType: Record<string, { total: number; successful: number; successRate: number }>
    byStrategy: Record<string, { total: number; successful: number; successRate: number }>
  }
  mediaSessionOperations: {
    total: number
    successful: number
    failed: number
    successRate: number
    averageDuration: number
    byOperation: Record<string, { total: number; successful: number; averageDuration: number }>
  }
  sessionHealth: {
    totalSessions: number
    averageSessionDuration: number
    crashRate: number
    lastHealthCheck: number
  }
}

export class MediaSessionMetrics {
  private trackTransitionMetrics: TrackTransitionMetric[] = []
  private recoveryMetrics: RecoveryMetric[] = []
  private operationMetrics: MediaSessionOperationMetric[] = []
  private maxMetrics = 500
  private logger = getMediaSessionLogger()
  private sessionStartTime = Date.now()
  private activeTransitions = new Map<string, TrackTransitionMetric>()
  private activeRecoveries = new Map<string, RecoveryMetric>()
  private activeOperations = new Map<string, MediaSessionOperationMetric>()

  constructor() {
    this.logger.info('performance', 'MediaSessionMetrics initialized', {
      sessionStartTime: this.sessionStartTime
    })
  }

  /**
   * Start tracking a track transition
   */
  startTrackTransition(
    transitionType: TrackTransitionMetric['transitionType'],
    lockScreenActive: boolean = false
  ): string {
    const id = this.generateId('transition')
    const metric: TrackTransitionMetric = {
      id,
      startTime: performance.now(),
      success: false,
      transitionType,
      platform: this.getPlatform(),
      androidVersion: this.getAndroidVersion(),
      lockScreenActive
    }

    this.activeTransitions.set(id, metric)
    
    this.logger.debug('performance', 'Track transition started', {
      transitionId: id,
      transitionType,
      lockScreenActive
    })

    return id
  }

  /**
   * Complete a track transition (success or failure)
   */
  completeTrackTransition(
    id: string, 
    success: boolean, 
    errorType?: string, 
    errorMessage?: string
  ): void {
    const metric = this.activeTransitions.get(id)
    if (!metric) {
      this.logger.warn('performance', 'Attempted to complete unknown track transition', { id })
      return
    }

    metric.endTime = performance.now()
    metric.duration = metric.endTime - metric.startTime
    metric.success = success
    metric.errorType = errorType
    metric.errorMessage = errorMessage

    this.activeTransitions.delete(id)
    this.addTrackTransitionMetric(metric)

    this.logger.info('performance', 'Track transition completed', {
      transitionId: id,
      success,
      duration: metric.duration,
      transitionType: metric.transitionType,
      errorType,
      errorMessage
    })
  }

  /**
   * Start tracking a recovery operation
   */
  startRecovery(
    errorType: string,
    recoveryStrategy: string,
    attemptNumber: number = 1
  ): string {
    const id = this.generateId('recovery')
    const metric: RecoveryMetric = {
      id,
      startTime: performance.now(),
      success: false,
      errorType,
      recoveryStrategy,
      attemptNumber,
      platform: this.getPlatform(),
      androidVersion: this.getAndroidVersion()
    }

    this.activeRecoveries.set(id, metric)
    
    this.logger.debug('performance', 'Recovery operation started', {
      recoveryId: id,
      errorType,
      recoveryStrategy,
      attemptNumber
    })

    return id
  }

  /**
   * Complete a recovery operation
   */
  completeRecovery(id: string, success: boolean): void {
    const metric = this.activeRecoveries.get(id)
    if (!metric) {
      this.logger.warn('performance', 'Attempted to complete unknown recovery operation', { id })
      return
    }

    metric.endTime = performance.now()
    metric.duration = metric.endTime - metric.startTime
    metric.success = success

    this.activeRecoveries.delete(id)
    this.addRecoveryMetric(metric)

    this.logger.info('performance', 'Recovery operation completed', {
      recoveryId: id,
      success,
      duration: metric.duration,
      errorType: metric.errorType,
      recoveryStrategy: metric.recoveryStrategy,
      attemptNumber: metric.attemptNumber
    })
  }

  /**
   * Start tracking a media session operation
   */
  startOperation(operation: MediaSessionOperationMetric['operation']): string {
    const id = this.generateId('operation')
    const metric: MediaSessionOperationMetric = {
      id,
      operation,
      startTime: performance.now(),
      success: false,
      platform: this.getPlatform()
    }

    this.activeOperations.set(id, metric)
    
    this.logger.debug('performance', 'Media session operation started', {
      operationId: id,
      operation
    })

    return id
  }

  /**
   * Complete a media session operation
   */
  completeOperation(id: string, success: boolean, errorMessage?: string): void {
    const metric = this.activeOperations.get(id)
    if (!metric) {
      this.logger.warn('performance', 'Attempted to complete unknown operation', { id })
      return
    }

    metric.endTime = performance.now()
    metric.duration = metric.endTime - metric.startTime
    metric.success = success
    metric.errorMessage = errorMessage

    this.activeOperations.delete(id)
    this.addOperationMetric(metric)

    this.logger.debug('performance', 'Media session operation completed', {
      operationId: id,
      operation: metric.operation,
      success,
      duration: metric.duration,
      errorMessage
    })
  }

  /**
   * Record a performance bottleneck
   */
  recordBottleneck(
    operation: string,
    duration: number,
    threshold: number = 100,
    context?: Record<string, any>
  ): void {
    if (duration > threshold) {
      this.logger.warn('performance', 'Performance bottleneck detected', {
        operation,
        duration,
        threshold,
        ...context
      })
    }
  }

  /**
   * Get comprehensive performance statistics
   */
  getPerformanceStats(): PerformanceStats {
    return {
      trackTransitions: this.calculateTrackTransitionStats(),
      recoveryOperations: this.calculateRecoveryStats(),
      mediaSessionOperations: this.calculateOperationStats(),
      sessionHealth: this.calculateSessionHealthStats()
    }
  }

  /**
   * Get recent performance issues
   */
  getRecentIssues(timeWindow: number = 300000): {
    failedTransitions: TrackTransitionMetric[]
    failedRecoveries: RecoveryMetric[]
    slowOperations: MediaSessionOperationMetric[]
  } {
    const cutoff = Date.now() - timeWindow
    
    return {
      failedTransitions: this.trackTransitionMetrics.filter(m => 
        !m.success && m.startTime > cutoff
      ),
      failedRecoveries: this.recoveryMetrics.filter(m => 
        !m.success && m.startTime > cutoff
      ),
      slowOperations: this.operationMetrics.filter(m => 
        m.duration && m.duration > 100 && m.startTime > cutoff
      )
    }
  }

  /**
   * Export metrics data
   */
  exportMetrics(): string {
    return JSON.stringify({
      exportTime: Date.now(),
      sessionStartTime: this.sessionStartTime,
      sessionDuration: Date.now() - this.sessionStartTime,
      stats: this.getPerformanceStats(),
      rawMetrics: {
        trackTransitions: this.trackTransitionMetrics,
        recoveries: this.recoveryMetrics,
        operations: this.operationMetrics
      }
    }, null, 2)
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.trackTransitionMetrics = []
    this.recoveryMetrics = []
    this.operationMetrics = []
    this.activeTransitions.clear()
    this.activeRecoveries.clear()
    this.activeOperations.clear()
    
    this.logger.info('performance', 'All metrics cleared')
  }

  private addTrackTransitionMetric(metric: TrackTransitionMetric): void {
    this.trackTransitionMetrics.push(metric)
    this.maintainMetricsLimit()
  }

  private addRecoveryMetric(metric: RecoveryMetric): void {
    this.recoveryMetrics.push(metric)
    this.maintainMetricsLimit()
  }

  private addOperationMetric(metric: MediaSessionOperationMetric): void {
    this.operationMetrics.push(metric)
    this.maintainMetricsLimit()
  }

  private maintainMetricsLimit(): void {
    if (this.trackTransitionMetrics.length > this.maxMetrics) {
      this.trackTransitionMetrics = this.trackTransitionMetrics.slice(-this.maxMetrics)
    }
    if (this.recoveryMetrics.length > this.maxMetrics) {
      this.recoveryMetrics = this.recoveryMetrics.slice(-this.maxMetrics)
    }
    if (this.operationMetrics.length > this.maxMetrics) {
      this.operationMetrics = this.operationMetrics.slice(-this.maxMetrics)
    }
  }

  private calculateTrackTransitionStats() {
    const metrics = this.trackTransitionMetrics
    const total = metrics.length
    const successful = metrics.filter(m => m.success).length
    const failed = total - successful
    const successRate = total > 0 ? (successful / total) * 100 : 0
    const averageDuration = this.calculateAverageDuration(metrics.filter(m => m.duration))

    const byType: Record<string, any> = {}
    const byPlatform: Record<string, any> = {}

    metrics.forEach(metric => {
      // By type
      if (!byType[metric.transitionType]) {
        byType[metric.transitionType] = { total: 0, successful: 0, successRate: 0 }
      }
      byType[metric.transitionType].total++
      if (metric.success) byType[metric.transitionType].successful++

      // By platform
      if (!byPlatform[metric.platform]) {
        byPlatform[metric.platform] = { total: 0, successful: 0, successRate: 0 }
      }
      byPlatform[metric.platform].total++
      if (metric.success) byPlatform[metric.platform].successful++
    })

    // Calculate success rates
    Object.keys(byType).forEach(type => {
      byType[type].successRate = (byType[type].successful / byType[type].total) * 100
    })
    Object.keys(byPlatform).forEach(platform => {
      byPlatform[platform].successRate = (byPlatform[platform].successful / byPlatform[platform].total) * 100
    })

    return { total, successful, failed, successRate, averageDuration, byType, byPlatform }
  }

  private calculateRecoveryStats() {
    const metrics = this.recoveryMetrics
    const total = metrics.length
    const successful = metrics.filter(m => m.success).length
    const failed = total - successful
    const successRate = total > 0 ? (successful / total) * 100 : 0
    const averageDuration = this.calculateAverageDuration(metrics.filter(m => m.duration))

    const byErrorType: Record<string, any> = {}
    const byStrategy: Record<string, any> = {}

    metrics.forEach(metric => {
      // By error type
      if (!byErrorType[metric.errorType]) {
        byErrorType[metric.errorType] = { total: 0, successful: 0, successRate: 0 }
      }
      byErrorType[metric.errorType].total++
      if (metric.success) byErrorType[metric.errorType].successful++

      // By strategy
      if (!byStrategy[metric.recoveryStrategy]) {
        byStrategy[metric.recoveryStrategy] = { total: 0, successful: 0, successRate: 0 }
      }
      byStrategy[metric.recoveryStrategy].total++
      if (metric.success) byStrategy[metric.recoveryStrategy].successful++
    })

    // Calculate success rates
    Object.keys(byErrorType).forEach(type => {
      byErrorType[type].successRate = (byErrorType[type].successful / byErrorType[type].total) * 100
    })
    Object.keys(byStrategy).forEach(strategy => {
      byStrategy[strategy].successRate = (byStrategy[strategy].successful / byStrategy[strategy].total) * 100
    })

    return { total, successful, failed, successRate, averageDuration, byErrorType, byStrategy }
  }

  private calculateOperationStats() {
    const metrics = this.operationMetrics
    const total = metrics.length
    const successful = metrics.filter(m => m.success).length
    const failed = total - successful
    const successRate = total > 0 ? (successful / total) * 100 : 0
    const averageDuration = this.calculateAverageDuration(metrics.filter(m => m.duration))

    const byOperation: Record<string, any> = {}

    metrics.forEach(metric => {
      if (!byOperation[metric.operation]) {
        byOperation[metric.operation] = { total: 0, successful: 0, averageDuration: 0, durations: [] }
      }
      byOperation[metric.operation].total++
      if (metric.success) byOperation[metric.operation].successful++
      if (metric.duration) byOperation[metric.operation].durations.push(metric.duration)
    })

    // Calculate averages
    Object.keys(byOperation).forEach(operation => {
      const durations = byOperation[operation].durations
      byOperation[operation].averageDuration = durations.length > 0 
        ? durations.reduce((a: number, b: number) => a + b, 0) / durations.length 
        : 0
      delete byOperation[operation].durations
    })

    return { total, successful, failed, successRate, averageDuration, byOperation }
  }

  private calculateSessionHealthStats() {
    const sessionDuration = Date.now() - this.sessionStartTime
    const totalTransitions = this.trackTransitionMetrics.length
    const failedTransitions = this.trackTransitionMetrics.filter(m => !m.success).length
    const crashRate = totalTransitions > 0 ? (failedTransitions / totalTransitions) * 100 : 0

    return {
      totalSessions: 1, // Current session
      averageSessionDuration: sessionDuration,
      crashRate,
      lastHealthCheck: Date.now()
    }
  }

  private calculateAverageDuration(metrics: { duration?: number }[]): number {
    const durations = metrics.map(m => m.duration).filter(d => d !== undefined) as number[]
    return durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0
  }

  private generateId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private getPlatform(): string {
    return this.logger.getPlatformInfo().platform
  }

  private getAndroidVersion(): number | undefined {
    return this.logger.getPlatformInfo().androidVersion
  }
}

// Singleton instance for global use
let globalMetrics: MediaSessionMetrics | null = null

/**
 * Get or create the global MediaSessionMetrics instance
 */
export function getMediaSessionMetrics(): MediaSessionMetrics {
  if (!globalMetrics) {
    globalMetrics = new MediaSessionMetrics()
  }
  return globalMetrics
}