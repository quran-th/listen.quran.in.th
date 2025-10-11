/**
 * WebLocksManager - Manages Web Locks API for background execution
 * 
 * Prevents browser suspension during critical operations like track transitions
 * Provides fallback for browsers that don't support Web Locks API
 */

export interface WebLockOptions {
  name: string
  timeout?: number
  mode?: 'exclusive' | 'shared'
}

export interface WebLockResult<T> {
  success: boolean
  result?: T
  error?: string
  fallbackUsed: boolean
  executionTime: number
}

export class WebLocksManager {
  private isSupported: boolean
  private activeLocks: Set<string> = new Set()
  private lockTimeouts: Map<string, number> = new Map()

  constructor() {
    this.isSupported = typeof navigator !== 'undefined' && 'locks' in navigator
  }

  /**
   * Execute a function with Web Locks protection
   */
  async executeWithLock<T>(
    options: WebLockOptions,
    operation: () => Promise<T>
  ): Promise<WebLockResult<T>> {
    const startTime = Date.now()
    
    if (!this.isSupported) {
      console.log('[WebLocks] API not supported, executing without lock')
      return await this.executeWithoutLock(operation, startTime)
    }

    try {
      return await this.executeWithWebLock(options, operation, startTime)
    } catch (error) {
      console.warn('[WebLocks] Lock execution failed, falling back:', error)
      return await this.executeWithoutLock(operation, startTime)
    }
  }

  /**
   * Execute with Web Locks API
   */
  private async executeWithWebLock<T>(
    options: WebLockOptions,
    operation: () => Promise<T>,
    startTime: number
  ): Promise<WebLockResult<T>> {
    const { name, timeout = 5000, mode = 'exclusive' } = options
    
    return new Promise((resolve) => {
      // Set timeout for lock acquisition
      const timeoutId = setTimeout(() => {
        console.warn(`[WebLocks] Timeout acquiring lock "${name}", falling back`)
        this.executeWithoutLock(operation, startTime).then(resolve)
      }, timeout)

      // Request the lock
      navigator.locks.request(name, { mode }, async () => {
        clearTimeout(timeoutId)
        this.activeLocks.add(name)
        
        try {
          console.log(`[WebLocks] Acquired lock "${name}"`)
          const result = await operation()
          
          return {
            success: true,
            result,
            fallbackUsed: false,
            executionTime: Date.now() - startTime
          }
        } catch (error) {
          return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
            fallbackUsed: false,
            executionTime: Date.now() - startTime
          }
        } finally {
          this.activeLocks.delete(name)
          console.log(`[WebLocks] Released lock "${name}"`)
        }
      }).then(resolve).catch((error) => {
        clearTimeout(timeoutId)
        console.error(`[WebLocks] Lock request failed for "${name}":`, error)
        this.executeWithoutLock(operation, startTime).then(resolve)
      })
    })
  }  /*
*
   * Execute without Web Locks (fallback)
   */
  private async executeWithoutLock<T>(
    operation: () => Promise<T>,
    startTime: number
  ): Promise<WebLockResult<T>> {
    try {
      const result = await operation()
      return {
        success: true,
        result,
        fallbackUsed: true,
        executionTime: Date.now() - startTime
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        fallbackUsed: true,
        executionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Check if Web Locks API is supported
   */
  isWebLocksSupported(): boolean {
    return this.isSupported
  }

  /**
   * Get currently active locks
   */
  getActiveLocks(): string[] {
    return Array.from(this.activeLocks)
  }

  /**
   * Check if a specific lock is active
   */
  isLockActive(name: string): boolean {
    return this.activeLocks.has(name)
  }

  /**
   * Execute track transition with Web Locks protection
   */
  async executeTrackTransition<T>(
    operation: () => Promise<T>,
    timeout: number = 8000
  ): Promise<WebLockResult<T>> {
    return await this.executeWithLock(
      {
        name: 'android-track-transition',
        timeout,
        mode: 'exclusive'
      },
      operation
    )
  }

  /**
   * Execute media session update with Web Locks protection
   */
  async executeMediaSessionUpdate<T>(
    operation: () => Promise<T>,
    timeout: number = 3000
  ): Promise<WebLockResult<T>> {
    return await this.executeWithLock(
      {
        name: 'media-session-update',
        timeout,
        mode: 'exclusive'
      },
      operation
    )
  }

  /**
   * Execute shuffle operation with Web Locks protection
   */
  async executeShuffleOperation<T>(
    operation: () => Promise<T>,
    timeout: number = 5000
  ): Promise<WebLockResult<T>> {
    return await this.executeWithLock(
      {
        name: 'shuffle-track-selection',
        timeout,
        mode: 'exclusive'
      },
      operation
    )
  }

  /**
   * Cleanup any remaining locks and timeouts
   */
  cleanup(): void {
    // Clear any remaining timeouts
    for (const [lockName, timeoutId] of this.lockTimeouts) {
      clearTimeout(timeoutId)
    }
    this.lockTimeouts.clear()
    
    // Clear active locks tracking
    this.activeLocks.clear()
    
    console.log('[WebLocks] Cleanup complete')
  }

  /**
   * Get Web Locks API status information
   */
  getStatus(): {
    supported: boolean
    activeLocks: string[]
    lockCount: number
  } {
    return {
      supported: this.isSupported,
      activeLocks: this.getActiveLocks(),
      lockCount: this.activeLocks.size
    }
  }
}