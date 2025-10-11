# Implementation Plan

- [x] 1. Prepare seed data directory structure
  - Create `seed-data/audio/` directory with proper structure matching production R2 naming
  - Move existing audio files from `/public/audio/` to `seed-data/audio/` maintaining `{reciterId}/{surahId}.ogg` format
  - Verify seed files are organized correctly (001/001.ogg, 001/002.ogg, 002/001.ogg, etc.)
  - _Requirements: 3.1, 3.2, 3.3, 3.9_

- [x] 2. Create R2 seeding script
  - [x] 2.1 Implement core seeding script with Wrangler R2 API
    - Create `scripts/seed-r2.ts` that reads files from `seed-data/audio/`
    - Use Wrangler's R2 API client to upload files to local R2 bucket
    - Implement file reading with Node.js `fs` module
    - Build R2 object keys matching production format (`{reciterId}/{surahId}.ogg`)
    - Add progress logging for each file upload
    - _Requirements: 3.4, 3.6, 3.8_
  
  - [x] 2.2 Add seeding options and error handling
    - Implement `--overwrite` flag to force overwrite existing files
    - Implement `--dry-run` flag to preview without uploading
    - Implement `--verbose` flag for detailed logging
    - Add error handling for file read failures
    - Add error handling for R2 upload failures
    - Track and report upload statistics (uploaded, skipped, failed)
    - _Requirements: 3.5, 3.7_
  
  - [x] 2.3 Add package.json scripts for seeding
    - Add `"seed:r2": "tsx scripts/seed-r2.ts"` to package.json
    - Add `"seed:r2:force": "tsx scripts/seed-r2.ts --overwrite"` to package.json
    - Add `"clean:r2": "rm -rf .wrangler/state/v3/r2"` to package.json
    - Install `tsx` as dev dependency if not already present
    - Test scripts work correctly
    - _Requirements: 3.7_

- [x] 3. Update Wrangler configuration
  - Remove `experimental_remote: true` flag from `wrangler.jsonc` r2_buckets configuration
  - Verify R2 bucket binding name is `AUDIO_BUCKET`
  - Verify bucket_name is `quran-audio-bucket`
  - Test that `npm run dev:cf` starts successfully with R2 binding
  - Confirm Miniflare creates `.wrangler/state/v3/r2/` directory automatically
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 4. Refactor audio API endpoint to use unified R2
  - [x] 4.1 Remove conditional logic from audio endpoint
    - Remove all `useLocalAudio` checks from `server/api/audio/[reciterId]/[id].get.ts`
    - Remove `useRuntimeConfig()` call for `useLocalAudio`
    - Remove development mode redirect to `/audio/` static files
    - Remove environment detection code
    - _Requirements: 1.3, 1.5, 8.2_
  
  - [x] 4.2 Implement unified R2 access
    - Access R2 bucket directly via `event.context.cloudflare.env.AUDIO_BUCKET`
    - Add null check for bucket binding with clear error message
    - Build object key using same format: `${paddedReciterId}/${paddedSurahId}.ogg`
    - Ensure code works identically in both development and production
    - _Requirements: 1.1, 1.2, 1.4, 5.3_
  
  - [x] 4.3 Maintain existing Range request handling
    - Keep existing Range header parsing logic
    - Keep existing R2 get() with range options
    - Keep existing R2 head() for file size
    - Keep existing 206 Partial Content response
    - Keep existing 416 Range Not Satisfiable error handling
    - _Requirements: 6.1, 6.5, 7.1_
  
  - [x] 4.4 Maintain existing response headers
    - Keep all CORS headers
    - Keep Cache-Control headers
    - Keep Content-Type, Accept-Ranges headers
    - Keep Cloudflare-specific headers (CF-Cache-Tag, CDN-Cache-Control)
    - Ensure headers are identical to current production implementation
    - _Requirements: 6.6, 7.4_

- [x] 5. Remove old environment configuration
  - Remove `useLocalAudio` from `nuxt.config.ts` runtimeConfig
  - Remove `useLocalAudio` from `nuxt.config.ts` public config
  - Remove `USE_LOCAL_AUDIO` from `wrangler.jsonc` vars
  - Remove `USE_LOCAL_AUDIO` from `.dev.vars` if present
  - Update `worker-configuration.d.ts` if it references USE_LOCAL_AUDIO
  - _Requirements: 5.5, 8.2, 8.5_

- [x] 6. Clean up old audio serving approach
  - Remove `/public/audio/` directory and all audio files
  - Update `.gitignore` to exclude `.wrangler/state/` if not already present
  - Add `seed-data/audio/` to git with sample files
  - Verify no other code references `/public/audio/` path
  - _Requirements: 3.9, 8.5_

- [x] 7. Update development documentation
  - [x] 7.1 Update CONTRIBUTING.md with R2 setup section
    - Add "Local R2 Development" section explaining Wrangler + Miniflare
    - Document the seeding workflow: `npm run seed:r2` then `npm run dev:cf`
    - Explain that Miniflare provides automatic R2 emulation
    - Add troubleshooting section for common R2 issues
    - Document how to clean and re-seed local R2
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6_
  
  - [x] 7.2 Update README.md quick start
    - Update quick start to include `npm run seed:r2` step
    - Change development command from `npm run dev` to `npm run dev:cf`
    - Add note about Wrangler being included in dependencies
    - Update development commands section
    - _Requirements: 4.3_
  
  - [x] 7.3 Update knowledge base documentation
    - Update `docs/knowledge-base/audio-system.md` to remove conditional logic references
    - Update architecture diagrams to show unified R2 approach
    - Add section on local R2 seeding
    - Update environment-aware audio sources section
    - Remove references to `/public/audio/` serving
    - _Requirements: 4.6_

- [ ] 8. Test unified R2 implementation in development
  - Run `npm run seed:r2` to populate local R2 bucket
  - Verify files are uploaded to `.wrangler/state/v3/r2/`
  - Start development server with `npm run dev:cf`
  - Test audio playback for multiple surahs and reciters
  - Test seeking functionality (Range requests)
  - Test error cases (invalid IDs, missing files)
  - Verify console logs show R2 operations
  - _Requirements: 2.5, 6.1, 6.2, 7.1, 7.2, 7.3, 8.4_

- [ ] 9. Test unified R2 implementation in production
  - Build production bundle with `npm run build`
  - Deploy to Cloudflare Workers with `npm run deploy`
  - Verify R2 bucket binding is available in production
  - Test audio playback from production R2
  - Test seeking functionality in production
  - Monitor error rates and response times
  - Verify cache headers are working correctly
  - _Requirements: 1.2, 5.2, 6.3, 6.4, 7.4, 8.4_

- [ ] 10. Verify migration success
  - Confirm all audio playback features work identically to before
  - Verify no conditional logic remains in audio API endpoint
  - Verify codebase has fewer lines of code related to audio retrieval
  - Verify development workflow is documented and clear
  - Verify error messages are clear and helpful
  - _Requirements: 8.1, 8.2, 8.4, 8.5_
