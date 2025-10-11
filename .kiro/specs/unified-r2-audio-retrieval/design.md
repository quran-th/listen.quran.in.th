# Design Document

## Overview

This design document outlines the refactoring of the audio retrieval system to use a unified Cloudflare R2 interface for both local development and production environments. The current implementation uses conditional logic to serve files from `/public/audio/` in development and from R2 in production. This design eliminates that conditional logic by leveraging Wrangler's built-in Miniflare R2 emulation for local development.

**Core Principle**: Write once, run anywhere - the same R2 API code works identically in both local development (via Miniflare) and production (via Cloudflare R2).

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Development Environment"
        DevClient[Browser Client] --> DevAPI[Audio API Endpoint]
        DevAPI --> DevR2[Miniflare R2 Emulator]
        DevR2 --> DevStorage[.wrangler/state/v3/r2/]
        SeedScript[Seed Script] --> DevR2
        SeedFiles[seed-data/audio/] --> SeedScript
    end

    subgraph "Production Environment"
        ProdClient[Browser Client] --> ProdAPI[Audio API Endpoint]
        ProdAPI --> ProdR2[Cloudflare R2]
        ProdR2 --> ProdStorage[R2 Bucket Storage]
    end

    subgraph "Unified Code"
        UnifiedAPI[server/api/audio/reciterId/id.get.ts]
        UnifiedAPI -.->|Same Code| DevAPI
        UnifiedAPI -.->|Same Code| ProdAPI
    end
```

### Component Architecture

```
Project Root
├── server/
│   └── api/
│       └── audio/
│           └── [reciterId]/
│               └── [id].get.ts          # Unified R2 implementation (no conditionals)
├── scripts/
│   └── seed-r2.ts                       # R2 seeding script using Wrangler API
├── seed-data/
│   └── audio/
│       ├── 001/                         # Reciter 1
│       │   ├── 001.ogg                  # Surah 1
│       │   └── 002.ogg                  # Surah 2
│       └── 002/                         # Reciter 2
│           ├── 001.ogg
│           └── 002.ogg
├── .wrangler/
│   └── state/
│       └── v3/
│           └── r2/
│               └── miniflare-R2BucketObject/  # Local R2 storage (auto-created)
└── wrangler.jsonc                       # R2 bucket binding configuration
```

## Components and Interfaces

### 1. Unified Audio API Endpoint

**File**: `server/api/audio/[reciterId]/[id].get.ts`

**Purpose**: Serve audio files from R2 with HTTP Range support for streaming, using identical code for both environments.

**Key Changes**:
- Remove all `useLocalAudio` conditional logic
- Remove environment detection code
- Remove redirect to `/audio/` static files
- Use R2 bucket binding directly in all environments

**Interface**:

```typescript
// Simplified interface - no environment conditionals
export default defineEventHandler(async (event) => {
  // 1. Handle CORS preflight
  if (event.node.req.method === 'OPTIONS') {
    return handleCorsPreflightResponse()
  }

  // 2. Extract and validate parameters
  const { reciterId, surahId } = extractAndValidateParams(event)

  // 3. Get R2 bucket binding (works in both dev and prod)
  const bucket = event.context.cloudflare.env.AUDIO_BUCKET

  // 4. Build R2 object key
  const objectKey = buildObjectKey(reciterId, surahId)

  // 5. Handle Range requests or full file requests
  return handleR2Request(bucket, objectKey, event)
})
```

### 2. R2 Seeding Script

**File**: `scripts/seed-r2.ts`

**Purpose**: Upload seed audio files from `seed-data/audio/` to local R2 bucket using Wrangler's R2 API.

**Interface**:

```typescript
interface SeedOptions {
  overwrite?: boolean      // Overwrite existing files
  dryRun?: boolean        // Preview without uploading
  verbose?: boolean       // Detailed logging
}

interface SeedResult {
  uploaded: number        // Files successfully uploaded
  skipped: number         // Files already exist
  failed: number          // Upload failures
  errors: string[]        // Error messages
}

async function seedR2Bucket(options: SeedOptions): Promise<SeedResult>
```

**Implementation Strategy**:
- Use Node.js `fs` to read files from `seed-data/audio/`
- Use Wrangler's R2 API client to upload to local bucket
- Maintain production-compatible object keys
- Provide progress feedback and error handling

### 3. Wrangler Configuration

**File**: `wrangler.jsonc`

**Purpose**: Configure R2 bucket binding for both local and production environments.

**Current Configuration**:
```jsonc
{
  "r2_buckets": [
    {
      "binding": "AUDIO_BUCKET",
      "bucket_name": "quran-audio-bucket",
      "experimental_remote": true  // ← Remove this
    }
  ]
}
```

**Updated Configuration**:
```jsonc
{
  "r2_buckets": [
    {
      "binding": "AUDIO_BUCKET",
      "bucket_name": "quran-audio-bucket"
      // No experimental_remote flag needed for local R2
    }
  ]
}
```

### 4. Package.json Scripts

**File**: `package.json`

**New Scripts**:
```json
{
  "scripts": {
    "dev:cf": "wrangler dev --x-remote-bindings",  // Already exists
    "seed:r2": "tsx scripts/seed-r2.ts",           // New: Seed local R2
    "seed:r2:force": "tsx scripts/seed-r2.ts --overwrite",  // New: Force overwrite
    "clean:r2": "rm -rf .wrangler/state/v3/r2"     // New: Clean local R2
  }
}
```

## Data Models

### R2 Object Structure

**Production R2 Object Keys**:
```
001/001.ogg  → Reciter 1, Surah 1
001/002.ogg  → Reciter 1, Surah 2
002/001.ogg  → Reciter 2, Surah 1
002/002.ogg  → Reciter 2, Surah 2
```

**Local Seed File Structure**:
```
seed-data/audio/
├── 001/
│   ├── 001.ogg
│   └── 002.ogg
└── 002/
    ├── 001.ogg
    └── 002.ogg
```

**Mapping**: Direct 1:1 mapping between seed files and R2 object keys.

### R2 API Methods Used

```typescript
// Get object with optional range
interface R2GetOptions {
  range?: {
    offset: number
    length?: number
  }
}

const object = await bucket.get(objectKey, options)

// Get object metadata only
const metadata = await bucket.head(objectKey)

// List objects with prefix
const objects = await bucket.list({ prefix: 'reciterId/' })
```

### HTTP Range Request Handling

```typescript
interface RangeRequest {
  start: number      // Byte offset start
  end?: number       // Byte offset end (optional)
}

// Example: Range: bytes=0-1023
// Returns: 206 Partial Content with Content-Range header
```

## Error Handling

### Error Categories

1. **Validation Errors** (400 Bad Request)
   - Missing reciterId or surahId
   - Invalid number format
   - Surah ID out of range (1-114)

2. **Not Found Errors** (404 Not Found)
   - Audio file doesn't exist in R2
   - Invalid reciter/surah combination

3. **Range Errors** (416 Range Not Satisfiable)
   - Invalid range request
   - Range exceeds file size

4. **Server Errors** (500 Internal Server Error)
   - R2 bucket binding unavailable
   - R2 API errors
   - Unexpected exceptions

### Error Response Format

```typescript
interface ErrorResponse {
  statusCode: number
  statusMessage: string
  data?: {
    message: string
    details?: any
  }
}
```

### Seeding Script Error Handling

```typescript
interface SeedError {
  file: string          // File path that failed
  objectKey: string     // R2 object key
  error: string         // Error message
  retryable: boolean    // Can retry this operation
}
```

## Testing Strategy

### Unit Testing

**Audio API Endpoint Tests**:
```typescript
describe('Audio API Endpoint', () => {
  it('should return audio file from R2', async () => {
    // Mock R2 bucket.get()
    // Assert response status and headers
  })

  it('should handle Range requests', async () => {
    // Mock R2 bucket.get() with range
    // Assert 206 Partial Content response
  })

  it('should return 404 for missing files', async () => {
    // Mock R2 bucket.get() returning null
    // Assert 404 response
  })
})
```

**Seeding Script Tests**:
```typescript
describe('R2 Seeding Script', () => {
  it('should upload files to R2', async () => {
    // Mock file system and R2 API
    // Assert correct object keys and content
  })

  it('should skip existing files', async () => {
    // Mock R2 with existing files
    // Assert files are skipped
  })
})
```

### Integration Testing

**Local Development Testing**:
1. Run `npm run seed:r2` to populate local R2
2. Run `npm run dev:cf` to start Wrangler dev server
3. Test audio playback in browser
4. Test seeking (Range requests)
5. Test error cases (invalid IDs, missing files)

**Production Testing**:
1. Deploy to Cloudflare Workers
2. Verify R2 bucket binding
3. Test audio playback from production R2
4. Monitor error rates and performance

### Manual Testing Checklist

- [ ] Audio plays correctly in development
- [ ] Audio plays correctly in production
- [ ] Seeking works (Range requests)
- [ ] Multiple concurrent requests work
- [ ] Error messages are clear
- [ ] Seed script uploads files correctly
- [ ] Seed script handles existing files
- [ ] Clean R2 script removes local data

## Performance Considerations

### Local Development Performance

**Miniflare R2 Performance**:
- File access from `.wrangler/state/v3/r2/` directory
- Expected latency: < 10ms for local file system
- No network overhead
- Full Range request support

**Optimization Strategies**:
- Keep seed data minimal (2-3 surahs per reciter)
- Use compressed OGG format
- Leverage browser caching

### Production Performance

**Cloudflare R2 Performance**:
- Global edge network
- Expected latency: 50-200ms depending on region
- Automatic CDN caching
- HTTP/2 and HTTP/3 support

**Optimization Strategies**:
- Set long cache headers (1 year for immutable content)
- Use Cloudflare's CDN-Cache-Control header
- Enable Brotli compression
- Implement proper ETag handling

### Comparison

| Metric | Current (Conditional) | New (Unified R2) |
|--------|----------------------|------------------|
| Code Complexity | High (2 code paths) | Low (1 code path) |
| Dev Performance | Fast (direct files) | Fast (Miniflare) |
| Prod Performance | Fast (R2) | Fast (R2) |
| Maintenance | Difficult | Easy |
| Testing | Complex | Simple |

## Security Considerations

### CORS Configuration

```typescript
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, If-None-Match, If-Match',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  'Access-Control-Max-Age': '86400'
}
```

### Input Validation

```typescript
function validateParams(reciterId: string, surahId: string): void {
  // Validate numeric format
  if (!/^\d+$/.test(reciterId) || !/^\d+$/.test(surahId)) {
    throw createError({ statusCode: 400, message: 'Invalid ID format' })
  }

  // Validate surah range
  const surahNum = parseInt(surahId)
  if (surahNum < 1 || surahNum > 114) {
    throw createError({ statusCode: 400, message: 'Invalid surah ID' })
  }
}
```

### R2 Bucket Access

- **Development**: Local R2 bucket (no authentication needed)
- **Production**: R2 bucket bound to Worker (automatic authentication)
- **Public Access**: Disabled (all access through Worker API)

## Migration Strategy

### Phase 1: Preparation (No Breaking Changes)

1. **Add Seed Data Directory**
   - Create `seed-data/audio/` directory
   - Copy files from `/public/audio/` to `seed-data/audio/`
   - Organize files to match production structure

2. **Create Seeding Script**
   - Implement `scripts/seed-r2.ts`
   - Add npm scripts for seeding
   - Test seeding to local R2

3. **Update Documentation**
   - Document new development workflow
   - Add troubleshooting guide
   - Update CONTRIBUTING.md

### Phase 2: Implementation (Parallel Systems)

1. **Create New API Endpoint**
   - Create `server/api/audio-v2/[reciterId]/[id].get.ts`
   - Implement unified R2 logic
   - Test with local R2

2. **Add Feature Flag**
   - Add `USE_UNIFIED_R2` environment variable
   - Allow switching between old and new implementations
   - Test both implementations

3. **Testing**
   - Test new endpoint in development
   - Test new endpoint in staging
   - Compare performance and behavior

### Phase 3: Migration (Breaking Changes)

1. **Replace Old Endpoint**
   - Replace `server/api/audio/[reciterId]/[id].get.ts` with new implementation
   - Remove all conditional logic
   - Remove `useLocalAudio` configuration

2. **Clean Up**
   - Remove `/public/audio/` directory
   - Remove old environment variables
   - Update all documentation

3. **Verification**
   - Test all audio playback features
   - Monitor error rates
   - Verify performance metrics

### Rollback Plan

If issues arise during migration:

1. **Immediate Rollback**
   - Revert to previous git commit
   - Redeploy previous version
   - Investigate issues

2. **Partial Rollback**
   - Re-enable feature flag
   - Switch back to old implementation
   - Fix issues in new implementation

3. **Data Rollback**
   - Restore `/public/audio/` directory from git history
   - Re-enable conditional logic
   - Continue using old system

## Development Workflow

### Initial Setup (One-Time)

```bash
# 1. Install dependencies (Wrangler already included)
npm install

# 2. Seed local R2 bucket
npm run seed:r2

# 3. Start development server with Wrangler
npm run dev:cf
```

### Daily Development

```bash
# Start development server
npm run dev:cf

# If you add new seed files
npm run seed:r2

# If you need to reset local R2
npm run clean:r2
npm run seed:r2
```

### Testing Changes

```bash
# Test locally
npm run dev:cf
# Open http://localhost:8787

# Test production build locally
npm run build
npm run preview

# Deploy to production
npm run deploy
```

## Monitoring and Observability

### Development Monitoring

```typescript
// Add logging to track R2 operations
console.log('[R2] Fetching object:', objectKey)
console.log('[R2] Range request:', rangeHeader)
console.log('[R2] Response status:', response.status)
```

### Production Monitoring

**Cloudflare Workers Analytics**:
- Request count
- Error rate
- Response time (p50, p95, p99)
- Bandwidth usage

**Custom Metrics**:
```typescript
// Track R2 operations
event.context.cloudflare.ctx.waitUntil(
  logMetric('r2.get', { objectKey, duration, status })
)
```

### Alerts

- **High Error Rate**: > 5% 404 errors
- **Slow Response**: p95 > 500ms
- **R2 Unavailable**: Bucket binding errors

## Documentation Updates

### Files to Update

1. **CONTRIBUTING.md**
   - Add section on local R2 development
   - Document seeding workflow
   - Add troubleshooting guide

2. **README.md**
   - Update development setup instructions
   - Mention Wrangler requirement
   - Link to detailed documentation

3. **docs/knowledge-base/audio-system.md**
   - Update architecture diagrams
   - Remove conditional logic documentation
   - Add R2 seeding documentation

4. **docs/knowledge-base/development.md** (new file)
   - Detailed local R2 setup guide
   - Wrangler configuration explanation
   - Common issues and solutions

### Documentation Structure

```markdown
## Local Development with R2

### Overview
This project uses Cloudflare R2 for audio storage in both development and production...

### Setup
1. Install dependencies: `npm install`
2. Seed local R2: `npm run seed:r2`
3. Start dev server: `npm run dev:cf`

### How It Works
- Wrangler includes Miniflare for local R2 emulation
- Local R2 data stored in `.wrangler/state/v3/r2/`
- Same API code works in both environments

### Troubleshooting
**Problem**: R2 bucket binding not found
**Solution**: Ensure wrangler.jsonc has r2_buckets configured...
```

## Future Enhancements

### Potential Improvements

1. **Automatic Seeding**
   - Detect empty R2 bucket on first run
   - Automatically seed from `seed-data/audio/`
   - Show progress in terminal

2. **Seed Data Management**
   - Download production R2 files for local testing
   - Sync specific reciters or surahs
   - Compress seed data for repository size

3. **Performance Optimization**
   - Implement ETag caching
   - Add Cloudflare Cache API integration
   - Optimize Range request handling

4. **Developer Experience**
   - Add R2 browser UI for local development
   - Implement hot-reload for seed data changes
   - Add R2 health check endpoint

5. **Testing Infrastructure**
   - Add automated E2E tests
   - Implement R2 mock for unit tests
   - Add performance benchmarks

## Conclusion

This design provides a unified, maintainable approach to audio retrieval that:
- Eliminates environment-specific conditional logic
- Uses official Cloudflare tools (Wrangler + Miniflare)
- Provides identical development and production experiences
- Simplifies onboarding for open-source contributors
- Maintains high performance in both environments

The migration can be done incrementally with minimal risk, and the final implementation will be significantly simpler and more maintainable than the current conditional approach.
