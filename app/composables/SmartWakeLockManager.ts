/**
 * SmartWakeLockManager - Intelligent wake lock management for battery optimization
 * 
 * Key features:
 * 1. Wake lock usage only during critical operations
 * 2. Automatic release with proper cleanup on errors
 * 3. Wake lock monitoring to prevent excessive battery drain
 * 4. Adaptive wake lock duration based on operation type
 */

export interface WakeLockOperation {
  name: string
  type: 'screen' | 'system'
  maxDuration: number // Maximum duration in ms
  priority: 'low' | 'medium' | 'high'
  description: string
}

export interface WakeLockStatus {
  active: boolean
  type: 'screen' | 'system' | null
  operation: string | null
  startTime: number | null
  duration: number
  batteryImpact: 'low' | 'medium' | 'high'
}

export interface WakeLockMetrics {
  totalAcquisitions: number
  totalDuration: number
  averageDuration: number
  failedAcquisitions: number
  batteryOptimizedReleases: number
  operationBreakdown: Map<string, { count: number; totalDuration: number }>
}

export class SmartWakeLockManager {
  private currentWakeLock: WakeLockSentinel | null = null
  private currentOperation: WakeLockOperation | null = null
  private wakeLockStartTime: number | null = null
  private releaseTimeout: number | null = null
  private isSupported: boolean
  private batteryOptimized = false
  private metrics: WakeLockMetrics

  // Predefined operations with optimized durations
  private readonly operations: Record<string, WakeLockOperation> = {
    trackTransition: {
      name: 'trackTransition',
      type: 'system',
      maxDuration: 8000, // 8 seconds max for track transitions
      priority: 'high',
      description: 'Track transition and media session update'
    },
    metadataUpdate: {
      name: 'metadataUpdate',
      type: 'system',
      maxDuration: 2000, // 2 seconds for metadata updates
      priority: 'medium',
      description: 'Media session metadata update'
    },
    shuffleOperation: {
      name: 'shuffleOperation',
      type: 'system',
      maxDuration: 3000, // 3 seconds for shuffle operations
      priority: 'medium',
      description: 'Shuffle track selection and update'
    },
    errorRecovery: {
      name: 'errorRecovery',
      type: 'system',
      maxDuration: 5000, // 5 seconds for error recovery
      priority: 'high',
      description: 'Media session error recovery'
    },
    backgroundSync: {
      name: 'backgroundSync',
      type: 'system',
      maxDuration: 1000, // 1 second for background sync
      priority: 'low',
      description: 'Background state synchronization'
    }
  }

  constructor() {
    this.isSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
    this.metrics = {
      totalAcquisitions: 0,
      totalDuration: 0,
      averageDuration: 0,
      failedAcquisitions: 0,
      batteryOptimizedReleases: 0,
      operationBreakdown: new Map()
    }

    this.setupBatteryMonitoring()
    this.setupVisibilityHandling()
  }

  /**
   * Setup battery monitoring for optimization
   */
  private setupBatteryMonitoring(): void {
    if (typeof navigator === 'undefined' || !('getBattery' in navigator)) return

    // @ts-ignore - Battery API is experimental
    navigator.getBattery?.().then((battery: any) => {
      const updateBatteryStatus = () => {
        const isCharging = battery.charging
        const level = battery.level
        
        // Enable battery optimization when battery is low and not charging
        const previousOptimized = this.batteryOptimized
        this.batteryOptimized = !isCharging && level < 0.15 // 15% threshold
        
        if (this.batteryOptimized && !previousOptimized) {
          console.log('[SmartWakeLock] Battery optimization enabled - reducing wake lock usage')
          this.optimizeCurrentWakeLock()
        } else if (!this.batteryOptimized && previousOptimized) {
          console.log('[SmartWakeLock] Battery optimization disabled - normal wake lock usage')
        }
      }

      battery.addEventListener('chargingchange', updateBatteryStatus)
      battery.addEventListener('levelchange', updateBatteryStatus)
      updateBatteryStatus()
    }).catch(() => {
      console.log('[SmartWakeLock] Battery API not available')
    })
  }

  /**
   * Setup visibility change handling to release wake locks when page is hidden
   */
  private setupVisibilityHandling(): void {
    if (typeof document === 'undefined') return

    const handleVisibilityChange = () => {
      if (document.hidden && this.currentWakeLock) {
        console.log('[SmartWakeLock] Page hidden - releasing wake lock for battery optimization')
        this.releaseWakeLock('page_hidden')
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  /**
   * Acquire wake lock for a specific operation
   */
  async acquireWakeLock(operationName: keyof typeof this.operations): Promise<boolean> {
    if (!this.isSupported) {
      console.log('[SmartWakeLock] Wake Lock API not supported')
      return false
    }

    const operation = this.operations[operationName]
    if (!operation) {
      console.warn(`[SmartWakeLock] Unknown operation: ${operationName}`)
      return false
    }

    // Check if battery optimization should prevent wake lock
    if (this.batteryOptimized && operation.priority === 'low') {
      console.log(`[SmartWakeLock] Skipping wake lock for ${operationName} due to battery optimization`)
      return false
    }

    // Release existing wake lock if any
    if (this.currentWakeLock) {
      await this.releaseWakeLock('new_operation')
    }

    try {
      console.log(`[SmartWakeLock] Acquiring wake lock for ${operation.description}`)
      
      // @ts-ignore - Wake Lock API types may not be fully available
      this.currentWakeLock = await navigator.wakeLock.request(operation.type)
      this.currentOperation = operation
      this.wakeLockStartTime = Date.now()
      
      // Set automatic release timeout
      this.setReleaseTimeout(operation.maxDuration)
      
      // Update metrics
      this.metrics.totalAcquisitions++
      this.updateOperationMetrics(operation.name, 0) // Start tracking
      
      console.log(`[SmartWakeLock] Wake lock acquired for ${operation.name} (max ${operation.maxDuration}ms)`)
      return true
      
    } catch (error) {
      console.error(`[SmartWakeLock] Failed to acquire wake lock for ${operationName}:`, error)
      this.metrics.failedAcquisitions++
      return false
    }
  }

  /**
   * Release current wake lock
   */
  async releaseWakeLock(reason: string = 'manual'): Promise<void> {
    if (!this.currentWakeLock) {
      return
    }

    try {
      const duration = this.wakeLockStartTime ? Date.now() - this.wakeLockStartTime : 0
      const operationName = this.currentOperation?.name || 'unknown'
      
      await this.currentWakeLock.release()
      
      // Update metrics
      this.metrics.totalDuration += duration
      this.metrics.averageDuration = this.metrics.totalDuration / this.metrics.totalAcquisitions
      this.updateOperationMetrics(operationName, duration)
      
      if (reason === 'battery_optimization' || reason === 'page_hidden') {
        this.metrics.batteryOptimizedReleases++
      }
      
      console.log(`[SmartWakeLock] Wake lock released (${reason}) after ${duration}ms for ${operationName}`)
      
    } catch (error) {
      console.warn('[SmartWakeLock] Error releasing wake lock:', error)
    } finally {
      this.cleanup()
    }
  }

  /**
   * Set automatic release timeout for wake lock
   */
  private setReleaseTimeout(maxDuration: number): void {
    if (this.releaseTimeout) {
      clearTimeout(this.releaseTimeout)
    }

    // Apply battery optimization - reduce duration by 30% when optimizing
    const actualDuration = this.batteryOptimized ? maxDuration * 0.7 : maxDuration

    this.releaseTimeout = window.setTimeout(() => {
      console.log('[SmartWakeLock] Auto-releasing wake lock due to timeout')
      this.releaseWakeLock('timeout')
    }, actualDuration)
  }

  /**
   * Optimize current wake lock based on battery status
   */
  private optimizeCurrentWakeLock(): void {
    if (!this.currentWakeLock || !this.currentOperation) return

    // Reduce remaining time for current wake lock
    if (this.releaseTimeout) {
      clearTimeout(this.releaseTimeout)
      
      const elapsed = this.wakeLockStartTime ? Date.now() - this.wakeLockStartTime : 0
      const remaining = Math.max(this.currentOperation.maxDuration - elapsed, 1000) // At least 1 second
      const optimizedRemaining = remaining * 0.5 // Reduce by 50%
      
      this.releaseTimeout = window.setTimeout(() => {
        console.log('[SmartWakeLock] Auto-releasing wake lock due to battery optimization')
        this.releaseWakeLock('battery_optimization')
      }, optimizedRemaining)
      
      console.log(`[SmartWakeLock] Optimized current wake lock - reduced remaining time to ${optimizedRemaining}ms`)
    }
  }

  /**
   * Update operation-specific metrics
   */
  private updateOperationMetrics(operationName: string, duration: number): void {
    const existing = this.metrics.operationBreakdown.get(operationName) || { count: 0, totalDuration: 0 }
    
    if (duration > 0) {
      // Completing an operation
      existing.totalDuration += duration
    } else {
      // Starting an operation
      existing.count++
    }
    
    this.metrics.operationBreakdown.set(operationName, existing)
  }

  /**
   * Execute operation with smart wake lock management
   */
  async executeWithWakeLock<T>(
    operationName: keyof typeof this.operations,
    operation: () => Promise<T>
  ): Promise<{ result: T | null; success: boolean; wakeLockUsed: boolean }> {
    const wakeLockAcquired = await this.acquireWakeLock(operationName)
    
    try {
      const result = await operation()
      return {
        result,
        success: true,
        wakeLockUsed: wakeLockAcquired
      }
    } catch (error) {
      console.error(`[SmartWakeLock] Operation ${operationName} failed:`, error)
      return {
        result: null,
        success: false,
        wakeLockUsed: wakeLockAcquired
      }
    } finally {
      if (wakeLockAcquired) {
        await this.releaseWakeLock('operation_complete')
      }
    }
  }

  /**
   * Get current wake lock status
   */
  getStatus(): WakeLockStatus {
    const duration = this.wakeLockStartTime ? Date.now() - this.wakeLockStartTime : 0
    
    return {
      active: this.currentWakeLock !== null,
      type: this.currentOperation?.type || null,
      operation: this.currentOperation?.name || null,
      startTime: this.wakeLockStartTime,
      duration,
      batteryImpact: this.getBatteryImpact(duration)
    }
  }

  /**
   * Get battery impact assessment
   */
  private getBatteryImpact(duration: number): 'low' | 'medium' | 'high' {
    if (duration < 2000) return 'low'
    if (duration < 5000) return 'medium'
    return 'high'
  }

  /**
   * Get wake lock metrics
   */
  getMetrics(): WakeLockMetrics & { batteryOptimized: boolean; supported: boolean } {
    return {
      ...this.metrics,
      batteryOptimized: this.batteryOptimized,
      supported: this.isSupported
    }
  }

  /**
   * Check if wake lock is supported
   */
  isWakeLockSupported(): boolean {
    return this.isSupported
  }

  /**
   * Force release wake lock (emergency cleanup)
   */
  async forceRelease(): Promise<void> {
    if (this.currentWakeLock) {
      console.log('[SmartWakeLock] Force releasing wake lock')
      await this.releaseWakeLock('force_release')
    }
  }

  /**
   * Cleanup resources
   */
  private cleanup(): void {
    this.currentWakeLock = null
    this.currentOperation = null
    this.wakeLockStartTime = null
    
    if (this.releaseTimeout) {
      clearTimeout(this.releaseTimeout)
      this.releaseTimeout = null
    }
  }

  /**
   * Full cleanup including event listeners
   */
  destroy(): void {
    this.forceRelease()
    this.cleanup()
    console.log('[SmartWakeLock] Destroyed')
  }
}

/**
 * Composable for smart wake lock management
 */
export function useSmartWakeLock() {
  const manager = new SmartWakeLockManager()

  // Cleanup on page unload
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
      manager.destroy()
    })
  }

  return {
    acquireWakeLock: manager.acquireWakeLock.bind(manager),
    releaseWakeLock: manager.releaseWakeLock.bind(manager),
    executeWithWakeLock: manager.executeWithWakeLock.bind(manager),
    getStatus: manager.getStatus.bind(manager),
    getMetrics: manager.getMetrics.bind(manager),
    isSupported: manager.isWakeLockSupported.bind(manager),
    forceRelease: manager.forceRelease.bind(manager),
    destroy: manager.destroy.bind(manager)
  }
}