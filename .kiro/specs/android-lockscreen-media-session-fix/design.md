# Design Document

## Overview

This design addresses Android lock screen media session reliability issues by following the official Web.dev Media Session API best practices and MDN recommendations. The solution focuses on proper playback state timing, correct action handler management, and adherence to the official media session lifecycle as documented in the Web Platform specifications.

Key principles from the official documentation:
- Set playback state to 'playing' immediately when starting playback, not after audio loads
- Register action handlers once during initialization, not repeatedly during track changes  
- Update metadata before changing playback state for better OS integration
- Maintain regular position state updates for proper lock screen display
- Implement proper error handling as recommended in the Web.dev guide

The design implements these official best practices while adding Android-specific optimizations for track transition reliability.

## Architecture

### Core Components

```mermaid
graph TB
    A[MediaSessionManager] --> B[AndroidMediaSessionHandler]
    A --> C[StandardMediaSessionHandler]
    A --> D[MediaSessionStateManager]
    
    B --> E[AndroidTrackTransitionManager]
    B --> F[AndroidErrorRecoveryManager]
    
    D --> G[PlaybackStateTracker]
    D --> H[MetadataManager]
    D --> I[ActionHandlerRegistry]
    
    E --> J[WebLocksManager]
    E --> K[BackgroundExecutionManager]
    
    F --> L[SessionRecoveryService]
    F --> M[FallbackModeManager]
```

### State Management Flow

```mermaid
stateDiagram-v2
    [*] --> Initializing
    Initializing --> Active : Session Created
    Active --> TrackEnding : Track Near End
    TrackEnding --> Transitioning : Track Ended
    Transitioning --> Active : New Track Loaded
    Transitioning --> Error : Transition Failed
    Error --> Recovering : Auto Recovery
    Recovering --> Active : Recovery Success
    Recovering --> Failed : Recovery Failed
    Failed --> [*] : Manual Reset
    Active --> Paused : User Pause
    Paused --> Active : User Resume
```

## Components and Interfaces

### 1. MediaSessionManager

Central coordinator for all media session operations with platform-specific delegation.

```typescript
interface MediaSessionManager {
  initialize(): Promise<void>
  updatePlaybackState(state: MediaSessionPlaybackState): void
  updateMetadata(metadata: MediaMetadata): void
  handleTrackTransition(mode: PlaybackMode): Promise<void>
  registerActionHandlers(): void
  cleanup(): void
}
```

### 2. AndroidMediaSessionHandler

Android-specific implementation following Web.dev best practices with enhanced timing controls.

```typescript
interface AndroidMediaSessionHandler {
  setupAndroidOptimizations(): void
  handleAndroidTrackTransition(mode: PlaybackMode): Promise<void>
  updatePlaybackStateImmediately(state: MediaSessionPlaybackState): void
  updateMetadataBeforeStateChange(metadata: MediaMetadata): void
  maintainPositionStateUpdates(): void
  handleAndroidSpecificErrors(error: MediaSessionError): Promise<void>
}
```

### 3. MediaSessionStateManager

Manages the internal state machine for media session lifecycle.

```typescript
interface MediaSessionStateManager {
  getCurrentState(): MediaSessionState
  transitionTo(newState: MediaSessionState): void
  isValidTransition(from: MediaSessionState, to: MediaSessionState): boolean
  onStateChange(callback: (state: MediaSessionState) => void): void
}

enum MediaSessionState {
  INITIALIZING = 'initializing',
  ACTIVE = 'active',
  TRACK_ENDING = 'track_ending',
  TRANSITIONING = 'transitioning',
  ERROR = 'error',
  RECOVERING = 'recovering',
  FAILED = 'failed',
  PAUSED = 'paused'
}
```

### 4. AndroidTrackTransitionManager

Handles the critical track transition period with Android-specific optimizations.

```typescript
interface AndroidTrackTransitionManager {
  prepareForTransition(): Promise<void>
  executeTransition(mode: PlaybackMode): Promise<void>
  maintainSessionContinuity(): Promise<void>
  handleTransitionTimeout(): void
}
```

### 5. SessionRecoveryService

Implements automatic recovery mechanisms for failed media sessions.

```typescript
interface SessionRecoveryService {
  detectSessionFailure(): boolean
  attemptRecovery(): Promise<boolean>
  reinitializeSession(): Promise<void>
  notifyRecoveryStatus(success: boolean): void
}
```

## Data Models

### MediaSessionConfiguration

```typescript
interface MediaSessionConfiguration {
  platform: 'android' | 'ios' | 'desktop'
  androidVersion?: number
  deviceManufacturer?: string
  supportsWebLocks: boolean
  backgroundExecutionLimits: boolean
  customMediaSessionBehavior?: AndroidCustomBehavior
}

interface AndroidCustomBehavior {
  requiresActionHandlerReregistration: boolean
  hasStrictBackgroundLimits: boolean
  metadataUpdateDelay: number
  playbackStateTransitionDelay: number
}
```

### TrackTransitionContext

```typescript
interface TrackTransitionContext {
  currentTrack: TrackInfo
  nextTrack: TrackInfo
  playbackMode: PlaybackMode
  transitionReason: 'track_ended' | 'user_next' | 'user_previous'
  lockScreenActive: boolean
  backgroundMode: boolean
}
```

### MediaSessionError

```typescript
interface MediaSessionError {
  type: 'session_lost' | 'action_handler_failed' | 'metadata_update_failed' | 'playback_state_error'
  platform: string
  androidVersion?: number
  timestamp: number
  context: Record<string, any>
  recoverable: boolean
}
```

## Error Handling

### Error Detection Strategy

1. **Session Health Monitoring**: Continuous monitoring of media session responsiveness
2. **Action Handler Validation**: Periodic verification that action handlers are still registered
3. **Playback State Consistency**: Validation that reported state matches actual playback state
4. **Metadata Synchronization**: Ensuring metadata updates are reflected in the OS

### Recovery Mechanisms

```typescript
class MediaSessionRecoveryManager {
  private recoveryStrategies = [
    this.reregisterActionHandlers,
    this.reinitializeMediaSession,
    this.fallbackToBasicControls,
    this.notifyUserOfIssue
  ]

  async attemptRecovery(error: MediaSessionError): Promise<boolean> {
    for (const strategy of this.recoveryStrategies) {
      try {
        const success = await strategy(error)
        if (success) return true
      } catch (recoveryError) {
        console.warn('Recovery strategy failed:', recoveryError)
      }
    }
    return false
  }
}
```

### Android-Specific Error Handling (Following Web.dev Guidelines)

1. **Proper State Sequence**: Follow Web.dev recommended sequence: metadata → playback state → position state
2. **Action Handler Persistence**: Set action handlers once during initialization as per MDN documentation
3. **Position State Maintenance**: Regular position updates as recommended in Web.dev guide
4. **Graceful Degradation**: Implement fallback strategies when Media Session API is not fully supported

## Testing Strategy

### Unit Testing

1. **State Machine Testing**: Verify all valid state transitions and reject invalid ones
2. **Error Recovery Testing**: Test each recovery mechanism in isolation
3. **Platform Detection Testing**: Validate correct platform-specific behavior selection
4. **Timing Critical Operations**: Test track transition timing under various conditions

### Integration Testing

1. **Cross-Platform Compatibility**: Test on multiple Android versions and manufacturers
2. **Background Behavior Testing**: Verify functionality when app is backgrounded
3. **Lock Screen Integration**: Test all controls work correctly on lock screen
4. **Long Session Testing**: Verify stability during extended playback sessions

### Android-Specific Testing

```typescript
describe('Android Media Session Behavior', () => {
  test('maintains session during track transition on Samsung devices', async () => {
    // Test Samsung-specific behavior
  })
  
  test('handles Xiaomi MIUI media session customizations', async () => {
    // Test MIUI-specific adaptations
  })
  
  test('works with Android 12+ media session restrictions', async () => {
    // Test newer Android version compatibility
  })
})
```

### Performance Testing

1. **Battery Usage Monitoring**: Measure impact on battery life during extended use
2. **Memory Leak Detection**: Verify no memory leaks during long sessions
3. **CPU Usage Optimization**: Monitor background CPU usage patterns
4. **Network Efficiency**: Test behavior under poor network conditions

## Implementation Phases

### Phase 1: Core State Management
- Implement MediaSessionStateManager
- Create platform detection system
- Basic error detection and logging

### Phase 2: Android Optimizations
- Implement AndroidMediaSessionHandler
- Add Web Locks API integration
- Create Android-specific track transition logic

### Phase 3: Error Recovery
- Implement SessionRecoveryService
- Add automatic recovery mechanisms
- Create fallback mode handling

### Phase 4: Performance & Monitoring
- Add comprehensive logging system
- Implement performance monitoring
- Create user notification system for issues

## Security Considerations

1. **Background Execution**: Ensure background execution doesn't violate browser security policies
2. **User Privacy**: Avoid logging sensitive user data in error reports
3. **Resource Management**: Prevent resource exhaustion through proper cleanup
4. **Cross-Origin Safety**: Ensure media session doesn't expose cross-origin information

## Performance Optimizations

### Android-Specific Optimizations

1. **Lazy Action Handler Registration**: Only register handlers when needed
2. **Efficient State Transitions**: Minimize unnecessary state changes
3. **Batched Metadata Updates**: Group metadata updates to reduce overhead
4. **Smart Wake Lock Management**: Use wake locks only when absolutely necessary

### Memory Management

```typescript
class MediaSessionMemoryManager {
  private cleanupTasks: (() => void)[] = []
  
  registerCleanup(task: () => void): void {
    this.cleanupTasks.push(task)
  }
  
  cleanup(): void {
    this.cleanupTasks.forEach(task => {
      try {
        task()
      } catch (error) {
        console.warn('Cleanup task failed:', error)
      }
    })
    this.cleanupTasks = []
  }
}
```

## Monitoring and Diagnostics

### Logging Strategy

```typescript
interface MediaSessionLog {
  timestamp: number
  level: 'debug' | 'info' | 'warn' | 'error'
  category: 'state' | 'transition' | 'error' | 'recovery' | 'performance'
  message: string
  context: Record<string, any>
  platform: string
  androidVersion?: number
}
```

### Metrics Collection

1. **Success Rates**: Track successful track transitions vs failures
2. **Recovery Effectiveness**: Monitor recovery success rates by error type
3. **Platform Performance**: Compare behavior across different Android versions
4. **User Impact**: Measure user-reported issues and satisfaction

### Debug Mode

```typescript
interface MediaSessionDebugInfo {
  currentState: MediaSessionState
  actionHandlersRegistered: string[]
  lastError?: MediaSessionError
  recoveryAttempts: number
  sessionAge: number
  platformInfo: MediaSessionConfiguration
}
```
## Web.d
ev Best Practices Implementation

### Official Media Session API Guidelines

Based on the Web.dev Media Session documentation and MDN specifications, the implementation will follow these critical best practices:

#### 1. Proper Initialization Sequence
```typescript
// Following Web.dev recommended initialization pattern
class MediaSessionInitializer {
  async initialize() {
    // 1. Set up metadata first
    navigator.mediaSession.metadata = new MediaMetadata({...})
    
    // 2. Register action handlers ONCE during initialization
    this.registerActionHandlers()
    
    // 3. Set initial playback state
    navigator.mediaSession.playbackState = 'paused'
    
    // 4. Set up position state when audio is ready
    this.setupPositionState()
  }
}
```

#### 2. Correct Playback State Management
```typescript
// Web.dev recommendation: Set playback state immediately
async startPlayback() {
  // Update metadata BEFORE changing state
  navigator.mediaSession.metadata = new MediaMetadata({...})
  
  // Set state to 'playing' immediately, not after audio starts
  navigator.mediaSession.playbackState = 'playing'
  
  // Then start actual audio playback
  await this.audioElement.play()
}
```

#### 3. Action Handler Best Practices
```typescript
// MDN recommendation: Set action handlers once, not repeatedly
registerActionHandlers() {
  const actionHandlers = [
    ['play', () => this.play()],
    ['pause', () => this.pause()],
    ['nexttrack', () => this.nextTrack()],
    ['previoustrack', () => this.previousTrack()],
    ['seekto', (details) => this.seekTo(details.seekTime)]
  ]
  
  // Register once during initialization
  actionHandlers.forEach(([action, handler]) => {
    navigator.mediaSession.setActionHandler(action, handler)
  })
}
```

#### 4. Position State Updates
```typescript
// Web.dev guideline: Regular but efficient position updates
updatePositionState() {
  if (this.audioElement && isFinite(this.audioElement.duration)) {
    navigator.mediaSession.setPositionState({
      duration: this.audioElement.duration,
      playbackRate: this.audioElement.playbackRate,
      position: this.audioElement.currentTime
    })
  }
}
```

### Android-Specific Adaptations

While following Web.dev best practices, we'll add Android-specific optimizations:

#### 1. Track Transition Handling
```typescript
// Proper track transition following Web.dev sequence
async transitionToNextTrack() {
  // 1. Update metadata first (Web.dev recommendation)
  navigator.mediaSession.metadata = new MediaMetadata({
    title: nextTrack.title,
    artist: nextTrack.artist,
    // ... other metadata
  })
  
  // 2. Maintain 'playing' state during transition (Android requirement)
  navigator.mediaSession.playbackState = 'playing'
  
  // 3. Load and start new audio
  await this.loadAndPlayNewTrack()
  
  // 4. Update position state when ready
  this.updatePositionState()
}
```

#### 2. Error Recovery Following Official Guidelines
```typescript
// Web.dev recommended error handling pattern
handleMediaSessionError(error) {
  console.error('Media Session error:', error)
  
  // Attempt graceful recovery
  try {
    // Re-initialize following the official sequence
    this.initialize()
  } catch (recoveryError) {
    // Fallback to basic audio controls
    this.fallbackToBasicControls()
  }
}
```

### Compliance Checklist

- ✅ Action handlers registered once during initialization (Web.dev)
- ✅ Metadata updated before playback state changes (MDN)
- ✅ Playback state set immediately when starting/pausing (Web.dev)
- ✅ Position state updated regularly but efficiently (Web.dev)
- ✅ Proper error handling and graceful degradation (Web.dev)
- ✅ Artwork provided in multiple sizes (Web.dev recommendation)
- ✅ Seek action handlers implemented correctly (MDN specification)