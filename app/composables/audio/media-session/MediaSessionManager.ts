/**
 * MediaSessionManager - Follows Web.dev Media Session API best practices
 * 
 * Key principles implemented:
 * 1. Set metadata → action handlers → playback state → position state sequence
 * 2. Register action handlers ONCE during initialization (not repeatedly)
 * 3. Update playback state immediately when starting/pausing
 * 4. Update metadata before changing playback state
 * 5. Maintain regular position state updates
 */

import { ActionHandlerRegistry, type ActionHandlerConfig } from './ActionHandlerRegistry'

export interface MediaSessionConfiguration {
  platform: 'android' | 'ios' | 'desktop'
  androidVersion?: number
  deviceManufacturer?: string
  supportsWebLocks: boolean
  backgroundExecutionLimits: boolean
  customMediaSessionBehavior?: AndroidCustomBehavior
}

export interface AndroidCustomBehavior {
  requiresActionHandlerReregistration: boolean
  hasStrictBackgroundLimits: boolean
  metadataUpdateDelay: number
  playbackStateTransitionDelay: number
}

export interface MediaSessionState {
  initialized: boolean
  actionHandlersRegistered: boolean
  currentMetadata: MediaMetadata | null
  currentPlaybackState: MediaSessionPlaybackState
  positionStateActive: boolean
}

export interface MediaSessionCallbacks {
  onPlay: () => Promise<void> | void
  onPause: () => Promise<void> | void
  onNextTrack: () => Promise<void> | void
  onPreviousTrack: () => Promise<void> | void
  onSeekTo?: (details: MediaSessionActionDetails) => Promise<void> | void
  onSeekForward?: (details: MediaSessionActionDetails) => Promise<void> | void
  onSeekBackward?: (details: MediaSessionActionDetails) => Promise<void> | void
}

export class MediaSessionManager {
  private config: MediaSessionConfiguration
  private state: MediaSessionState
  private callbacks: MediaSessionCallbacks
  private actionRegistry: ActionHandlerRegistry
  private positionUpdateInterval: number | null = null
  private isClient: boolean

  constructor(config: MediaSessionConfiguration, callbacks: MediaSessionCallbacks) {
    this.config = config
    this.callbacks = callbacks
    this.isClient = typeof window !== 'undefined' && typeof navigator !== 'undefined'
    this.actionRegistry = new ActionHandlerRegistry(config.platform)
    
    this.state = {
      initialized: false,
      actionHandlersRegistered: false,
      currentMetadata: null,
      currentPlaybackState: 'none',
      positionStateActive: false
    }
  }

  /**
   * Initialize MediaSession following Web.dev recommended sequence:
   * 1. Platform detection and configuration
   * 2. Initial metadata setup
   * 3. Action handler registration (ONCE)
   * 4. Initial playback state
   * 5. Position state preparation
   */
  async initialize(): Promise<void> {
    if (!this.isClient || !('mediaSession' in navigator)) {
      console.warn('[MediaSessionManager] MediaSession API not available')
      return
    }

    if (this.state.initialized) {
      console.warn('[MediaSessionManager] Already initialized')
      return
    }

    try {
      console.log('[MediaSessionManager] Initializing with config:', this.config)

      // Step 1: Set initial metadata (Web.dev recommendation)
      this.setInitialMetadata()

      // Step 2: Register action handlers ONCE (Web.dev best practice)
      this.registerActionHandlers()

      // Step 3: Set initial playback state
      navigator.mediaSession.playbackState = 'none'
      this.state.currentPlaybackState = 'none'

      // Step 4: Mark as initialized
      this.state.initialized = true

      console.log('[MediaSessionManager] Initialization complete')
    } catch (error) {
      console.error('[MediaSessionManager] Initialization failed:', error)
      throw error
    }
  }

  /**
   * Set initial metadata following Web.dev guidelines
   */
  private setInitialMetadata(): void {
    if (!this.isClient || !('mediaSession' in navigator)) return

    const initialMetadata = new MediaMetadata({
      title: 'อัลกุรอาน - Al-Quran',
      artist: 'เลือกซูเราะฮ์เพื่อเริ่มฟัง',
      album: 'อัลกุรอาน - Al-Quran',
      artwork: [
        {
          src: '/cover.jpg',
          sizes: '512x512',
          type: 'image/jpeg'
        },
        {
          src: '/favicon.ico',
          sizes: '48x48',
          type: 'image/x-icon'
        }
      ]
    })

    navigator.mediaSession.metadata = initialMetadata
    this.state.currentMetadata = initialMetadata
    console.log('[MediaSessionManager] Initial metadata set')
  }

  /**
   * Register action handlers ONCE during initialization (Web.dev best practice)
   * Uses ActionHandlerRegistry for proper handler management
   */
  private registerActionHandlers(): void {
    if (!this.isClient || !('mediaSession' in navigator)) return
    if (this.state.actionHandlersRegistered) {
      console.warn('[MediaSessionManager] Action handlers already registered')
      return
    }

    // Configure handlers based on platform
    let handlerConfigs: ActionHandlerConfig[]
    
    if (this.config.platform === 'ios') {
      // iOS-specific handlers (no seek handlers due to conflicts)
      handlerConfigs = ActionHandlerRegistry.createiOSHandlers({
        onPlay: this.callbacks.onPlay,
        onPause: this.callbacks.onPause,
        onNextTrack: this.callbacks.onNextTrack,
        onPreviousTrack: this.callbacks.onPreviousTrack
      })
    } else if (this.config.platform === 'android' && this.callbacks.onSeekTo) {
      // Android-specific handlers (full feature set)
      handlerConfigs = ActionHandlerRegistry.createAndroidHandlers({
        onPlay: this.callbacks.onPlay,
        onPause: this.callbacks.onPause,
        onNextTrack: this.callbacks.onNextTrack,
        onPreviousTrack: this.callbacks.onPreviousTrack,
        onSeekTo: this.callbacks.onSeekTo,
        onSeekForward: this.callbacks.onSeekForward || (() => {}),
        onSeekBackward: this.callbacks.onSeekBackward || (() => {})
      })
    } else {
      // Standard handlers for desktop or when seek callbacks are not available
      handlerConfigs = ActionHandlerRegistry.createStandardHandlers({
        onPlay: this.callbacks.onPlay,
        onPause: this.callbacks.onPause,
        onNextTrack: this.callbacks.onNextTrack,
        onPreviousTrack: this.callbacks.onPreviousTrack,
        onSeekTo: this.callbacks.onSeekTo,
        onSeekForward: this.callbacks.onSeekForward,
        onSeekBackward: this.callbacks.onSeekBackward
      })
    }

    // Add handlers to registry
    for (const config of handlerConfigs) {
      this.actionRegistry.addHandler(config)
    }

    // Register all handlers at once
    const success = this.actionRegistry.registerAllHandlers()
    this.state.actionHandlersRegistered = success

    if (success) {
      console.log(`[MediaSessionManager] Successfully registered ${this.actionRegistry.getRegisteredCount()} action handlers`)
    } else {
      console.error('[MediaSessionManager] Failed to register action handlers')
    }
  }

  /**
   * Update metadata following Web.dev guidelines:
   * - Update metadata BEFORE changing playback state
   * - Ensure metadata is valid and complete
   */
  updateMetadata(metadata: {
    title: string
    artist: string
    album?: string
    artwork?: MediaImage[]
  }): void {
    if (!this.isClient || !('mediaSession' in navigator)) return

    try {
      const mediaMetadata = new MediaMetadata({
        title: metadata.title,
        artist: metadata.artist,
        album: metadata.album || 'อัลกุรอาน - Al-Quran',
        artwork: metadata.artwork || [
          {
            src: '/cover.jpg',
            sizes: '512x512',
            type: 'image/jpeg'
          }
        ]
      })

      navigator.mediaSession.metadata = mediaMetadata
      this.state.currentMetadata = mediaMetadata
      
      console.log(`[MediaSessionManager] Updated metadata: ${metadata.title} by ${metadata.artist}`)
    } catch (error) {
      console.error('[MediaSessionManager] Failed to update metadata:', error)
    }
  }

  /**
   * Update playback state following Web.dev recommendations:
   * - Set playback state immediately when starting/pausing
   * - Ensure metadata is updated before state changes
   */
  updatePlaybackState(state: MediaSessionPlaybackState): void {
    if (!this.isClient || !('mediaSession' in navigator)) return
    if (!this.state.initialized) {
      console.warn('[MediaSessionManager] Not initialized, cannot update playback state')
      return
    }

    try {
      // Apply Android-specific delays if configured
      const delay = this.config.customMediaSessionBehavior?.playbackStateTransitionDelay || 0
      
      if (delay > 0) {
        setTimeout(() => {
          navigator.mediaSession.playbackState = state
          this.state.currentPlaybackState = state
        }, delay)
      } else {
        navigator.mediaSession.playbackState = state
        this.state.currentPlaybackState = state
      }

      console.log(`[MediaSessionManager] Updated playback state to: ${state}`)
    } catch (error) {
      console.error('[MediaSessionManager] Failed to update playback state:', error)
    }
  }

  /**
   * Update position state following Web.dev guidelines:
   * - Regular but efficient updates
   * - Validate all parameters before setting
   */
  updatePositionState(position: {
    duration: number
    playbackRate: number
    position: number
  }): void {
    if (!this.isClient || !('mediaSession' in navigator)) return
    if (!this.state.initialized) return

    // Validate parameters (Web.dev requirement)
    if (!isFinite(position.duration) || !isFinite(position.position) || !isFinite(position.playbackRate)) {
      console.warn('[MediaSessionManager] Invalid position state parameters:', position)
      return
    }

    if (position.duration <= 0 || position.position < 0 || position.playbackRate <= 0) {
      console.warn('[MediaSessionManager] Invalid position state values:', position)
      return
    }

    try {
      navigator.mediaSession.setPositionState({
        duration: position.duration,
        playbackRate: position.playbackRate,
        position: Math.min(position.position, position.duration) // Ensure position doesn't exceed duration
      })

      this.state.positionStateActive = true
    } catch (error) {
      console.warn('[MediaSessionManager] Failed to update position state:', error)
    }
  }

  /**
   * Start regular position state updates (Web.dev recommendation)
   */
  startPositionUpdates(getCurrentPosition: () => { duration: number; position: number; playbackRate: number }): void {
    if (this.positionUpdateInterval) {
      this.stopPositionUpdates()
    }

    this.positionUpdateInterval = window.setInterval(() => {
      const positionData = getCurrentPosition()
      this.updatePositionState(positionData)
    }, 3000) // Update every 3 seconds (Web.dev recommendation)

    console.log('[MediaSessionManager] Started position updates')
  }

  /**
   * Stop position state updates
   */
  stopPositionUpdates(): void {
    if (this.positionUpdateInterval) {
      clearInterval(this.positionUpdateInterval)
      this.positionUpdateInterval = null
      console.log('[MediaSessionManager] Stopped position updates')
    }
  }

  /**
   * Validate that action handlers are still registered (for error recovery)
   */
  validateActionHandlers(): boolean {
    if (!this.isClient || !('mediaSession' in navigator)) return false
    
    return this.actionRegistry.validateHandlers() && this.state.initialized
  }

  /**
   * Re-register action handlers if validation fails (recovery mechanism)
   */
  reregisterActionHandlers(): boolean {
    if (!this.isClient || !('mediaSession' in navigator)) return false
    
    console.log('[MediaSessionManager] Re-registering action handlers')
    const success = this.actionRegistry.reregisterHandlers()
    this.state.actionHandlersRegistered = success
    
    return success
  }

  /**
   * Get action handler status for debugging
   */
  getActionHandlerStatus(): Map<MediaSessionAction, any> {
    return this.actionRegistry.getAllHandlerStatuses()
  }

  /**
   * Get current MediaSession state for debugging
   */
  getState(): MediaSessionState {
    return { ...this.state }
  }

  /**
   * Detect platform configuration
   */
  static detectPlatform(): MediaSessionConfiguration {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        platform: 'desktop',
        supportsWebLocks: false,
        backgroundExecutionLimits: false
      }
    }

    const userAgent = navigator.userAgent
    const isiOS = /iPad|iPhone|iPod/.test(userAgent)
    const isAndroid = /Android/.test(userAgent)
    
    // Detect Android version
    let androidVersion: number | undefined
    if (isAndroid) {
      const match = userAgent.match(/Android (\d+)/)
      androidVersion = match && match[1] ? parseInt(match[1]) : undefined
    }

    // Detect device manufacturer for Android
    let deviceManufacturer: string | undefined
    if (isAndroid) {
      if (userAgent.includes('Samsung')) deviceManufacturer = 'samsung'
      else if (userAgent.includes('Xiaomi')) deviceManufacturer = 'xiaomi'
      else if (userAgent.includes('Huawei')) deviceManufacturer = 'huawei'
      else if (userAgent.includes('OnePlus')) deviceManufacturer = 'oneplus'
    }

    const platform = isiOS ? 'ios' : isAndroid ? 'android' : 'desktop'
    const supportsWebLocks = 'locks' in navigator
    const backgroundExecutionLimits = isAndroid || isiOS

    // Android-specific behavior configuration
    let customMediaSessionBehavior: AndroidCustomBehavior | undefined
    if (isAndroid) {
      customMediaSessionBehavior = {
        requiresActionHandlerReregistration: deviceManufacturer === 'xiaomi', // MIUI has issues
        hasStrictBackgroundLimits: (androidVersion || 0) >= 12, // Android 12+ restrictions
        metadataUpdateDelay: deviceManufacturer === 'samsung' ? 100 : 0, // Samsung needs slight delay
        playbackStateTransitionDelay: 0
      }
    }

    return {
      platform,
      androidVersion: androidVersion,
      deviceManufacturer: deviceManufacturer,
      supportsWebLocks,
      backgroundExecutionLimits,
      customMediaSessionBehavior
    }
  }

  /**
   * Cleanup MediaSession resources
   */
  cleanup(): void {
    this.stopPositionUpdates()
    
    // Use ActionHandlerRegistry for proper cleanup
    this.actionRegistry.clearAllHandlers()
    
    if (this.isClient && 'mediaSession' in navigator && this.state.initialized) {
      // Reset MediaSession state
      try {
        navigator.mediaSession.playbackState = 'none'
        navigator.mediaSession.metadata = null
      } catch (error) {
        console.warn('[MediaSessionManager] Error during cleanup:', error)
      }
    }

    this.state = {
      initialized: false,
      actionHandlersRegistered: false,
      currentMetadata: null,
      currentPlaybackState: 'none',
      positionStateActive: false
    }

    console.log('[MediaSessionManager] Cleanup complete')
  }
}