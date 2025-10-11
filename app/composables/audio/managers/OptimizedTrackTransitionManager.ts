/**
 * OptimizedTrackTransitionManager - Performance-optimized track transitions
 * 
 * Key optimizations:
 * 1. Minimize time between tracks to reduce wake lock usage
 * 2. Implement preloading strategies for next track
 * 3. Add memory management to prevent leaks during long sessions
 * 4. Optimize transition timing and resource usage
 */

import type { TrackTransitionContext, TrackInfo, AndroidConfiguration } from './AndroidTrackTransitionManager'
import type { MediaSessionManager } from '../media-session/MediaSessionManager'

export interface PreloadConfig {
  enabled: boolean
  preloadDistance: number // How many tracks ahead to preload
  maxPreloadSize: number // Maximum number of preloaded tracks
  preloadThreshold: number // When to start preloading (percentage of current track)
}

export interface TransitionOptimization {
  minimizeGaps: boolean
  batchUpdates: boolean
  deferNonCritical: boolean
  useRequestIdleCallback: boolean
}

export interface MemoryManagement {
  maxCacheSize: number // Maximum cached audio elements
  cleanupInterval: number // Cleanup interval in ms
  memoryThreshold: number // Memory usage threshold for cleanup
}

export interface OptimizedTransitionResult {
  success: boolean
  transitionTime: number
  preloadUsed: boolean
  memoryOptimized: boolean
  gapDuration: number
  error?: string
}

export interface AudioPreloadEntry {
  surahId: number
  reciterId: number
  audioElement: HTMLAudioElement
  loadPromise: Promise<void>
  lastAccessed: number
  size: number
}

export class OptimizedTrackTransitionManager {
  private mediaSessionManager: MediaSessionManager
  private androidConfig: AndroidConfiguration
  private preloadConfig: PreloadConfig
  private optimizationConfig: TransitionOptimization
  private memoryConfig: MemoryManagement
  
  // Preloading and caching
  private preloadCache = new Map<string, AudioPreloadEntry>()
  private currentPreloadPromises = new Map<string, Promise<void>>()
  private memoryCleanupTimer: number | null = null
  
  // Performance tracking
  private transitionMetrics = {
    totalTransitions: 0,
    averageTransitionTime: 0,
    averageGapDuration: 0,
    preloadHitRate: 0,
    memoryOptimizations: 0
  }

  constructor(
    mediaSessionManager: MediaSessionManager,
    androidConfig: AndroidConfiguration,
    options: {
      preloadConfig?: Partial<PreloadConfig>
      optimizationConfig?: Partial<TransitionOptimization>
      memoryConfig?: Partial<MemoryManagement>
    } = {}
  ) {
    this.mediaSessionManager = mediaSessionManager
    this.androidConfig = androidConfig
    
    this.preloadConfig = {
      enabled: true,
      preloadDistance: 2,
      maxPreloadSize: 3,
      preloadThreshold: 0.8, // Start preloading at 80% of current track
      ...options.preloadConfig
    }
    
    this.optimizationConfig = {
      minimizeGaps: true,
      batchUpdates: true,
      deferNonCritical: true,
      useRequestIdleCallback: typeof requestIdleCallback !== 'undefined',
      ...options.optimizationConfig
    }
    
    this.memoryConfig = {
      maxCacheSize: 50 * 1024 * 1024, // 50MB
      cleanupInterval: 30000, // 30 seconds
      memoryThreshold: 0.8, // 80% of max cache size
      ...options.memoryConfig
    }

    this.setupMemoryManagement()
  }

  /**
   * Setup automatic memory management
   */
  private setupMemoryManagement(): void {
    // Periodic cleanup
    this.memoryCleanupTimer = window.setInterval(() => {
      this.performMemoryCleanup()
    }, this.memoryConfig.cleanupInterval)

    // Cleanup on memory pressure
    if (typeof window !== 'undefined' && 'memory' in performance) {
      // @ts-ignore - Performance memory API is experimental
      const checkMemoryPressure = () => {
        const memInfo = (performance as any).memory
        if (memInfo && memInfo.usedJSHeapSize > memInfo.jsHeapSizeLimit * 0.9) {
          console.log('[OptimizedTransition] Memory pressure detected, performing cleanup')
          this.performMemoryCleanup(true) // Aggressive cleanup
        }
      }

      // Check memory every 10 seconds
      setInterval(checkMemoryPressure, 10000)
    }
  }

  /**
   * Execute optimized track transition with preloading and performance optimizations
   */
  async executeOptimizedTransition(
    context: TrackTransitionContext,
    audioElement: HTMLAudioElement,
    loadAudioFunction: (surahId: number, reciterId: number) => Promise<string>
  ): Promise<OptimizedTransitionResult> {
    const startTime = performance.now()
    let gapStartTime = 0
    let preloadUsed = false
    let memoryOptimized = false

    try {
      console.log('[OptimizedTransition] Starting optimized transition:', context.nextTrack)

      // Step 1: Check for preloaded audio
      const preloadKey = this.getPreloadKey(context.nextTrack.surahId, context.nextTrack.reciterId)
      const preloadedEntry = this.preloadCache.get(preloadKey)

      if (preloadedEntry && preloadedEntry.audioElement.readyState >= 2) {
        console.log('[OptimizedTransition] Using preloaded audio')
        preloadUsed = true
        
        // Use preloaded audio element
        await this.switchToPreloadedAudio(audioElement, preloadedEntry.audioElement)
        
        // Update last accessed time
        preloadedEntry.lastAccessed = Date.now()
      } else {
        // Load audio normally but with optimizations
        gapStartTime = performance.now()
        await this.loadAudioWithOptimizations(audioElement, context.nextTrack, loadAudioFunction)
      }

      // Step 2: Batch media session updates for performance
      if (this.optimizationConfig.batchUpdates) {
        await this.batchMediaSessionUpdates(context)
      } else {
        await this.updateMediaSessionSequentially(context)
      }

      // Step 3: Start preloading next tracks (non-blocking)
      if (this.preloadConfig.enabled) {
        this.schedulePreloading(context, loadAudioFunction)
      }

      // Step 4: Perform memory optimization if needed
      const currentCacheSize = this.getCurrentCacheSize()
      if (currentCacheSize > this.memoryConfig.maxCacheSize * this.memoryConfig.memoryThreshold) {
        memoryOptimized = true
        this.performMemoryCleanup()
      }

      const transitionTime = performance.now() - startTime
      const gapDuration = gapStartTime > 0 ? performance.now() - gapStartTime : 0

      // Update metrics
      this.updateTransitionMetrics(transitionTime, gapDuration, preloadUsed)

      console.log(`[OptimizedTransition] Transition completed in ${transitionTime.toFixed(2)}ms (gap: ${gapDuration.toFixed(2)}ms)`)

      return {
        success: true,
        transitionTime,
        preloadUsed,
        memoryOptimized,
        gapDuration
      }

    } catch (error) {
      console.error('[OptimizedTransition] Transition failed:', error)
      
      return {
        success: false,
        transitionTime: performance.now() - startTime,
        preloadUsed,
        memoryOptimized,
        gapDuration: gapStartTime > 0 ? performance.now() - gapStartTime : 0,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  /**
   * Switch to preloaded audio element with minimal gap
   */
  private async switchToPreloadedAudio(
    currentAudio: HTMLAudioElement,
    preloadedAudio: HTMLAudioElement
  ): Promise<void> {
    // Pause current audio
    currentAudio.pause()

    // Copy relevant properties
    preloadedAudio.currentTime = 0
    preloadedAudio.volume = currentAudio.volume
    preloadedAudio.muted = currentAudio.muted
    preloadedAudio.playbackRate = currentAudio.playbackRate

    // Replace src and start playing immediately
    currentAudio.src = preloadedAudio.src
    currentAudio.load()

    // Wait for ready state
    if (currentAudio.readyState < 2) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Preloaded audio switch timeout'))
        }, 2000)

        const onCanPlay = () => {
          clearTimeout(timeout)
          currentAudio.removeEventListener('canplay', onCanPlay)
          currentAudio.removeEventListener('error', onError)
          resolve()
        }

        const onError = () => {
          clearTimeout(timeout)
          currentAudio.removeEventListener('canplay', onCanPlay)
          currentAudio.removeEventListener('error', onError)
          reject(new Error('Preloaded audio switch failed'))
        }

        currentAudio.addEventListener('canplay', onCanPlay)
        currentAudio.addEventListener('error', onError)
      })
    }

    // Start playing
    await currentAudio.play()
  }

  /**
   * Load audio with performance optimizations
   */
  private async loadAudioWithOptimizations(
    audioElement: HTMLAudioElement,
    track: TrackInfo,
    loadAudioFunction: (surahId: number, reciterId: number) => Promise<string>
  ): Promise<void> {
    // Optimize loading based on Android configuration
    if (this.androidConfig.hasStrictBackgroundLimits) {
      // Use smaller buffer for Android 12+
      audioElement.preload = 'metadata'
    } else {
      audioElement.preload = 'auto'
    }

    // Load audio URL
    const audioUrl = await loadAudioFunction(track.surahId, track.reciterId)
    
    // Set source and load
    audioElement.src = audioUrl
    audioElement.load()

    // Wait for sufficient buffering
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Audio loading timeout'))
      }, 5000)

      const onCanPlay = () => {
        clearTimeout(timeout)
        audioElement.removeEventListener('canplay', onCanPlay)
        audioElement.removeEventListener('error', onError)
        resolve()
      }

      const onError = () => {
        clearTimeout(timeout)
        audioElement.removeEventListener('canplay', onCanPlay)
        audioElement.removeEventListener('error', onError)
        reject(new Error('Audio loading failed'))
      }

      if (audioElement.readyState >= 2) {
        clearTimeout(timeout)
        resolve()
      } else {
        audioElement.addEventListener('canplay', onCanPlay)
        audioElement.addEventListener('error', onError)
      }
    })
  }

  /**
   * Batch media session updates for better performance
   */
  private async batchMediaSessionUpdates(context: TrackTransitionContext): Promise<void> {
    // Use requestAnimationFrame for smooth updates
    await new Promise<void>(resolve => {
      requestAnimationFrame(() => {
        // Update metadata first (Web.dev best practice)
        this.mediaSessionManager.updateMetadata({
          title: context.nextTrack.title,
          artist: context.nextTrack.artist,
          album: context.nextTrack.album || 'อัลกุรอาน - Al-Quran',
          artwork: context.nextTrack.artwork
        })

        // Update playback state
        this.mediaSessionManager.updatePlaybackState('playing')

        resolve()
      })
    })

    // Small delay for Android compatibility
    if (this.androidConfig.metadataUpdateDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, this.androidConfig.metadataUpdateDelay))
    }
  }

  /**
   * Update media session sequentially (fallback)
   */
  private async updateMediaSessionSequentially(context: TrackTransitionContext): Promise<void> {
    // Update metadata
    this.mediaSessionManager.updateMetadata({
      title: context.nextTrack.title,
      artist: context.nextTrack.artist,
      album: context.nextTrack.album || 'อัลกุรอาน - Al-Quran',
      artwork: context.nextTrack.artwork
    })

    // Delay if needed
    if (this.androidConfig.metadataUpdateDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, this.androidConfig.metadataUpdateDelay))
    }

    // Update playback state
    this.mediaSessionManager.updatePlaybackState('playing')
  }

  /**
   * Schedule preloading of next tracks
   */
  private schedulePreloading(
    context: TrackTransitionContext,
    loadAudioFunction: (surahId: number, reciterId: number) => Promise<string>
  ): void {
    if (this.optimizationConfig.useRequestIdleCallback && typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(() => {
        this.preloadNextTracks(context, loadAudioFunction)
      })
    } else {
      // Fallback to setTimeout with low priority
      setTimeout(() => {
        this.preloadNextTracks(context, loadAudioFunction)
      }, 100)
    }
  }

  /**
   * Preload next tracks based on playback mode
   */
  private async preloadNextTracks(
    context: TrackTransitionContext,
    loadAudioFunction: (surahId: number, reciterId: number) => Promise<string>
  ): Promise<void> {
    try {
      const tracksToPreload = this.getTracksToPreload(context)
      
      for (const track of tracksToPreload) {
        const preloadKey = this.getPreloadKey(track.surahId, track.reciterId)
        
        // Skip if already preloading or cached
        if (this.currentPreloadPromises.has(preloadKey) || this.preloadCache.has(preloadKey)) {
          continue
        }

        // Check cache size limit
        if (this.preloadCache.size >= this.preloadConfig.maxPreloadSize) {
          break
        }

        // Start preloading
        const preloadPromise = this.preloadTrack(track, loadAudioFunction)
        this.currentPreloadPromises.set(preloadKey, preloadPromise)
        
        // Clean up promise when done
        preloadPromise.finally(() => {
          this.currentPreloadPromises.delete(preloadKey)
        })
      }
    } catch (error) {
      console.warn('[OptimizedTransition] Preloading failed:', error)
    }
  }

  /**
   * Get tracks to preload based on current context
   */
  private getTracksToPreload(context: TrackTransitionContext): TrackInfo[] {
    const tracks: TrackInfo[] = []
    const currentSurahId = context.nextTrack.surahId
    const reciterId = context.nextTrack.reciterId

    if (context.playbackMode === 'shuffle') {
      // For shuffle, preload random tracks
      const randomSurahs = this.getRandomSurahs(currentSurahId, this.preloadConfig.preloadDistance)
      tracks.push(...randomSurahs.map(surahId => ({
        surahId,
        reciterId,
        title: `ซูเราะฮ์ ${surahId}`,
        artist: `นักอ่าน ${reciterId}`
      })))
    } else {
      // For sequential, preload next tracks
      for (let i = 1; i <= this.preloadConfig.preloadDistance; i++) {
        const nextSurahId = currentSurahId + i > 114 ? (currentSurahId + i) - 114 : currentSurahId + i
        tracks.push({
          surahId: nextSurahId,
          reciterId,
          title: `ซูเราะฮ์ ${nextSurahId}`,
          artist: `นักอ่าน ${reciterId}`
        })
      }
    }

    return tracks
  }

  /**
   * Preload a single track
   */
  private async preloadTrack(
    track: TrackInfo,
    loadAudioFunction: (surahId: number, reciterId: number) => Promise<string>
  ): Promise<void> {
    const preloadKey = this.getPreloadKey(track.surahId, track.reciterId)
    
    try {
      console.log(`[OptimizedTransition] Preloading track: ${track.title}`)
      
      // Create audio element for preloading
      const audioElement = new Audio()
      audioElement.preload = 'auto'
      
      // Load audio URL
      const audioUrl = await loadAudioFunction(track.surahId, track.reciterId)
      audioElement.src = audioUrl
      
      // Wait for loading
      const loadPromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Preload timeout'))
        }, 10000) // 10 second timeout for preloading

        const onCanPlay = () => {
          clearTimeout(timeout)
          audioElement.removeEventListener('canplay', onCanPlay)
          audioElement.removeEventListener('error', onError)
          resolve()
        }

        const onError = () => {
          clearTimeout(timeout)
          audioElement.removeEventListener('canplay', onCanPlay)
          audioElement.removeEventListener('error', onError)
          reject(new Error('Preload failed'))
        }

        audioElement.addEventListener('canplay', onCanPlay)
        audioElement.addEventListener('error', onError)
        audioElement.load()
      })

      await loadPromise

      // Estimate size (rough approximation)
      const estimatedSize = audioElement.duration ? audioElement.duration * 128 * 1024 / 8 : 5 * 1024 * 1024 // 5MB default

      // Cache the preloaded audio
      this.preloadCache.set(preloadKey, {
        surahId: track.surahId,
        reciterId: track.reciterId,
        audioElement,
        loadPromise,
        lastAccessed: Date.now(),
        size: estimatedSize
      })

      console.log(`[OptimizedTransition] Successfully preloaded: ${track.title}`)
      
    } catch (error) {
      console.warn(`[OptimizedTransition] Failed to preload ${track.title}:`, error)
    }
  }

  /**
   * Get random surahs for shuffle preloading
   */
  private getRandomSurahs(excludeSurahId: number, count: number): number[] {
    const availableSurahs = Array.from({ length: 114 }, (_, i) => i + 1)
      .filter(id => id !== excludeSurahId)
    
    const randomSurahs: number[] = []
    for (let i = 0; i < count && availableSurahs.length > 0; i++) {
      const randomIndex = Math.floor(Math.random() * availableSurahs.length)
      const selectedSurah = availableSurahs.splice(randomIndex, 1)[0]
      if (selectedSurah !== undefined) {
        randomSurahs.push(selectedSurah)
      }
    }
    
    return randomSurahs
  }

  /**
   * Generate preload cache key
   */
  private getPreloadKey(surahId: number, reciterId: number): string {
    return `${reciterId}-${surahId}`
  }

  /**
   * Get current cache size
   */
  private getCurrentCacheSize(): number {
    let totalSize = 0
    for (const entry of this.preloadCache.values()) {
      totalSize += entry.size
    }
    return totalSize
  }

  /**
   * Perform memory cleanup
   */
  private performMemoryCleanup(aggressive = false): void {
    const now = Date.now()
    const maxAge = aggressive ? 60000 : 300000 // 1 minute aggressive, 5 minutes normal
    let cleanedCount = 0
    let freedSize = 0

    // Sort entries by last accessed time (oldest first)
    const entries = Array.from(this.preloadCache.entries())
      .sort(([, a], [, b]) => a.lastAccessed - b.lastAccessed)

    for (const [key, entry] of entries) {
      const age = now - entry.lastAccessed
      const shouldClean = aggressive || age > maxAge || this.getCurrentCacheSize() > this.memoryConfig.maxCacheSize

      if (shouldClean) {
        // Clean up audio element
        entry.audioElement.src = ''
        entry.audioElement.load()
        
        // Remove from cache
        this.preloadCache.delete(key)
        cleanedCount++
        freedSize += entry.size

        // Stop if we've freed enough memory (non-aggressive mode)
        if (!aggressive && this.getCurrentCacheSize() <= this.memoryConfig.maxCacheSize * 0.5) {
          break
        }
      }
    }

    if (cleanedCount > 0) {
      this.transitionMetrics.memoryOptimizations++
      console.log(`[OptimizedTransition] Memory cleanup: removed ${cleanedCount} entries, freed ${(freedSize / 1024 / 1024).toFixed(2)}MB`)
    }
  }

  /**
   * Update transition metrics
   */
  private updateTransitionMetrics(transitionTime: number, gapDuration: number, preloadUsed: boolean): void {
    this.transitionMetrics.totalTransitions++
    
    // Update average transition time
    this.transitionMetrics.averageTransitionTime = 
      (this.transitionMetrics.averageTransitionTime * (this.transitionMetrics.totalTransitions - 1) + transitionTime) / 
      this.transitionMetrics.totalTransitions

    // Update average gap duration
    this.transitionMetrics.averageGapDuration = 
      (this.transitionMetrics.averageGapDuration * (this.transitionMetrics.totalTransitions - 1) + gapDuration) / 
      this.transitionMetrics.totalTransitions

    // Update preload hit rate
    const preloadHits = preloadUsed ? 1 : 0
    this.transitionMetrics.preloadHitRate = 
      (this.transitionMetrics.preloadHitRate * (this.transitionMetrics.totalTransitions - 1) + preloadHits) / 
      this.transitionMetrics.totalTransitions
  }

  /**
   * Get performance metrics
   */
  getMetrics(): typeof this.transitionMetrics & {
    cacheSize: number
    cachedTracks: number
    activePreloads: number
  } {
    return {
      ...this.transitionMetrics,
      cacheSize: this.getCurrentCacheSize(),
      cachedTracks: this.preloadCache.size,
      activePreloads: this.currentPreloadPromises.size
    }
  }

  /**
   * Clear preload cache
   */
  clearCache(): void {
    for (const entry of this.preloadCache.values()) {
      entry.audioElement.src = ''
      entry.audioElement.load()
    }
    this.preloadCache.clear()
    this.currentPreloadPromises.clear()
    console.log('[OptimizedTransition] Cache cleared')
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    if (this.memoryCleanupTimer) {
      clearInterval(this.memoryCleanupTimer)
      this.memoryCleanupTimer = null
    }

    this.clearCache()
    console.log('[OptimizedTransition] Cleanup complete')
  }
}

/**
 * Composable for optimized track transition management
 */
export function useOptimizedTrackTransition(
  mediaSessionManager: MediaSessionManager,
  androidConfig: AndroidConfiguration,
  options?: {
    preloadConfig?: Partial<PreloadConfig>
    optimizationConfig?: Partial<TransitionOptimization>
    memoryConfig?: Partial<MemoryManagement>
  }
) {
  const manager = new OptimizedTrackTransitionManager(mediaSessionManager, androidConfig, options)

  // Cleanup on unmount
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
      manager.cleanup()
    })
  }

  return {
    executeOptimizedTransition: manager.executeOptimizedTransition.bind(manager),
    getMetrics: manager.getMetrics.bind(manager),
    clearCache: manager.clearCache.bind(manager),
    cleanup: manager.cleanup.bind(manager)
  }
}