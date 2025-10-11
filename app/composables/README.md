# Composables Organization

Vue composables organized by functionality for better maintainability and developer experience.

## Structure

```
composables/
├── audio/          # 🎵 Audio functionality (MediaSession, playback, recovery)
├── storage/        # 💾 Storage (localStorage, cache)
├── ui/             # 🎨 UI state management
├── api/            # 🌐 API related composables
└── index.ts        # Main exports
```

## Usage

```typescript
// Recommended: Import from main index
import { useAudioPlayer, useLocalStorage } from '~/composables'

// Category-specific imports
import { useAudioPlayer } from '~/composables/audio'

// Legacy imports still work
import { useAudioPlayer } from '~/composables/useAudioPlayer'
```

## Audio Architecture

- **Core**: Main composables (`useAudioPlayer`)
- **Media Session**: Web.dev compliant MediaSession API
- **Managers**: Specialized functionality (transitions, shuffle, etc.)
- **Recovery**: Error handling and session recovery
- **Debug**: Development tools and monitoring
- **Utils**: Shared utilities

See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed development guidelines.