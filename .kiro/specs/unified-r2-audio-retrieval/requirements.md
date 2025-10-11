# Requirements Document

## Introduction

This feature aims to refactor the audio retrieval system to use a unified interface for both local development and production environments. Currently, the application uses conditional logic to serve audio files from `/public/audio/` in development and from Cloudflare R2 in production. This creates inconsistency and makes it difficult for open-source contributors to develop locally with the same infrastructure as production.

The goal is to leverage Cloudflare's official local development tools (Wrangler + Miniflare) to provide a local R2 storage emulator that uses the exact same API interface as production. Wrangler automatically includes Miniflare, which provides local R2 bucket emulation with full API compatibility. Developers will use seed audio files stored locally that get served through the local R2 interface, eliminating environment-specific code paths while providing a realistic development experience.

**Key Technologies:**
- **Wrangler**: Cloudflare's official CLI tool (already installed in the project)
- **Miniflare**: Local Cloudflare Workers simulator with R2 emulation (bundled with Wrangler)
- **Local R2 Persistence**: Miniflare stores R2 data in `.wrangler/state/v3/r2/` directory
- **Development Command**: `wrangler dev` or `npm run dev:cf` for local Workers environment

## Requirements

### Requirement 1: Unified Storage Interface

**User Story:** As a developer, I want to use the same storage API interface in both development and production environments, so that I can develop and test features without environment-specific code paths.

#### Acceptance Criteria

1. WHEN the application runs in development mode THEN it SHALL use a local R2-compatible storage interface
2. WHEN the application runs in production mode THEN it SHALL use Cloudflare R2 storage
3. WHEN audio files are requested THEN the API SHALL use the same code path regardless of environment
4. IF the storage interface is called THEN it SHALL support the same methods (get, head, list) in both environments
5. WHEN switching between environments THEN no code changes SHALL be required in the audio retrieval logic

### Requirement 2: Local R2 Development Setup with Wrangler

**User Story:** As a new contributor, I want to set up a local development environment using Wrangler's built-in R2 emulation (Miniflare), so that I can develop features without needing access to production Cloudflare resources.

#### Acceptance Criteria

1. WHEN running `npm run dev:cf` (wrangler dev) THEN Miniflare SHALL automatically provide local R2 bucket emulation
2. WHEN the local R2 bucket is accessed for the first time THEN it SHALL be automatically created in `.wrangler/state/v3/r2/`
3. WHEN seed audio files exist in `/public/audio/` THEN a seeding script SHALL upload them to the local R2 bucket
4. IF the local R2 bucket is empty THEN the system SHALL provide clear instructions for running the seed command
5. WHEN using `wrangler dev` THEN the AUDIO_BUCKET binding SHALL be available without additional configuration
6. WHEN the `.wrangler/state/` directory exists THEN local R2 data SHALL persist between development sessions

### Requirement 3: Seed Data Management with Wrangler R2 CLI

**User Story:** As a developer, I want to easily manage seed audio files for local development using Wrangler's R2 commands, so that I can test the application with realistic data without downloading the entire production dataset.

#### Acceptance Criteria

1. WHEN the repository is cloned THEN it SHALL include sample audio files organized to match production R2 structure
2. WHEN seed files are stored THEN they SHALL be located outside `/public/` directory (e.g., `seed-data/audio/`)
3. WHEN seed files are organized THEN they SHALL follow the production naming convention: `{reciterId}/{surahId}.ogg` (e.g., `001/001.ogg`, `002/001.ogg`)
4. WHEN running `npm run seed:r2` THEN it SHALL upload files from the seed directory to the local R2 bucket using Wrangler R2 API
5. IF the local R2 bucket already has files THEN the seed command SHALL provide an option to overwrite or skip existing files
6. WHEN seed data is uploaded THEN the R2 object keys SHALL match production exactly (e.g., `001/001.ogg`)
7. WHEN developers add new seed files THEN they SHALL run `npm run seed:r2` to update the local R2 bucket
8. WHEN the seed script runs THEN it SHALL use the Wrangler R2 API (not direct file system access) to ensure compatibility
9. WHEN seed files are moved from `/public/audio/` THEN the old directory SHALL be removed to avoid confusion

### Requirement 4: Development Documentation

**User Story:** As a new contributor, I want clear documentation on setting up the local R2 development environment with Wrangler, so that I can start contributing without confusion about the audio storage setup.

#### Acceptance Criteria

1. WHEN reading the CONTRIBUTING.md file THEN it SHALL include a section explaining Wrangler's local R2 emulation
2. WHEN following the setup instructions THEN developers SHALL be able to seed local R2 and start development in under 5 minutes
3. IF Wrangler is not installed THEN the documentation SHALL note that it's included in npm dependencies
4. WHEN troubleshooting storage issues THEN the documentation SHALL include common Miniflare/R2 problems and solutions
5. WHEN the local environment is properly configured THEN developers SHALL see R2 bucket binding confirmation in the Wrangler dev console
6. WHEN explaining the architecture THEN the documentation SHALL clarify that Miniflare provides R2 emulation automatically

### Requirement 5: Environment Configuration with Wrangler

**User Story:** As a developer, I want environment configuration to be simple and automatic using Wrangler's built-in environment detection, so that I don't need to manually manage different settings for development and production.

#### Acceptance Criteria

1. WHEN running `wrangler dev` THEN the system SHALL automatically use Miniflare's local R2 emulation
2. WHEN running `wrangler deploy` THEN the system SHALL automatically use production Cloudflare R2
3. WHEN accessing `env.AUDIO_BUCKET` in the code THEN it SHALL work identically in both environments
4. IF the R2 bucket binding is missing THEN Wrangler SHALL provide clear error messages
5. WHEN switching between `npm run dev:cf` and production THEN no code or configuration changes SHALL be required
6. WHEN the wrangler.jsonc is properly configured THEN the R2 bucket binding SHALL be available in both environments

### Requirement 6: API Compatibility with Miniflare R2

**User Story:** As a developer, I want Miniflare's local R2 implementation to be fully compatible with production R2 APIs, so that features developed locally work identically in production.

#### Acceptance Criteria

1. WHEN using R2 get() method with range options THEN Miniflare SHALL support HTTP Range requests identically to production
2. WHEN using R2 head() method THEN Miniflare SHALL return the same metadata structure (size, etag, httpMetadata) as production
3. WHEN using R2 list() method THEN Miniflare SHALL return objects in the same format as production R2
4. IF an R2 method is called with invalid parameters THEN Miniflare SHALL throw the same errors as production
5. WHEN streaming audio with Range headers THEN the response SHALL be identical in both environments
6. WHEN using R2 writeHttpMetadata() THEN Miniflare SHALL handle headers identically to production

### Requirement 7: Performance Parity with Miniflare

**User Story:** As a developer, I want Miniflare's local R2 performance to be similar to production, so that I can accurately test audio streaming and caching behavior.

#### Acceptance Criteria

1. WHEN streaming audio through Miniflare's R2 THEN it SHALL support HTTP Range requests for seeking
2. WHEN requesting audio metadata via R2 head() THEN the response time SHALL be under 100ms
3. IF multiple audio files are requested THEN Miniflare's R2 SHALL handle concurrent requests without blocking
4. WHEN testing caching behavior THEN the HTTP response headers SHALL be identical to production
5. WHEN measuring performance THEN Miniflare SHALL not introduce significant overhead (< 50ms) compared to production R2

### Requirement 8: Migration Path from Conditional Logic to Unified R2

**User Story:** As a maintainer, I want a clear migration path from the current conditional implementation to the unified Wrangler/R2 approach, so that we can transition without breaking existing functionality.

#### Acceptance Criteria

1. WHEN implementing the new system THEN it SHALL maintain backward compatibility with the existing `npm run dev` command
2. WHEN the migration is complete THEN all `useLocalAudio` conditional logic SHALL be removed from the codebase
3. IF issues arise during migration THEN developers SHALL be able to use the old `npm run dev` until the new system is stable
4. WHEN testing the new implementation THEN all existing audio playback features SHALL work identically
5. WHEN the migration is complete THEN the audio API endpoint SHALL have 50% fewer lines of code
6. WHEN both systems are running THEN the new `npm run dev:cf` command SHALL be documented as the preferred development method

### Requirement 9: Wrangler Configuration

**User Story:** As a developer, I want the wrangler.jsonc configuration to properly support local R2 development, so that the R2 bucket binding works automatically in local development.

#### Acceptance Criteria

1. WHEN wrangler.jsonc defines r2_buckets THEN the binding SHALL be available in both local and production environments
2. WHEN using local development THEN the `experimental_remote: true` flag SHALL be removed (not needed for local R2)
3. IF the R2 bucket doesn't exist locally THEN Miniflare SHALL create it automatically in `.wrangler/state/v3/r2/`
4. WHEN the bucket_name is specified THEN it SHALL be used for both local and production environments
5. WHEN running `wrangler dev` THEN the console SHALL confirm the R2 bucket binding is available
