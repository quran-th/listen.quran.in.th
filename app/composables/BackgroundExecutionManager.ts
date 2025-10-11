/**
 * BackgroundExecutionManager - Handles background execution prevention
 * 
 * Provides additional strategies beyond Web Locks to prevent script suspension
 * during critical media operations on Android devices
 */

import { WebLocksManager } from './WebLocksManager'

export interface BackgroundExecutionOptions {
  operation: string
  timeout?: number
  useWebLocks?: boolean
  useVisibilityAPI?: boolean
  useWakeLock?: boolean
}

export interface BackgroundExecutionResult<T> {
  success: boolean
  result?: T
  error?: string
  strategiesUsed: string[]
  executionTime: number
}

export class BackgroundExecutionManager {
  private webLocksManager: WebLocksManager
  private visibilityChangeHandler: (() => void) | null = null
  private wakeLock: WakeLockSentinel | null = null
  private isClient: boolean

  constructor() {
    this.webLocksManager = new WebLocksManager()
    this.isClient = typeof window !== 'undefined'
  }

  /**
   * Execute operation with background execution protection
   */
  async executeWithProtection<T>(
    operation: () => Promise<T>,
    options: BackgroundExecutionOptions
  ): Promise<BackgroundExecutionResult<T>> {
    const startTime = Date.now()
    const strategiesUsed: string[] = []

    try {
      // Strategy 1: Web Locks API (if supported and requested)
      if (options.useWebLocks !== false && this.webLocksManager.isWebLocksSupported()) {
        strategiesUsed.push('web-locks')
        
        const lockResult = await this.webLocksManager.executeWithLock(
          {
            name: `background-${options.operation}`,
            timeout: options.timeout || 5000
          },
          async () => {
            return await this.executeWithAdditionalStrategies(operation, options, strategiesUsed)
          }
        )

        if (lockResult.success && lockResult.result) {
          return {
            success: true,
            result: lockResult.result,
            strategiesUsed,
            executionTime: Date.now() - startTime
          }
        }
      }

      // Fallback: Execute with other strategies only
      const result = await this.executeWithAdditionalStrategies(operation, options, strategiesUsed)
      
      return {
        success: true,
        result,
        strategiesUsed,
        executionTime: Date.now() - startTime
      }

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        strategiesUsed,
        executionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Execute with additional background protection strategies
   */
  private async executeWithAdditionalStrategies<T>(
    operation: () => Promise<T>,
    options: BackgroundExecutionOptions,
    strategiesUsed: string[]
  ): Promise<T> {
    // Strategy 2: Visibility API monitoring (if requested)
    if (options.useVisibilityAPI !== false) {
      this.setupVisibilityProtection(options.operation)
      strategiesUsed.push('visibility-api')
    }

    // Strategy 3: Wake Lock (if requested and supported)
    if (options.useWakeLock && this.isClient && 'wakeLock' in navigator) {
      await this.acquireWakeLock()
      strategiesUsed.push('wake-lock')
    }

    try {
      // Execute the operation
      const result = await operation()
      return result
    } finally {
      // Cleanup strategies
      this.cleanupVisibilityProtection()
      await this.releaseWakeLock()
    }
  } 
 /**
   * Setup visibility change protection
   */
  private setupVisibilityProtection(operation: string): void {
    if (!this.isClient) return

    this.visibilityChangeHandler = () => {
      if (document.hidden) {
        console.log(`[BackgroundExecution] Page hidden during ${operation}, maintaining execution`)
        // Keep a minimal heartbeat to prevent suspension
        this.maintainExecutionHeartbeat()
      }
    }

    document.addEventListener('visibilitychange', this.visibilityChangeHandler)
  }

  /**
   * Cleanup visibility protection
   */
  private cleanupVisibilityProtection(): void {
    if (!this.isClient || !this.visibilityChangeHandler) return

    document.removeEventListener('visibilitychange', this.visibilityChangeHandler)
    this.visibilityChangeHandler = null
  }

  /**
   * Maintain execution heartbeat to prevent suspension
   */
  private maintainExecutionHeartbeat(): void {
    // Use a minimal timer to keep the script active
    const heartbeat = setInterval(() => {
      // Minimal operation to maintain script execution
      const timestamp = Date.now()
      console.debug(`[BackgroundExecution] Heartbeat: ${timestamp}`)
    }, 1000)

    // Clear heartbeat after a short period
    setTimeout(() => {
      clearInterval(heartbeat)
    }, 5000)
  }

  /**
   * Acquire wake lock to prevent screen sleep
   */
  private async acquireWakeLock(): Promise<void> {
    if (!this.isClient || !('wakeLock' in navigator)) return

    try {
      this.wakeLock = await navigator.wakeLock.request('screen')
      console.log('[BackgroundExecution] Wake lock acquired')
      
      this.wakeLock.addEventListener('release', () => {
        console.log('[BackgroundExecution] Wake lock released by system')
        this.wakeLock = null
      })
    } catch (error) {
      console.warn('[BackgroundExecution] Failed to acquire wake lock:', error)
    }
  }

  /**
   * Release wake lock
   */
  private async releaseWakeLock(): Promise<void> {
    if (!this.wakeLock) return

    try {
      await this.wakeLock.release()
      console.log('[BackgroundExecution] Wake lock released')
      this.wakeLock = null
    } catch (error) {
      console.warn('[BackgroundExecution] Failed to release wake lock:', error)
    }
  }

  /**
   * Execute track transition with full background protection
   */
  async executeTrackTransition<T>(
    operation: () => Promise<T>,
    timeout: number = 8000
  ): Promise<BackgroundExecutionResult<T>> {
    return await this.executeWithProtection(operation, {
      operation: 'track-transition',
      timeout,
      useWebLocks: true,
      useVisibilityAPI: true,
      useWakeLock: false // Don't use wake lock for transitions to save battery
    })
  }

  /**
   * Execute shuffle operation with background protection
   */
  async executeShuffleOperation<T>(
    operation: () => Promise<T>,
    timeout: number = 5000
  ): Promise<BackgroundExecutionResult<T>> {
    return await this.executeWithProtection(operation, {
      operation: 'shuffle-selection',
      timeout,
      useWebLocks: true,
      useVisibilityAPI: true,
      useWakeLock: false
    })
  }

  /**
   * Check if background execution protection is available
   */
  getAvailableStrategies(): {
    webLocks: boolean
    visibilityAPI: boolean
    wakeLock: boolean
  } {
    return {
      webLocks: this.webLocksManager.isWebLocksSupported(),
      visibilityAPI: this.isClient && 'visibilityState' in document,
      wakeLock: this.isClient && 'wakeLock' in navigator
    }
  }

  /**
   * Get current background execution status
   */
  getStatus(): {
    webLocksActive: string[]
    wakeLockActive: boolean
    visibilityProtectionActive: boolean
  } {
    return {
      webLocksActive: this.webLocksManager.getActiveLocks(),
      wakeLockActive: this.wakeLock !== null,
      visibilityProtectionActive: this.visibilityChangeHandler !== null
    }
  }

  /**
   * Cleanup all background execution resources
   */
  cleanup(): void {
    this.cleanupVisibilityProtection()
    this.releaseWakeLock()
    this.webLocksManager.cleanup()
    console.log('[BackgroundExecution] Cleanup complete')
  }
}