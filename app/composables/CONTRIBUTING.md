# Contributing to Audio Composables

This guide provides detailed information for developers working with the audio composables system.

## Directory Structure (Detailed)

```
composables/
├── audio/                          # Audio-related functionality
│   ├── core/                      # Core audio composables
│   │   ├── useAudioPlayer.ts      # Main audio player composable
│   │   ├── useAudioConfig.ts      # Audio configuration management
│   │   └── useAndroidShuffleIntegration.ts  # Android shuffle integration
│   ├── media-session/             # MediaSession API management
│   │   ├── MediaSessionManager.ts # Web.dev compliant MediaSession manager
│   │   └── ActionHandlerRegistry.ts  # Action handler management
│   ├── managers/                  # Specialized managers
│   │   ├── PlaybackStateManager.ts        # Playback state management
│   │   ├── AndroidTrackTransitionManager.ts  # Android track transitions
│   │   ├── AndroidShuffleManager.ts       # Android shuffle logic
│   │   ├── BackgroundExecutionManager.ts  # Background execution
│   │   ├── SmartWakeLockManager.ts        # Wake lock management
│   │   ├── FallbackModeManager.ts         # Fallback mode handling
│   │   └── OptimizedTrackTransitionManager.ts  # Optimized transitions
│   ├── recovery/                  # Error recovery and health monitoring
│   │   ├── SessionRecoveryService.ts      # Automatic session recovery
│   │   ├── MediaSessionHealthMonitor.ts   # Health monitoring
│   │   └── useFallbackNotifications.ts    # Fallback notifications
│   ├── debug/                     # Debug and monitoring tools
│   │   ├── MediaSessionDebugger.ts        # Debug functionality
│   │   ├── MediaSessionLogger.ts          # Logging system
│   │   ├── MediaSessionMetrics.ts         # Performance metrics
│   │   └── useMediaSessionDebug.ts        # Debug composable
│   └── utils/                     # Audio utility functions
│       ├── WebLocksManager.ts             # Web Locks API management
│       └── EfficientMediaSessionHandler.ts  # Efficient handlers
├── storage/                       # Storage related composables
│   ├── useLocalStorage.ts         # localStorage management
│   └── useCacheMonitor.ts         # Cache monitoring
├── ui/                           # UI state management
│   ├── useUIState.ts             # Global UI state
│   └── useResponsive.ts          # Responsive design utilities
├── api/                          # API related composables
│   ├── useReciters.ts            # Reciter data management
│   ├── useReciterState.ts        # Reciter state management
│   └── useSurahs.ts              # Surah data management
└── index.ts                      # Main exports file
```

## Architecture Principles

### 1. Layered Architecture

The audio system follows a strict layered architecture:

```
┌─────────────────────────────────────┐
│             Core Layer              │  ← User-facing composables
├─────────────────────────────────────┤
│         Media Session Layer         │  ← Web.dev compliant API management
├─────────────────────────────────────┤
│           Manager Layer             │  ← Specialized functionality
├─────────────────────────────────────┤
│          Recovery Layer             │  ← Error handling & health monitoring
├─────────────────────────────────────┤
│            Debug Layer              │  ← Development & monitoring tools
├─────────────────────────────────────┤
│            Utils Layer              │  ← Shared utilities & helpers
└─────────────────────────────────────┘
```

### 2. Dependency Flow

- **Core** depends on all other layers
- **Media Session** is independent (follows Web.dev standards)
- **Managers** depend on Media Session and Utils
- **Recovery** depends on Media Session and Managers
- **Debug** can depend on any layer for monitoring
- **Utils** are independent utilities

### 3. Separation of Concerns

Each directory has a specific responsibility:

- **Core**: User interface and main functionality
- **Media Session**: Standards-compliant MediaSession API management
- **Managers**: Single-responsibility specialized managers
- **Recovery**: Error handling, health monitoring, and recovery strategies
- **Debug**: Development tools, logging, and performance monitoring
- **Utils**: Reusable utilities and helper functions

## Development Guidelines

### Adding New Composables

1. **Determine the correct category**:
   - User-facing functionality → `core/`
   - MediaSession API related → `media-session/`
   - Specialized management → `managers/`
   - Error handling/recovery → `recovery/`
   - Development tools → `debug/`
   - Utilities → `utils/`

2. **Follow naming conventions**:
   - Composables: `use[Feature].ts` (e.g., `useAudioPlayer.ts`)
   - Classes: `[Feature]Manager.ts` (e.g., `PlaybackStateManager.ts`)
   - Services: `[Feature]Service.ts` (e.g., `SessionRecoveryService.ts`)
   - Utilities: `[Feature]Manager.ts` or descriptive names

3. **Update exports**:
   ```typescript
   // Add to category index.ts
   export { useNewFeature } from './useNewFeature'
   
   // Add to main index.ts if widely used
   export * from './audio'
   ```

### Code Organization Best Practices

#### 1. File Structure Template

```typescript
/**
 * [ComponentName] - Brief description
 * 
 * Key features/principles:
 * 1. Feature one
 * 2. Feature two
 * 3. Feature three
 */

// Imports (organized by source)
import { ref, computed } from 'vue'
import type { SomeType } from '~/types'
import { SomeUtility } from '../utils/SomeUtility'

// Types and interfaces
export interface ComponentConfig {
  // ...
}

// Main implementation
export class ComponentName {
  // ...
}

// Or for composables
export const useComponentName = () => {
  // ...
}
```

#### 2. Import Organization

```typescript
// 1. Vue/Nuxt imports
import { ref, computed, onMounted } from 'vue'

// 2. Type imports
import type { AudioFile, MediaSessionError } from '~/types'

// 3. Internal imports (relative paths)
import { MediaSessionManager } from '../media-session/MediaSessionManager'
import { WebLocksManager } from '../utils/WebLocksManager'

// 4. External libraries (if any)
import { Howl } from 'howler'
```

#### 3. Error Handling Standards

All audio composables should follow consistent error handling:

```typescript
try {
  // Operation
  const result = await someOperation()
  return { success: true, data: result }
} catch (error) {
  console.error('[ComponentName] Operation failed:', error)
  
  // Attempt recovery if applicable
  const recovered = await attemptRecovery()
  
  return { 
    success: false, 
    error: error instanceof Error ? error.message : 'Unknown error',
    recovered 
  }
}
```

### MediaSession API Guidelines

When working with MediaSession API, follow Web.dev best practices:

#### 1. Initialization Sequence

```typescript
// 1. Set metadata first
navigator.mediaSession.metadata = new MediaMetadata({...})

// 2. Register action handlers
navigator.mediaSession.setActionHandler('play', playHandler)

// 3. Set playback state
navigator.mediaSession.playbackState = 'playing'

// 4. Update position state
navigator.mediaSession.setPositionState({...})
```

#### 2. Platform-Specific Handling

```typescript
// Detect platform
const platform = detectPlatform() // 'android' | 'ios' | 'desktop'

// Apply platform-specific logic
if (platform === 'ios') {
  // iOS-specific handling (no seek handlers)
  setupiOSHandlers()
} else if (platform === 'android') {
  // Android-specific handling (full feature set)
  setupAndroidHandlers()
} else {
  // Desktop handling
  setupDesktopHandlers()
}
```

### Testing Guidelines

#### 1. Unit Tests

Each composable should have comprehensive unit tests:

```typescript
// tests/composables/audio/core/useAudioPlayer.test.ts
describe('useAudioPlayer', () => {
  it('should initialize with default state', () => {
    const { isPlaying, currentTime } = useAudioPlayer()
    expect(isPlaying.value).toBe(false)
    expect(currentTime.value).toBe(0)
  })
  
  it('should handle play/pause correctly', async () => {
    // Test implementation
  })
})
```

#### 2. Integration Tests

Test interactions between layers:

```typescript
// tests/integration/audio-system.test.ts
describe('Audio System Integration', () => {
  it('should handle track transitions correctly', async () => {
    // Test MediaSession + TrackTransition + Recovery
  })
})
```

### Performance Considerations

#### 1. Lazy Loading

Use dynamic imports for heavy components:

```typescript
// In managers that aren't always needed
const loadHeavyManager = async () => {
  const { HeavyManager } = await import('./HeavyManager')
  return new HeavyManager()
}
```

#### 2. Memory Management

Ensure proper cleanup:

```typescript
export const useAudioFeature = () => {
  const cleanup = () => {
    // Clean up event listeners
    // Clear intervals/timeouts
    // Release resources
  }
  
  onUnmounted(() => {
    cleanup()
  })
  
  return { cleanup }
}
```

### Debugging and Monitoring

#### 1. Consistent Logging

Use the MediaSessionLogger for consistent logging:

```typescript
import { getMediaSessionLogger } from '../debug/MediaSessionLogger'

const logger = getMediaSessionLogger()

// In your code
logger.info('[ComponentName] Operation started', { context })
logger.error('[ComponentName] Operation failed', error)
```

#### 2. Performance Metrics

Use MediaSessionMetrics for performance tracking:

```typescript
import { getMediaSessionMetrics } from '../debug/MediaSessionMetrics'

const metrics = getMediaSessionMetrics()

// Track operations
const startTime = performance.now()
await someOperation()
metrics.recordOperationTime('operation_name', performance.now() - startTime)
```

## Common Patterns

### 1. Manager Pattern

```typescript
export class FeatureManager {
  private config: FeatureConfig
  private isInitialized = false
  
  constructor(config: FeatureConfig) {
    this.config = config
  }
  
  async initialize(): Promise<void> {
    if (this.isInitialized) return
    
    // Initialization logic
    this.isInitialized = true
  }
  
  async performAction(): Promise<ActionResult> {
    if (!this.isInitialized) {
      throw new Error('Manager not initialized')
    }
    
    // Action logic
  }
  
  cleanup(): void {
    // Cleanup logic
    this.isInitialized = false
  }
}
```

### 2. Composable Pattern

```typescript
export const useFeature = () => {
  const state = ref(initialState)
  const manager = ref<FeatureManager | null>(null)
  
  const initialize = async () => {
    manager.value = new FeatureManager(config)
    await manager.value.initialize()
  }
  
  const performAction = async () => {
    if (!manager.value) return
    return await manager.value.performAction()
  }
  
  onMounted(() => {
    initialize()
  })
  
  onUnmounted(() => {
    manager.value?.cleanup()
  })
  
  return {
    state: readonly(state),
    performAction
  }
}
```

### 3. Recovery Pattern

```typescript
export const withRecovery = async <T>(
  operation: () => Promise<T>,
  recoveryService: SessionRecoveryService
): Promise<{ success: boolean; data?: T; error?: string }> => {
  try {
    const data = await operation()
    return { success: true, data }
  } catch (error) {
    // Attempt recovery
    const recovered = await recoveryService.attemptRecovery()
    
    if (recovered) {
      // Retry operation
      try {
        const data = await operation()
        return { success: true, data }
      } catch (retryError) {
        return { 
          success: false, 
          error: retryError instanceof Error ? retryError.message : 'Retry failed' 
        }
      }
    }
    
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }
  }
}
```

## Migration Guide

### From Old Structure to New Structure

1. **Update imports**:
   ```typescript
   // Old
   import { MediaSessionManager } from '~/composables/MediaSessionManager'
   
   // New
   import { MediaSessionManager } from '~/composables/audio/media-session/MediaSessionManager'
   // Or
   import { MediaSessionManager } from '~/composables/audio'
   // Or
   import { MediaSessionManager } from '~/composables'
   ```

2. **Backward compatibility**: Legacy imports still work through compatibility exports.

3. **Gradual migration**: Update imports gradually, starting with new features.

## Troubleshooting

### Common Issues

1. **Import errors**: Check if the file has been moved to the new structure
2. **Type errors**: Ensure all type imports are updated
3. **Circular dependencies**: Check import paths and dependency flow
4. **MediaSession issues**: Use the debug tools in `audio/debug/`

### Debug Tools

- `useMediaSessionDebug()`: Enable debug mode
- `MediaSessionDebugger`: Comprehensive debugging
- `MediaSessionLogger`: Consistent logging
- `MediaSessionMetrics`: Performance monitoring

## Future Considerations

### Planned Improvements

1. **Auto-imports**: Configure Nuxt auto-imports for common composables
2. **Type generation**: Automatic type generation for better DX
3. **Documentation**: Auto-generated API documentation
4. **Testing**: Automated testing for all composables
5. **Performance**: Further optimization and monitoring

### Extension Points

The architecture is designed to be extensible:

- Add new managers in `managers/`
- Extend recovery strategies in `recovery/`
- Add new debug tools in `debug/`
- Create new utilities in `utils/`

Each extension should follow the established patterns and principles outlined in this guide.