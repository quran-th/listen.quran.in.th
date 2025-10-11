/**
 * FallbackModeManager - Graceful degradation for media session failures
 * 
 * Provides basic audio controls and user notifications when media session
 * completely fails, maintaining core playback functionality.
 */

export interface FallbackModeConfig {
  enableUserNotifications: boolean
  enableBasicControls: boolean
  enableManualRecovery: boolean
  notificationTimeoutMs: number
}

export interface FallbackNotification {
  id: string
  type: 'warning' | 'error' | 'info'
  title: string
  message: string
  timestamp: number
  actions?: FallbackAction[]
  dismissed?: boolean
}

export interface FallbackAction {
  id: string
  label: string
  handler: () => void
}

export class FallbackModeManager {
  private config: FallbackModeConfig
  private isActive = false
  private audioElement: HTMLAudioElement | null = null
  private notifications: FallbackNotification[] = []
  private onNotificationChange?: (notifications: FallbackNotification[]) => void
  private basicControlsEnabled = false

  constructor(config: Partial<FallbackModeConfig> = {}) {
    this.config = {
      enableUserNotifications: true,
      enableBasicControls: true,
      enableManualRecovery: true,
      notificationTimeoutMs: 10000, // 10 seconds
      ...config
    }
  }

  /**
   * Activates fallback mode when media session fails
   */
  async activate(audioElement: HTMLAudioElement, reason?: string): Promise<void> {
    if (this.isActive) {
      console.warn('Fallback mode already active')
      return
    }

    console.warn('Activating fallback mode:', reason)
    this.isActive = true
    this.audioElement = audioElement

    // Enable basic audio controls
    if (this.config.enableBasicControls) {
      await this.enableBasicControls()
    }

    // Show user notification
    if (this.config.enableUserNotifications) {
      this.showFallbackNotification(reason)
    }

    // Set up basic event listeners
    this.setupBasicEventListeners()
  }

  /**
   * Deactivates fallback mode and restores normal operation
   */
  async deactivate(): Promise<void> {
    if (!this.isActive) {
      return
    }

    console.log('Deactivating fallback mode')
    this.isActive = false

    // Clean up basic controls
    if (this.basicControlsEnabled) {
      this.disableBasicControls()
    }

    // Clear notifications
    this.clearAllNotifications()

    // Remove event listeners
    this.removeBasicEventListeners()

    this.audioElement = null
  }

  /**
   * Enables basic audio controls as fallback
   */
  private async enableBasicControls(): Promise<void> {
    if (!this.audioElement) {
      console.error('No audio element available for basic controls')
      return
    }

    try {
      console.log('Enabling basic audio controls')
      this.basicControlsEnabled = true

      // Ensure audio element has basic controls
      this.audioElement.controls = true

      // Add keyboard shortcuts for basic control
      this.setupKeyboardShortcuts()

      console.log('Basic audio controls enabled')
    } catch (error) {
      console.error('Failed to enable basic controls:', error)
    }
  }

  /**
   * Disables basic audio controls
   */
  private disableBasicControls(): void {
    if (!this.audioElement) {
      return
    }

    try {
      console.log('Disabling basic audio controls')
      
      // Remove keyboard shortcuts
      this.removeKeyboardShortcuts()

      // Hide native controls if they were added
      this.audioElement.controls = false

      this.basicControlsEnabled = false
      console.log('Basic audio controls disabled')
    } catch (error) {
      console.error('Failed to disable basic controls:', error)
    }
  }

  /**
   * Sets up keyboard shortcuts for basic control
   */
  private setupKeyboardShortcuts(): void {
    document.addEventListener('keydown', this.handleKeyboardShortcut)
  }

  /**
   * Removes keyboard shortcuts
   */
  private removeKeyboardShortcuts(): void {
    document.removeEventListener('keydown', this.handleKeyboardShortcut)
  }

  /**
   * Handles keyboard shortcuts for basic control
   */
  private handleKeyboardShortcut = (event: KeyboardEvent): void => {
    if (!this.audioElement || !this.isActive) {
      return
    }

    // Only handle shortcuts when no input is focused
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return
    }

    try {
      switch (event.code) {
        case 'Space':
          event.preventDefault()
          if (this.audioElement.paused) {
            this.audioElement.play()
          } else {
            this.audioElement.pause()
          }
          break
        
        case 'ArrowLeft':
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault()
            this.audioElement.currentTime = Math.max(0, this.audioElement.currentTime - 10)
          }
          break
        
        case 'ArrowRight':
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault()
            this.audioElement.currentTime = Math.min(
              this.audioElement.duration || 0,
              this.audioElement.currentTime + 10
            )
          }
          break
      }
    } catch (error) {
      console.error('Keyboard shortcut handling failed:', error)
    }
  }

  /**
   * Sets up basic event listeners for audio element
   */
  private setupBasicEventListeners(): void {
    if (!this.audioElement) {
      return
    }

    this.audioElement.addEventListener('play', this.handleBasicPlay)
    this.audioElement.addEventListener('pause', this.handleBasicPause)
    this.audioElement.addEventListener('ended', this.handleBasicEnded)
    this.audioElement.addEventListener('error', this.handleBasicError)
  }

  /**
   * Removes basic event listeners
   */
  private removeBasicEventListeners(): void {
    if (!this.audioElement) {
      return
    }

    this.audioElement.removeEventListener('play', this.handleBasicPlay)
    this.audioElement.removeEventListener('pause', this.handleBasicPause)
    this.audioElement.removeEventListener('ended', this.handleBasicEnded)
    this.audioElement.removeEventListener('error', this.handleBasicError)
  }

  /**
   * Basic event handlers
   */
  private handleBasicPlay = (): void => {
    console.log('Fallback mode: Audio playing')
  }

  private handleBasicPause = (): void => {
    console.log('Fallback mode: Audio paused')
  }

  private handleBasicEnded = (): void => {
    console.log('Fallback mode: Audio ended')
    this.showNotification({
      type: 'info',
      title: 'Track Ended',
      message: 'Media session is in fallback mode. Use manual controls to continue.',
      actions: this.config.enableManualRecovery ? [
        {
          id: 'retry-recovery',
          label: 'Try Recovery',
          handler: () => this.triggerManualRecovery()
        }
      ] : undefined
    })
  }

  private handleBasicError = (event: Event): void => {
    console.error('Fallback mode: Audio error', event)
    this.showNotification({
      type: 'error',
      title: 'Playback Error',
      message: 'An error occurred during playback in fallback mode.',
    })
  }

  /**
   * Shows fallback mode notification to user
   */
  private showFallbackNotification(reason?: string): void {
    const message = reason 
      ? `Media session controls are temporarily unavailable: ${reason}. Using basic controls.`
      : 'Media session controls are temporarily unavailable. Using basic controls.'

    this.showNotification({
      type: 'warning',
      title: 'Limited Media Controls',
      message,
      actions: this.config.enableManualRecovery ? [
        {
          id: 'manual-recovery',
          label: 'Try Recovery',
          handler: () => this.triggerManualRecovery()
        },
        {
          id: 'dismiss',
          label: 'Dismiss',
          handler: () => this.dismissNotification('fallback-mode')
        }
      ] : undefined
    })
  }

  /**
   * Shows a notification to the user
   */
  private showNotification(notification: Omit<FallbackNotification, 'id' | 'timestamp'>): void {
    const fullNotification: FallbackNotification = {
      id: notification.type === 'warning' ? 'fallback-mode' : `notification-${Date.now()}`,
      timestamp: Date.now(),
      ...notification
    }

    // Remove existing notification with same ID
    this.notifications = this.notifications.filter(n => n.id !== fullNotification.id)
    
    // Add new notification
    this.notifications.push(fullNotification)

    // Auto-dismiss after timeout
    if (this.config.notificationTimeoutMs > 0) {
      setTimeout(() => {
        this.dismissNotification(fullNotification.id)
      }, this.config.notificationTimeoutMs)
    }

    // Notify callback
    if (this.onNotificationChange) {
      this.onNotificationChange([...this.notifications])
    }

    console.log('Fallback notification:', fullNotification)
  }

  /**
   * Dismisses a notification
   */
  dismissNotification(id: string): void {
    const notification = this.notifications.find(n => n.id === id)
    if (notification) {
      notification.dismissed = true
      this.notifications = this.notifications.filter(n => n.id !== id)
      
      if (this.onNotificationChange) {
        this.onNotificationChange([...this.notifications])
      }
    }
  }

  /**
   * Clears all notifications
   */
  private clearAllNotifications(): void {
    this.notifications = []
    if (this.onNotificationChange) {
      this.onNotificationChange([])
    }
  }

  /**
   * Triggers manual recovery attempt
   */
  private triggerManualRecovery(): void {
    console.log('Manual recovery triggered by user')
    
    this.showNotification({
      type: 'info',
      title: 'Recovery Attempt',
      message: 'Attempting to restore media session controls...'
    })

    // Emit recovery event that can be handled by the media session manager
    const event = new CustomEvent('fallback-manual-recovery', {
      detail: { timestamp: Date.now() }
    })
    document.dispatchEvent(event)
  }

  /**
   * Sets notification change callback
   */
  setNotificationChangeCallback(callback: (notifications: FallbackNotification[]) => void): void {
    this.onNotificationChange = callback
  }

  /**
   * Gets current notifications
   */
  getNotifications(): FallbackNotification[] {
    return [...this.notifications]
  }

  /**
   * Checks if fallback mode is active
   */
  isActivated(): boolean {
    return this.isActive
  }

  /**
   * Gets fallback mode status
   */
  getStatus(): {
    active: boolean
    basicControlsEnabled: boolean
    notificationCount: number
    reason?: string
  } {
    return {
      active: this.isActive,
      basicControlsEnabled: this.basicControlsEnabled,
      notificationCount: this.notifications.length
    }
  }

  /**
   * Provides basic playback control methods
   */
  getBasicControls() {
    if (!this.isActive || !this.audioElement) {
      return null
    }

    return {
      play: async () => {
        try {
          await this.audioElement!.play()
        } catch (error) {
          console.error('Fallback play failed:', error)
          this.showNotification({
            type: 'error',
            title: 'Play Failed',
            message: 'Unable to start playback in fallback mode.'
          })
        }
      },
      
      pause: () => {
        try {
          this.audioElement!.pause()
        } catch (error) {
          console.error('Fallback pause failed:', error)
        }
      },
      
      seek: (time: number) => {
        try {
          this.audioElement!.currentTime = time
        } catch (error) {
          console.error('Fallback seek failed:', error)
        }
      },
      
      setVolume: (volume: number) => {
        try {
          this.audioElement!.volume = Math.max(0, Math.min(1, volume))
        } catch (error) {
          console.error('Fallback volume change failed:', error)
        }
      }
    }
  }
}