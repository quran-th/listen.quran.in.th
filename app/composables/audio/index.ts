// Audio Core
export { useAudioPlayer } from './core/useAudioPlayer'
export { useAudioConfig } from './core/useAudioConfig'
export { useAndroidShuffleIntegration } from './core/useAndroidShuffleIntegration'

// Audio Utilities
export * from './utils/audioUtils'
export * from './utils/wakeLockUtils'

// Media Session
export { MediaSessionManager } from './media-session/MediaSessionManager'
export { ActionHandlerRegistry } from './media-session/ActionHandlerRegistry'

// Managers
export { PlaybackStateManager } from './managers/PlaybackStateManager'
export { AndroidTrackTransitionManager } from './managers/AndroidTrackTransitionManager'
export { AndroidShuffleManager } from './managers/AndroidShuffleManager'
export { BackgroundExecutionManager } from './managers/BackgroundExecutionManager'
export { SmartWakeLockManager } from './managers/SmartWakeLockManager'
export { FallbackModeManager } from './managers/FallbackModeManager'
export { OptimizedTrackTransitionManager } from './managers/OptimizedTrackTransitionManager'

// Recovery
export { SessionRecoveryService } from './recovery/SessionRecoveryService'
export { MediaSessionHealthMonitor } from './recovery/MediaSessionHealthMonitor'
export { useFallbackNotifications } from './recovery/useFallbackNotifications'

// Debug
export { MediaSessionDebugger } from './debug/MediaSessionDebugger'
export { MediaSessionLogger } from './debug/MediaSessionLogger'
export { MediaSessionMetrics } from './debug/MediaSessionMetrics'
export { useMediaSessionDebug } from './debug/useMediaSessionDebug'

// Utils
export { WebLocksManager } from './utils/WebLocksManager'
export { EfficientMediaSessionHandler } from './utils/EfficientMediaSessionHandler'