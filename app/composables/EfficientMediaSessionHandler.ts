/**
 * EfficientMediaSessionHandler - Optimized event handling for battery life and performance
 * 
 * Key optimizations:
 * 1. Throttled position state updates with adaptive frequency
 * 2. Batched metadata updates to minimize overhead
 * 3. Lazy loading of media session features
 * 4. Intelligent update scheduling based on visibility and battery status
 */

export interface PositionUpdateConfig {
  baseInterval: number // Base update interval in ms
  maxInterval: number // Maximum interval when optimizing
  minInterval: number // Minimum interval for accuracy
  adaptiveThreshold: number // Threshold for adaptive frequency
}

export interface MetadataBatch {
  title?: string
  artist?: string
  album?: string
  artwork?: MediaImage[]
  timestamp: number
}

export interface MediaSessionFeatures {
  positionUpdates: boolean
  seekHandlers: boolean
  artwork: boolean
  extendedMetadata: boolean
}

export class EfficientMediaSessionHandler {
  private positionUpdateTimer: number | null = null
  private metadataBatchTimer: number | null = null
  private pendingMetadataUpdate: MetadataBatch | null = null
  private lastPositionUpdate = 0
  private updateFrequency: number
  private isVisible = true
  private batteryOptimized = false
  private features: MediaSessionFeatures
  
  private readonly config: PositionUpdateConfig = {
    baseInterval: 3000, // 3 seconds (Web.dev recommendation)
    maxInterval: 10000, // 10 seconds when optimizing
    minInterval: 1000, // 1 second minimum
    adaptiveThreshold: 0.1 // 10% threshold for adaptive updates
  }

  constructor(features: Partial<MediaSessionFeatures> = {}) {
    this.updateFrequency = this.config.baseInterval
    this.features = {
      positionUpdates: true,
      seekHandlers: true,
      artwork: true,
      extendedMetadata: true,
      ...features
    }

    this.setupVisibilityHandling()
    this.setupBatteryOptimization()
  }

  /**
   * Setup visibility change handling to optimize updates when page is hidden
   */
  private setupVisibilityHandling(): void {
    if (typeof document === 'undefined') return

    const handleVisibilityChange = () => {
      this.isVisible = !document.hidden
      this.adjustUpdateFrequency()
      
      console.log(`[EfficientMediaSessionHandler] Visibility changed: ${this.isVisible ? 'visible' : 'hidden'}`)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  /**
   * Setup battery status monitoring for optimization
   */
  private setupBatteryOptimization(): void {
    if (typeof navigator === 'undefined' || !('getBattery' in navigator)) return

    // @ts-ignore - Battery API is experimental
    navigator.getBattery?.().then((battery: any) => {
      const updateBatteryStatus = () => {
        const isCharging = battery.charging
        const level = battery.level
        
        // Optimize when battery is low and not charging
        this.batteryOptimized = !isCharging && level < 0.2
        this.adjustUpdateFrequency()
        
        console.log(`[EfficientMediaSessionHandler] Battery status: ${Math.round(level * 100)}%, charging: ${isCharging}, optimized: ${this.batteryOptimized}`)
      }

      battery.addEventListener('chargingchange', updateBatteryStatus)
      battery.addEventListener('levelchange', updateBatteryStatus)
      updateBatteryStatus()
    }).catch(() => {
      console.log('[EfficientMediaSessionHandler] Battery API not available')
    })
  }

  /**
   * Adjust update frequency based on visibility and battery status
   */
  private adjustUpdateFrequency(): void {
    let newFrequency = this.config.baseInterval

    // Reduce frequency when page is hidden
    if (!this.isVisible) {
      newFrequency = Math.max(newFrequency * 2, this.config.maxInterval)
    }

    // Further reduce when battery is low
    if (this.batteryOptimized) {
      newFrequency = Math.max(newFrequency * 1.5, this.config.maxInterval)
    }

    // Ensure we don't go below minimum
    newFrequency = Math.max(newFrequency, this.config.minInterval)

    if (newFrequency !== this.updateFrequency) {
      this.updateFrequency = newFrequency
      console.log(`[EfficientMediaSessionHandler] Update frequency adjusted to ${newFrequency}ms`)
      
      // Restart position updates with new frequency if active
      if (this.positionUpdateTimer) {
        this.stopPositionUpdates()
        // Will be restarted by the caller
      }
    }
  }

  /**
   * Start optimized position state updates with adaptive frequency
   */
  startOptimizedPositionUpdates(
    getCurrentPosition: () => { duration: number; position: number; playbackRate: number },
    mediaSessionManager: { updatePositionState: (position: any) => void }
  ): void {
    if (this.positionUpdateTimer) {
      this.stopPositionUpdates()
    }

    if (!this.features.positionUpdates) {
      console.log('[EfficientMediaSessionHandler] Position updates disabled by feature flag')
      return
    }

    const updatePosition = () => {
      const now = Date.now()
      const timeSinceLastUpdate = now - this.lastPositionUpdate

      try {
        const positionData = getCurrentPosition()
        
        // Skip update if position hasn't changed significantly (adaptive threshold)
        if (this.lastPositionUpdate > 0) {
          const expectedPosition = this.lastPositionUpdate + (timeSinceLastUpdate / 1000) * positionData.playbackRate
          const actualPosition = positionData.position
          const difference = Math.abs(expectedPosition - actualPosition)
          const threshold = positionData.duration * this.config.adaptiveThreshold
          
          if (difference < threshold && timeSinceLastUpdate < this.config.maxInterval) {
            // Position is as expected, can skip this update
            return
          }
        }

        mediaSessionManager.updatePositionState(positionData)
        this.lastPositionUpdate = now
        
      } catch (error) {
        console.warn('[EfficientMediaSessionHandler] Position update failed:', error)
      }
    }

    // Initial update
    updatePosition()

    // Schedule recurring updates
    this.positionUpdateTimer = window.setInterval(updatePosition, this.updateFrequency)
    
    console.log(`[EfficientMediaSessionHandler] Started optimized position updates (${this.updateFrequency}ms interval)`)
  }

  /**
   * Stop position state updates
   */
  stopPositionUpdates(): void {
    if (this.positionUpdateTimer) {
      clearInterval(this.positionUpdateTimer)
      this.positionUpdateTimer = null
      console.log('[EfficientMediaSessionHandler] Stopped position updates')
    }
  }

  /**
   * Batch metadata updates to minimize overhead
   */
  batchMetadataUpdate(
    metadata: Partial<MetadataBatch>,
    mediaSessionManager: { updateMetadata: (metadata: any) => void },
    immediate = false
  ): void {
    const now = Date.now()

    // Merge with pending update
    if (this.pendingMetadataUpdate) {
      this.pendingMetadataUpdate = {
        ...this.pendingMetadataUpdate,
        ...metadata,
        timestamp: now
      }
    } else {
      this.pendingMetadataUpdate = {
        ...metadata,
        timestamp: now
      }
    }

    // Clear existing timer
    if (this.metadataBatchTimer) {
      clearTimeout(this.metadataBatchTimer)
      this.metadataBatchTimer = null
    }

    if (immediate) {
      this.flushMetadataUpdate(mediaSessionManager)
    } else {
      // Batch updates with a small delay to group rapid changes
      this.metadataBatchTimer = window.setTimeout(() => {
        this.flushMetadataUpdate(mediaSessionManager)
      }, 100) // 100ms batching window
    }
  }

  /**
   * Flush pending metadata update
   */
  private flushMetadataUpdate(mediaSessionManager: { updateMetadata: (metadata: any) => void }): void {
    if (!this.pendingMetadataUpdate) return

    try {
      const metadata = { ...this.pendingMetadataUpdate }
      delete metadata.timestamp

      // Apply feature flags
      if (!this.features.artwork) {
        delete metadata.artwork
      }

      if (!this.features.extendedMetadata) {
        delete metadata.album
      }

      mediaSessionManager.updateMetadata(metadata)
      console.log('[EfficientMediaSessionHandler] Flushed batched metadata update')
      
    } catch (error) {
      console.warn('[EfficientMediaSessionHandler] Metadata update failed:', error)
    } finally {
      this.pendingMetadataUpdate = null
      this.metadataBatchTimer = null
    }
  }

  /**
   * Lazy load media session features based on usage
   */
  enableFeature(feature: keyof MediaSessionFeatures): void {
    if (!this.features[feature]) {
      this.features[feature] = true
      console.log(`[EfficientMediaSessionHandler] Enabled feature: ${feature}`)
    }
  }

  /**
   * Disable media session features to save resources
   */
  disableFeature(feature: keyof MediaSessionFeatures): void {
    if (this.features[feature]) {
      this.features[feature] = false
      console.log(`[EfficientMediaSessionHandler] Disabled feature: ${feature}`)
      
      // Stop related operations
      if (feature === 'positionUpdates') {
        this.stopPositionUpdates()
      }
    }
  }

  /**
   * Get current optimization status
   */
  getOptimizationStatus(): {
    updateFrequency: number
    isVisible: boolean
    batteryOptimized: boolean
    features: MediaSessionFeatures
    pendingUpdates: boolean
  } {
    return {
      updateFrequency: this.updateFrequency,
      isVisible: this.isVisible,
      batteryOptimized: this.batteryOptimized,
      features: { ...this.features },
      pendingUpdates: this.pendingMetadataUpdate !== null
    }
  }

  /**
   * Force immediate optimization based on current conditions
   */
  optimizeNow(): void {
    this.adjustUpdateFrequency()
    
    // Flush any pending metadata updates
    if (this.pendingMetadataUpdate && this.metadataBatchTimer) {
      clearTimeout(this.metadataBatchTimer)
      this.metadataBatchTimer = null
      // Note: Cannot flush without mediaSessionManager reference
      console.log('[EfficientMediaSessionHandler] Optimization triggered - pending metadata will be flushed on next update')
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.stopPositionUpdates()
    
    if (this.metadataBatchTimer) {
      clearTimeout(this.metadataBatchTimer)
      this.metadataBatchTimer = null
    }

    this.pendingMetadataUpdate = null
    
    console.log('[EfficientMediaSessionHandler] Cleanup complete')
  }
}

/**
 * Composable for efficient media session event handling
 */
export function useEfficientMediaSessionHandler(features?: Partial<MediaSessionFeatures>) {
  const handler = new EfficientMediaSessionHandler(features)

  // Cleanup on unmount
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
      handler.cleanup()
    })
  }

  return {
    handler,
    startOptimizedPositionUpdates: handler.startOptimizedPositionUpdates.bind(handler),
    stopPositionUpdates: handler.stopPositionUpdates.bind(handler),
    batchMetadataUpdate: handler.batchMetadataUpdate.bind(handler),
    enableFeature: handler.enableFeature.bind(handler),
    disableFeature: handler.disableFeature.bind(handler),
    getOptimizationStatus: handler.getOptimizationStatus.bind(handler),
    optimizeNow: handler.optimizeNow.bind(handler),
    cleanup: handler.cleanup.bind(handler)
  }
}