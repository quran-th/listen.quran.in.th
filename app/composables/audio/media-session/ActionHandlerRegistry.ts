/**
 * ActionHandlerRegistry - Manages MediaSession action handler registration following Web.dev best practices
 * 
 * Key principles:
 * 1. Register action handlers ONCE during initialization (not repeatedly)
 * 2. Remove redundant setActionHandler calls from track transition logic
 * 3. Add validation to ensure handlers remain registered
 * 4. Platform-specific handler configuration
 */

export interface ActionHandlerConfig {
  action: MediaSessionAction
  handler: MediaSessionActionHandler
  platform?: 'all' | 'ios' | 'android' | 'desktop'
  required: boolean
}

export interface ActionHandlerState {
  registered: boolean
  lastRegistered: number
  platform: string
  error?: string
}

export class ActionHandlerRegistry {
  private handlers: Map<MediaSessionAction, ActionHandlerConfig> = new Map()
  private handlerStates: Map<MediaSessionAction, ActionHandlerState> = new Map()
  private isClient: boolean
  private platform: 'ios' | 'android' | 'desktop'
  private registrationComplete: boolean = false

  constructor(platform: 'ios' | 'android' | 'desktop') {
    this.isClient = typeof window !== 'undefined' && typeof navigator !== 'undefined'
    this.platform = platform
  }

  /**
   * Add action handler configuration (does not register immediately)
   */
  addHandler(config: ActionHandlerConfig): void {
    // Check platform compatibility
    if (config.platform && config.platform !== 'all' && config.platform !== this.platform) {
      console.log(`[ActionHandlerRegistry] Skipping ${config.action} - not compatible with ${this.platform}`)
      return
    }

    this.handlers.set(config.action, config)
    console.log(`[ActionHandlerRegistry] Added handler config for ${config.action}`)
  }

  /**
   * Register all configured handlers ONCE (Web.dev best practice)
   */
  registerAllHandlers(): boolean {
    if (!this.isClient || !('mediaSession' in navigator)) {
      console.warn('[ActionHandlerRegistry] MediaSession API not available')
      return false
    }

    if (this.registrationComplete) {
      console.warn('[ActionHandlerRegistry] Handlers already registered')
      return true
    }

    let successCount = 0
    let totalCount = 0

    for (const [action, config] of this.handlers) {
      totalCount++
      
      try {
        navigator.mediaSession.setActionHandler(action, config.handler)
        
        this.handlerStates.set(action, {
          registered: true,
          lastRegistered: Date.now(),
          platform: this.platform
        })
        
        successCount++
        console.log(`[ActionHandlerRegistry] Registered ${action} handler`)
        
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        
        this.handlerStates.set(action, {
          registered: false,
          lastRegistered: 0,
          platform: this.platform,
          error: errorMessage
        })
        
        if (config.required) {
          console.error(`[ActionHandlerRegistry] Failed to register required handler ${action}:`, error)
        } else {
          console.warn(`[ActionHandlerRegistry] Failed to register optional handler ${action}:`, error)
        }
      }
    }

    this.registrationComplete = successCount > 0
    console.log(`[ActionHandlerRegistry] Registration complete: ${successCount}/${totalCount} handlers registered`)
    
    return this.registrationComplete
  }

  /**
   * Validate that all required handlers are still registered
   * This helps detect when the browser has cleared handlers
   */
  validateHandlers(): boolean {
    if (!this.isClient || !('mediaSession' in navigator)) {
      return false
    }

    let allRequiredRegistered = true

    for (const [action, config] of this.handlers) {
      if (!config.required) continue

      const state = this.handlerStates.get(action)
      if (!state || !state.registered) {
        console.warn(`[ActionHandlerRegistry] Required handler ${action} is not registered`)
        allRequiredRegistered = false
      }
    }

    return allRequiredRegistered
  }

  /**
   * Re-register handlers if validation fails (recovery mechanism)
   */
  reregisterHandlers(): boolean {
    console.log('[ActionHandlerRegistry] Re-registering handlers')
    
    // Reset registration state
    this.registrationComplete = false
    this.handlerStates.clear()
    
    // Re-register all handlers
    return this.registerAllHandlers()
  }

  /**
   * Get handler registration status
   */
  getHandlerStatus(action: MediaSessionAction): ActionHandlerState | null {
    return this.handlerStates.get(action) || null
  }

  /**
   * Get all handler statuses for debugging
   */
  getAllHandlerStatuses(): Map<MediaSessionAction, ActionHandlerState> {
    return new Map(this.handlerStates)
  }

  /**
   * Check if registration is complete
   */
  isRegistrationComplete(): boolean {
    return this.registrationComplete
  }

  /**
   * Get count of successfully registered handlers
   */
  getRegisteredCount(): number {
    let count = 0
    for (const state of this.handlerStates.values()) {
      if (state.registered) count++
    }
    return count
  }

  /**
   * Clear all handlers (for cleanup)
   */
  clearAllHandlers(): void {
    if (!this.isClient || !('mediaSession' in navigator)) {
      return
    }

    for (const action of this.handlers.keys()) {
      try {
        navigator.mediaSession.setActionHandler(action, null)
        console.log(`[ActionHandlerRegistry] Cleared handler for ${action}`)
      } catch (error) {
        console.warn(`[ActionHandlerRegistry] Failed to clear handler ${action}:`, error)
      }
    }

    this.handlerStates.clear()
    this.registrationComplete = false
    console.log('[ActionHandlerRegistry] All handlers cleared')
  }

  /**
   * Create standard handler configurations for different platforms
   */
  static createStandardHandlers(callbacks: {
    onPlay: () => Promise<void> | void
    onPause: () => Promise<void> | void
    onNextTrack: () => Promise<void> | void
    onPreviousTrack: () => Promise<void> | void
    onSeekTo?: (details: MediaSessionActionDetails) => Promise<void> | void
    onSeekForward?: (details: MediaSessionActionDetails) => Promise<void> | void
    onSeekBackward?: (details: MediaSessionActionDetails) => Promise<void> | void
  }): ActionHandlerConfig[] {
    
    const baseHandlers: ActionHandlerConfig[] = [
      {
        action: 'play',
        handler: () => callbacks.onPlay(),
        platform: 'all',
        required: true
      },
      {
        action: 'pause',
        handler: () => callbacks.onPause(),
        platform: 'all',
        required: true
      },
      {
        action: 'nexttrack',
        handler: () => callbacks.onNextTrack(),
        platform: 'all',
        required: true
      },
      {
        action: 'previoustrack',
        handler: () => callbacks.onPreviousTrack(),
        platform: 'all',
        required: true
      }
    ]

    // Add seek handlers for non-iOS platforms (iOS has conflicts)
    const seekHandlers: ActionHandlerConfig[] = []
    
    if (callbacks.onSeekTo) {
      seekHandlers.push({
        action: 'seekto',
        handler: (details) => callbacks.onSeekTo!(details),
        platform: 'android', // Primarily for Android
        required: false
      })
    }

    if (callbacks.onSeekForward) {
      seekHandlers.push({
        action: 'seekforward',
        handler: (details) => callbacks.onSeekForward!(details),
        platform: 'android',
        required: false
      })
    }

    if (callbacks.onSeekBackward) {
      seekHandlers.push({
        action: 'seekbackward',
        handler: (details) => callbacks.onSeekBackward!(details),
        platform: 'android',
        required: false
      })
    }

    return [...baseHandlers, ...seekHandlers]
  }

  /**
   * Create iOS-specific handler configurations (no seek handlers due to conflicts)
   */
  static createiOSHandlers(callbacks: {
    onPlay: () => Promise<void> | void
    onPause: () => Promise<void> | void
    onNextTrack: () => Promise<void> | void
    onPreviousTrack: () => Promise<void> | void
  }): ActionHandlerConfig[] {
    
    return [
      {
        action: 'play',
        handler: () => callbacks.onPlay(),
        platform: 'ios',
        required: true
      },
      {
        action: 'pause',
        handler: () => callbacks.onPause(),
        platform: 'ios',
        required: true
      },
      {
        action: 'nexttrack',
        handler: () => callbacks.onNextTrack(),
        platform: 'ios',
        required: true
      },
      {
        action: 'previoustrack',
        handler: () => callbacks.onPreviousTrack(),
        platform: 'ios',
        required: true
      }
    ]
  }

  /**
   * Create Android-specific handler configurations (full feature set)
   */
  static createAndroidHandlers(callbacks: {
    onPlay: () => Promise<void> | void
    onPause: () => Promise<void> | void
    onNextTrack: () => Promise<void> | void
    onPreviousTrack: () => Promise<void> | void
    onSeekTo: (details: MediaSessionActionDetails) => Promise<void> | void
    onSeekForward: (details: MediaSessionActionDetails) => Promise<void> | void
    onSeekBackward: (details: MediaSessionActionDetails) => Promise<void> | void
  }): ActionHandlerConfig[] {
    
    return [
      {
        action: 'play',
        handler: () => callbacks.onPlay(),
        platform: 'android',
        required: true
      },
      {
        action: 'pause',
        handler: () => callbacks.onPause(),
        platform: 'android',
        required: true
      },
      {
        action: 'nexttrack',
        handler: () => callbacks.onNextTrack(),
        platform: 'android',
        required: true
      },
      {
        action: 'previoustrack',
        handler: () => callbacks.onPreviousTrack(),
        platform: 'android',
        required: true
      },
      {
        action: 'seekto',
        handler: (details) => callbacks.onSeekTo(details),
        platform: 'android',
        required: false
      },
      {
        action: 'seekforward',
        handler: (details) => callbacks.onSeekForward(details),
        platform: 'android',
        required: false
      },
      {
        action: 'seekbackward',
        handler: (details) => callbacks.onSeekBackward(details),
        platform: 'android',
        required: false
      }
    ]
  }
}