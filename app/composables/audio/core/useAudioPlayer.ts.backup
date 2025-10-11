import { Howl } from 'howler'
import type { VerseTiming, AudioFile, Surah, AudioMetadata } from '~/types/quran'
import { useLocalStorage } from '../../storage/useLocalStorage'
import { MediaSessionManager, type MediaSessionConfiguration, type MediaSessionCallbacks } from '../media-session/MediaSessionManager'
import { AndroidTrackTransitionManager, type TrackTransitionContext, type PlaybackMode } from '../managers/AndroidTrackTransitionManager'
import { PlaybackStateManager } from '../managers/PlaybackStateManager'
import { SessionRecoveryService, type MediaSessionError } from '../recovery/SessionRecoveryService'

export const useAudioPlayer = () => {
  const localStorage = useLocalStorage()

  // Load initial state from localStorage or set defaults
  const initialState = localStorage.loadPlayerState()
  
  // Singleton flag to prevent multiple initializations
  const isInitialized = useState<boolean>('player-initialized', () => false)
  const instanceCount = useState<number>('player-instance-count', () => 0)

  const isPlaying = useState<boolean>('player-isPlaying', () => false)
  const isLoading = useState<boolean>('player-isLoading', () => false)
  const currentTime = useState<number>('player-currentTime', () => initialState.currentTime || 0)
  const duration = useState<number>('player-duration', () => 0)
  const volume = useState<number>('player-volume', () => initialState.volume)
  const isMuted = useState<boolean>('player-isMuted', () => false)
  const currentSurah = useState<number | null>('player-currentSurah', () => initialState.currentSurah)
  const currentReciter = useState<number | null>('player-currentReciter', () => initialState.currentReciter)
  const currentVerse = useState<number>('player-currentVerse', () => 1)
  const audioElement = useState<HTMLAudioElement | null>('player-audioElement', () => null)
  const audioFile = useState<AudioFile | null>('player-audioFile', () => null)
  const error = useState<string | null>('player-error', () => null)

  // Additional reactive state
  const showTranslation = useState<boolean>('player-showTranslation', () => initialState.showTranslation)
  const repeatMode = useState<'none' | 'one' | 'all'>('player-repeatMode', () => 'none')
  const playbackRate = useState<number>('player-playbackRate', () => initialState.playbackRate)
  const autoPlay = useState<boolean>('player-autoPlay', () => true)

  // Player configuration state - single mode from localStorage
  const playerMode = useState<'autoNext' | 'shuffle' | 'loop' | 'none'>('player-playerMode', () => initialState.playerMode)

  // Computed properties for backward compatibility
  const shufflePlay = computed(() => playerMode.value === 'shuffle')
  const loopPlay = computed(() => playerMode.value === 'loop')
  const autoPlayNext = computed(() => playerMode.value === 'autoNext')

  // Howler.js specific state
  const currentHowl = useState<Howl | null>('player-currentHowl', () => null)
  const soundId = useState<number | null>('player-soundId', () => null)
  const isBuffering = useState<boolean>('player-isBuffering', () => false)

  // Screen Wake Lock sentinel
  let wakeLock: WakeLockSentinel | null = null

  // Track last saved time to prevent excessive localStorage updates
  let lastSavedTime = 0

  // MediaSession Manager instance
  let mediaSessionManager: MediaSessionManager | null = null

  // Track Transition Manager instance
  let trackTransitionManager: AndroidTrackTransitionManager | null = null

  // Playback State Manager instance
  let playbackStateManager: PlaybackStateManager | null = null

  // Session Recovery Service instance
  let sessionRecoveryService: SessionRecoveryService | null = null

  // Flag to track if auto-next is in progress
  let autoNextInProgress = false

  // Initialize MediaSession Manager with proper callbacks
  const initializeMediaSessionManager = () => {
    if (!import.meta.client) return

    const config = MediaSessionManager.detectPlatform()
    console.log('[useAudioPlayer] Detected platform config:', config)

    const callbacks: MediaSessionCallbacks = {
      onPlay: async () => {
        console.log('[MediaSession] Play action triggered')
        await play()
      },
      onPause: async () => {
        console.log('[MediaSession] Pause action triggered')
        pause()
      },
      onNextTrack: async () => {
        console.log('[MediaSession] Next track action triggered')
        await handleBackgroundNext()
      },
      onPreviousTrack: async () => {
        console.log('[MediaSession] Previous track action triggered')
        await handleBackgroundPrevious()
      },
      onSeekTo: async (details: MediaSessionActionDetails) => {
        if (details.seekTime !== undefined) {
          console.log('[MediaSession] Seek to action triggered:', details.seekTime)
          seekTo(details.seekTime)
        }
      },
      onSeekForward: async (details: MediaSessionActionDetails) => {
        const skipTime = details.seekOffset || 10
        const newTime = Math.min(duration.value, currentTime.value + skipTime)
        console.log('[MediaSession] Seek forward action triggered:', skipTime)
        seekTo(newTime)
      },
      onSeekBackward: async (details: MediaSessionActionDetails) => {
        const skipTime = details.seekOffset || 10
        const newTime = Math.max(0, currentTime.value - skipTime)
        console.log('[MediaSession] Seek backward action triggered:', skipTime)
        seekTo(newTime)
      }
    }

    mediaSessionManager = new MediaSessionManager(config, callbacks)
    return mediaSessionManager
  }

  // Playback controls
  const play = async () => {
    if (!currentHowl.value) return

    try {
      isBuffering.value = true
      
      // Set volume and rate before playing
      currentHowl.value.volume(volume.value / 100)
      currentHowl.value.rate(playbackRate.value)
      
      // Play the audio and store the sound ID
      soundId.value = currentHowl.value.play() as number
      
      // Wait a bit to ensure the play command is processed
      await new Promise(resolve => setTimeout(resolve, 50))
      
      // Check if audio is actually playing
      if (currentHowl.value.playing(soundId.value)) {
        console.log('[HowlerPlayer] Audio is now playing, sound ID:', soundId.value)
      } else {
        console.warn('[HowlerPlayer] Audio play() called but not actually playing')
        // Try to play again after a short delay
        setTimeout(() => {
          if (currentHowl.value && soundId.value !== null) {
            currentHowl.value.play(soundId.value)
          }
        }, 100)
      }
    } catch (err) {
      console.error('[HowlerPlayer] Error playing audio:', err)
      error.value = 'เกิดข้อผิดพลาดในการเล่นเสียง กรุณาลองใหม่'
      isBuffering.value = false
    }
  }

  const pause = () => {
    if (!currentHowl.value) return
    currentHowl.value.pause()
  }

  // Network type detection (preserved from original)
  const networkType = ref<'cellular' | 'wifi' | 'unknown'>('unknown')

  const detectNetworkType = () => {
    if (!import.meta.client || !('connection' in navigator)) return 'unknown'

    const connection = (navigator as { connection?: { effectiveType?: string } }).connection
    if (!connection) return 'unknown'

    const cellularTypes = ['slow-2g', '2g', '3g']
    if (connection.effectiveType && cellularTypes.includes(connection.effectiveType)) {
      return 'cellular'
    }

    return 'wifi'
  }

  // Screen Wake Lock management
  const acquireWakeLock = async () => {
    if (import.meta.client && 'wakeLock' in navigator) {
      try {
        wakeLock = await navigator.wakeLock.request('screen')
        console.log('[WakeLock] Acquired')
        // Handle release on visibility change (e.g., user switches tabs)
        wakeLock.addEventListener('release', () => {
          console.log('[WakeLock] Released by browser')
          wakeLock = null
        })
      } catch (err: unknown) {
        const error = err as Error
        console.error(`[WakeLock] Failed to acquire: ${error.name}, ${error.message}`)
        wakeLock = null
      }
    }
  }

  const releaseWakeLock = async () => {
    if (import.meta.client && wakeLock) {
      try {
        await wakeLock.release()
        console.log('[WakeLock] Released programmatically')
        wakeLock = null
      } catch (err: unknown) {
        const error = err as Error
        console.error(`[WakeLock] Failed to release: ${error.name}, ${error.message}`)
      }
    }
  }

  // Computed properties
  const progress = computed(() => {
    return duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0
  })

  const currentVerseTiming = computed((): VerseTiming | null => {
    if (!audioFile.value?.verse_timings) return null

    return audioFile.value.verse_timings.find(timing => {
      const startTime = timing.timestamp_from / 1000
      const endTime = timing.timestamp_to / 1000
      return currentTime.value >= startTime && currentTime.value < endTime
    }) || null
  })

  const currentVerseNumber = computed(() => {
    if (!currentVerseTiming.value) return currentVerse.value

    const verseKey = currentVerseTiming.value.verse_key
    const verseParts = verseKey.split(':')
    const verseNumber = verseParts[1] ? parseInt(verseParts[1]) : currentVerse.value
    return verseNumber
  })

  const totalVerses = computed(() => {
    return audioFile.value?.verse_timings?.length || 0
  })

  const isFirstVerse = computed(() => currentTime.value <= 10)
  const isLastVerse = computed(() => currentTime.value >= (duration.value - 10))

  // Background-aware mode handling for MediaSession
  const handleBackgroundNext = async () => {
    // Use Web Locks to prevent the browser from suspending the script during track transition
    if (import.meta.client && 'locks' in navigator) {
      await navigator.locks.request('audio-player-lock', async () => {
        await executeNextTrackLogic()
      })
    } else {
      // Fallback for browsers that don't support Web Locks
      await executeNextTrackLogic()
    }
  }

  const executeNextTrackLogic = async () => {
    console.log('[MediaSession] Background next track triggered, mode:', playerMode.value)
    
    // Set flag to prevent cleanup during auto-next
    autoNextInProgress = true

    if (!trackTransitionManager || !currentSurah.value || !currentReciter.value) {
      console.warn('[MediaSession] Missing transition manager or track info - player may have been cleaned up')
      
      // If we're missing critical components but audio should continue, try to reinitialize
      if (!trackTransitionManager && currentSurah.value && currentReciter.value) {
        console.log('[MediaSession] Attempting to reinitialize audio player components for auto-next')
        
        try {
          // Reinitialize MediaSession if needed
          if (!mediaSessionManager) {
            console.log('[MediaSession] Reinitializing MediaSession manager')
            const manager = initializeMediaSessionManager()
            if (manager) {
              await manager.initialize()
              
              // Initialize PlaybackStateManager
              playbackStateManager = new PlaybackStateManager(manager)
              
              // Initialize AndroidTrackTransitionManager
              const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
              trackTransitionManager = new AndroidTrackTransitionManager(
                manager,
                playbackStateManager,
                androidConfig
              )
              
              console.log('[MediaSession] Audio player components reinitialized successfully')
              isInitialized.value = true
              instanceCount.value = 1 // Ensure we have at least one active instance
            } else {
              console.error('[MediaSession] Failed to reinitialize MediaSession manager')
              return
            }
          } else if (!trackTransitionManager && playbackStateManager) {
            // Just reinitialize transition manager
            const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
            trackTransitionManager = new AndroidTrackTransitionManager(
              mediaSessionManager,
              playbackStateManager,
              androidConfig
            )
            console.log('[MediaSession] Transition manager reinitialized successfully')
          }
        } catch (error) {
          console.error('[MediaSession] Failed to reinitialize audio player components:', error)
          return
        }
      } else {
        console.log('[MediaSession] Cannot proceed with auto-next - missing required data')
        autoNextInProgress = false
        return
      }
    }

    // Final check to ensure we have all required components
    if (!trackTransitionManager) {
      console.error('[MediaSession] Transition manager still null after reinitialize attempt')
      autoNextInProgress = false
      return
    }

    // Ensure we have valid surah and reciter IDs (non-null numbers)
    const surahId = currentSurah.value
    const reciterId = currentReciter.value
    
    if (surahId === null || reciterId === null) {
      console.warn('[MediaSession] Invalid surah or reciter ID')
      autoNextInProgress = false
      return
    }

    try {
      let transitionContext: TrackTransitionContext | null = null

      // Create transition context based on playback mode
      switch (playerMode.value) {
        case 'shuffle':
          console.log('[MediaSession] Executing shuffle mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.handleShuffleTransition(
            surahId,
            reciterId
          )
          break
        case 'autoNext':
          console.log('[MediaSession] Executing autoNext mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.handleSequentialTransition(
            surahId,
            reciterId,
            'next'
          )
          break
        case 'loop':
          console.log('[MediaSession] Executing loop mode with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.handleLoopTransition(
            surahId,
            reciterId
          )
          break
        case 'none':
        default:
          console.log('[MediaSession] Default: playing next surah with AndroidTrackTransitionManager')
          transitionContext = await trackTransitionManager.handleSequentialTransition(
            surahId,
            reciterId,
            'next'
          )
          break
      }

      if (transitionContext) {
        // Execute the transition
        const result = await trackTransitionManager.executeTransition(transitionContext)

        if (result.success) {
          // Load the new track
          if (transitionContext.playbackMode === 'loop') {
            // For loop mode, just seek to beginning and play
            seekTo(0)
            await play()
          } else {
            // Load new track
            await loadAudio(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)
            await play()
          }

          // Update metadata callback if set
          if (onAutoPlayMetadataUpdate) {
            onAutoPlayMetadataUpdate(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)
          }
        } else {
          console.error('[MediaSession] Track transition failed:', result.error)

          // Try recovery before fallback
          const recoverySuccess = await handleMediaSessionError('action_handler_failed', {
            source: 'track_transition_failure',
            playbackMode: playerMode.value,
            error: result.error
          })

          if (!recoverySuccess) {
            // Fallback to simple transition
            await executeSimpleTransition()
          } else {
            // Retry the transition after recovery
            console.log('[MediaSession] Retrying transition after recovery')
            const retryResult = await trackTransitionManager.executeTransition(transitionContext)
            if (!retryResult.success) {
              await executeSimpleTransition()
            }
          }
        }
      } else {
        console.warn('[MediaSession] Failed to create transition context')
        await executeSimpleTransition()
      }
    } catch (error) {
      console.error('[MediaSession] Background progression failed:', error)
      // Update MediaSession to indicate error/pause state
      if (mediaSessionManager) {
        mediaSessionManager.updatePlaybackState('paused')
      }
    } finally {
      // Clear the auto-next flag
      autoNextInProgress = false
      console.log('[MediaSession] Auto-next process completed, flag cleared')
    }
  }

  // Fallback simple transition for when AndroidTrackTransitionManager fails
  const executeSimpleTransition = async () => {
    console.log('[MediaSession] Executing simple fallback transition')

    switch (playerMode.value) {
      case 'shuffle':
        await playRandomSurah()
        break
      case 'autoNext':
        await playNextSurah()
        break
      case 'loop':
        seekTo(0)
        await play()
        break
      case 'none':
      default:
        await playNextSurah()
        break
    }
  }

  const handleBackgroundPrevious = async () => {
    console.log('[MediaSession] Background previous track triggered, mode:', playerMode.value)

    if (!trackTransitionManager || !currentSurah.value || !currentReciter.value) {
      console.warn('[MediaSession] Missing transition manager or track info for previous')
      return
    }

    try {
      let transitionContext: TrackTransitionContext | null = null

      switch (playerMode.value) {
        case 'shuffle':
          // For shuffle, previous also means random
          transitionContext = await trackTransitionManager.handleShuffleTransition(
            currentSurah.value,
            currentReciter.value
          )
          break
        case 'autoNext':
          transitionContext = await trackTransitionManager.handleSequentialTransition(
            currentSurah.value,
            currentReciter.value,
            'previous'
          )
          break
        case 'loop':
          transitionContext = await trackTransitionManager.handleLoopTransition(
            currentSurah.value,
            currentReciter.value
          )
          break
        case 'none':
        default:
          // Default to previous surah for better UX
          transitionContext = await trackTransitionManager.handleSequentialTransition(
            currentSurah.value,
            currentReciter.value,
            'previous'
          )
          break
      }

      if (transitionContext) {
        // Execute the transition
        const result = await trackTransitionManager.executeTransition(transitionContext)

        if (result.success) {
          // Load the new track
          if (transitionContext.playbackMode === 'loop') {
            // For loop mode, just seek to beginning and play
            seekTo(0)
            await play()
          } else {
            // Load new track
            await loadAudio(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)
            await play()
          }

          // Update metadata callback if set
          if (onAutoPlayMetadataUpdate) {
            onAutoPlayMetadataUpdate(transitionContext.nextTrack.surahId, transitionContext.nextTrack.reciterId)
          }
        } else {
          console.error('[MediaSession] Previous track transition failed:', result.error)

          // Try recovery before fallback
          const recoverySuccess = await handleMediaSessionError('action_handler_failed', {
            source: 'previous_track_transition_failure',
            playbackMode: playerMode.value,
            error: result.error
          })

          if (!recoverySuccess) {
            // Fallback to simple transition
            await executeSimplePreviousTransition()
          } else {
            // Retry the transition after recovery
            console.log('[MediaSession] Retrying previous transition after recovery')
            const retryResult = await trackTransitionManager.executeTransition(transitionContext)
            if (!retryResult.success) {
              await executeSimplePreviousTransition()
            }
          }
        }
      } else {
        console.warn('[MediaSession] Failed to create previous transition context')
        await executeSimplePreviousTransition()
      }
    } catch (error) {
      console.error('[MediaSession] Background previous failed:', error)
      await executeSimplePreviousTransition()
    }
  }

  // Fallback simple previous transition
  const executeSimplePreviousTransition = async () => {
    console.log('[MediaSession] Executing simple fallback previous transition')

    switch (playerMode.value) {
      case 'shuffle':
        await playRandomSurah()
        break
      case 'autoNext':
        await playPreviousSurah()
        break
      case 'loop':
        seekTo(0)
        await play()
        break
      case 'none':
      default:
        await playPreviousSurah()
        break
    }
  }

  // Initialize MediaSession using MediaSessionManager
  const initMediaSession = async () => {
    if (!import.meta.client) return

    try {
      const manager = initializeMediaSessionManager()
      if (manager) {
        await manager.initialize()
        console.log('[useAudioPlayer] MediaSessionManager initialized successfully')

        // Initialize PlaybackStateManager
        playbackStateManager = new PlaybackStateManager(manager)

        // Initialize AndroidTrackTransitionManager
        const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
        trackTransitionManager = new AndroidTrackTransitionManager(
          manager,
          playbackStateManager,
          androidConfig
        )

        // Initialize SessionRecoveryService
        sessionRecoveryService = new SessionRecoveryService(manager, {
          maxRecoveryAttempts: 3,
          recoveryTimeoutMs: 5000,
          healthCheckIntervalMs: 15000,
          enableFallbackMode: true
        })

        console.log('[useAudioPlayer] Track transition manager and recovery service initialized')
      }
    } catch (error) {
      console.error('[useAudioPlayer] Failed to initialize MediaSessionManager:', error)
    }
  }

  // Update MediaSession metadata using MediaSessionManager
  const updateMediaSessionMetadata = (surahName: string, reciterName: string) => {
    if (!mediaSessionManager) return

    // Update metadata first (Web.dev best practice)
    mediaSessionManager.updateMetadata({
      title: surahName,
      artist: reciterName,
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

    // Update playback state after metadata (Web.dev recommendation)
    mediaSessionManager.updatePlaybackState(isPlaying.value ? 'playing' : 'paused')
  }

  // Update MediaSession position state using MediaSessionManager
  const updateMediaSessionPositionState = () => {
    if (!mediaSessionManager) return

    mediaSessionManager.updatePositionState({
      duration: duration.value,
      playbackRate: playbackRate.value,
      position: currentTime.value
    })
  }

  // Get audio URL for both environments
  const getAudioUrl = async (surahId: number, reciterId: number): Promise<string> => {
    const paddedReciterId = reciterId.toString().padStart(3, '0')
    const paddedSurahId = surahId.toString().padStart(3, '0')

    return `/api/audio/${paddedReciterId}/${paddedSurahId}`
  }

  // Load audio metadata from reciter-specific surah data via API
  const loadAudioMetadata = async (surahId: number, reciterId: number): Promise<AudioMetadata | null> => {
    try {
      // Get metadata from the surahs API endpoint
      const response = await $fetch<{
        reciterId: string,
        surahs: Surah[],
        total: number
      }>(`/api/surahs/${reciterId}`)

      const surahData = response.surahs.find(s => s.id === surahId)
      return surahData || null
    } catch (error) {
      console.warn('[HowlerPlayer] Could not load audio metadata:', error)
      return null
    }
  }

  // Load and configure Howl for streaming large audio files
  const loadAudio = async (surahId: number, reciterId: number) => {
    console.log(`[HowlerPlayer] Starting loadAudio for Surah ${surahId}, Reciter ${reciterId}`)
    
    try {
      // Cleanup previous Howl instance
      if (currentHowl.value) {
        console.log('[HowlerPlayer] Cleaning up previous Howl instance')
        currentHowl.value.unload()
        currentHowl.value = null
        soundId.value = null
      }

      isLoading.value = true
      error.value = null
      currentSurah.value = surahId
      currentReciter.value = reciterId
      currentTime.value = 0
      
      console.log('[HowlerPlayer] Set isLoading to true, cleared error state')

      // Save to localStorage when surah or reciter changes
      localStorage.updateSurah(surahId)
      localStorage.updateReciter(reciterId)

      // Load metadata for the surah
      const metadata = await loadAudioMetadata(surahId, reciterId)
      if (metadata) {
        // Create a minimal AudioFile object for compatibility
        audioFile.value = {
          id: surahId,
          chapter_id: surahId,
          file_size: metadata.fileSize || 0,
          format: metadata.format || 'ogg',
          audio_url: '',  // Will be set below
          duration: metadata.duration || 0,
          verse_timings: [] // Empty for now - verse timings not available in current metadata
        }
      }

      // Get audio URL (handles dev/production environments)
      const audioUrl = await getAudioUrl(surahId, reciterId)

      // Update the audio file URL
      if (audioFile.value) {
        audioFile.value.audio_url = audioUrl
      }

      // Detect network type for optimization
      networkType.value = detectNetworkType()

      console.log('[HowlerPlayer] Creating new Howl instance with URL:', audioUrl)

      // Create new Howl instance optimized for large file streaming
      const howl = new Howl({
        src: [audioUrl],
        html5: true, // CRITICAL: Use HTML5 Audio for large files and streaming
        preload: 'metadata',
        format: ['ogg'], // Explicit format support
        onload: () => {
          duration.value = howl.duration()
          isLoading.value = false
          
          console.log('[HowlerPlayer] Howl onload fired - duration:', duration.value, 'isLoading set to false')

          // Handle time restoration
          const savedTime = initialState.currentTime || 0
          const savedSurah = initialState.currentSurah
          const currentSurahId = currentSurah.value

          // If loading the same surah that was last played, seek to the saved position
          if (savedSurah === currentSurahId && savedTime > 0 && savedTime < duration.value) {
            howl.seek(savedTime)
            currentTime.value = savedTime
          } else {
            // Otherwise, start from the beginning
            howl.seek(0)
            currentTime.value = 0
          }

          console.log('[HowlerPlayer] Audio loaded successfully, duration:', duration.value)
        },
        onloaderror: async (id, loadError) => {
          console.error('[HowlerPlayer] Load error:', loadError)
          error.value = 'ไม่พบไฟล์เสียงสำหรับซูเราะฮฺนี้ กรุณาลองซูเราะฮฺอื่น'
          isLoading.value = false

          // Check if this might be related to media session issues
          await handleMediaSessionError('metadata_update_failed', {
            source: 'audio_load_error',
            surahId: currentSurah.value,
            reciterId: currentReciter.value,
            error: loadError
          })
        },
        onplay: () => {
          isPlaying.value = true
          isBuffering.value = false

          // Debug: Check if audio is actually playing
          const actuallyPlaying = howl.playing()
          console.log('[HowlerPlayer] onplay event fired, actually playing:', actuallyPlaying)
          
          if (!actuallyPlaying) {
            console.warn('[HowlerPlayer] onplay fired but audio not actually playing')
            // Try to force play again
            setTimeout(() => {
              if (soundId.value !== null) {
                howl.play(soundId.value)
              }
            }, 100)
          }

          // Acquire Wake Lock to prevent sleep during playback
          acquireWakeLock()

          // Update MediaSession using MediaSessionManager
          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('playing')
            updateMediaSessionPositionState()

            // Start position updates for proper lock screen display
            mediaSessionManager.startPositionUpdates(() => ({
              duration: duration.value,
              position: currentTime.value,
              playbackRate: playbackRate.value
            }))
          }

          console.log('[HowlerPlayer] Playback started')
        },
        onpause: () => {
          isPlaying.value = false

          // Release Wake Lock on pause
          releaseWakeLock()

          // Update MediaSession using MediaSessionManager
          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('paused')
            mediaSessionManager.stopPositionUpdates()
          }

          // Save current state to localStorage as the single source of truth on pause
          if (currentSurah.value) {
            localStorage.updateCurrentState(currentSurah.value, currentTime.value)
          }

          // Check if cleanup was deferred due to active audio
          if (instanceCount.value === 1 && !isPlaying.value && !isLoading.value && !autoNextInProgress) {
            console.log('[HowlerPlayer] Audio paused and cleanup was deferred, performing cleanup now')
            setTimeout(() => {
              if (!isPlaying.value && !isLoading.value && !autoNextInProgress) { // Double-check audio is still inactive
                cleanup()
                isInitialized.value = false
                instanceCount.value = 0
              }
            }, 100) // Small delay to ensure all pause handlers complete
          }

          console.log('[HowlerPlayer] Playback paused')
        },
        onend: async () => {
          isPlaying.value = false

          // Release Wake Lock on end
          releaseWakeLock()

          console.log('[HowlerPlayer] Triggering handleAudioEnd()')

          // Update MediaSession using MediaSessionManager (Web.dev best practice)
          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('paused')
            mediaSessionManager.stopPositionUpdates()
          }

          await handleAudioEnd()

          console.log('[HowlerPlayer] Playback ended')
        },
        onstop: () => {
          isPlaying.value = false

          // Release Wake Lock on stop
          releaseWakeLock()

          // Update MediaSession using MediaSessionManager
          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('none')
            mediaSessionManager.stopPositionUpdates()
          }

          // Check if cleanup was deferred due to active audio
          if (instanceCount.value === 1 && !isPlaying.value && !autoNextInProgress) {
            console.log('[HowlerPlayer] Audio stopped and cleanup was deferred, performing cleanup now')
            setTimeout(() => {
              if (!isPlaying.value && !autoNextInProgress) { // Double-check audio is still stopped
                cleanup()
                isInitialized.value = false
                instanceCount.value = 0
              }
            }, 100) // Small delay to ensure all stop handlers complete
          }

          console.log('[HowlerPlayer] Playback stopped')
        },
        onplayerror: async (id, playError) => {
          console.error('[HowlerPlayer] Play error:', playError)
          
          // Check if this is an autoplay policy error
          if (playError && (playError.toString().includes('autoplay') || playError.toString().includes('user interaction'))) {
            error.value = 'เบราว์เซอร์ต้องการการแตะเพื่อเล่นเสียง กรุณาแตะปุ่มเล่น'
            console.log('[HowlerPlayer] Autoplay blocked - user interaction required')
          } else {
            error.value = 'เกิดข้อผิดพลาดในการเล่นเสียง กรุณาลองใหม่'
          }
          
          isPlaying.value = false
          isBuffering.value = false

          // Check if this might be related to media session issues
          const recoverySuccess = await handleMediaSessionError('playback_state_error', {
            source: 'audio_play_error',
            surahId: currentSurah.value,
            reciterId: currentReciter.value,
            error: playError
          })

          // Handle unlock requirement on mobile
          howl.once('unlock', () => {
            console.log('[HowlerPlayer] Audio unlocked, attempting to play')
            howl.play()
          })

          // If recovery failed, update MediaSession state
          if (!recoverySuccess && mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('paused')
          }
        }
      })

      // Store the Howl instance
      currentHowl.value = howl
      console.log('[HowlerPlayer] Howl instance stored in currentHowl.value')

      // MediaSession handlers are already registered during initialization
      // No need to re-register for each track (Web.dev best practice)

      // Reset saved time tracker for new audio
      lastSavedTime = 0

      // Set up time tracking interval (Howler.js doesn't provide timeupdate)
      if (import.meta.client) {
        const updateTime = () => {
          if (currentHowl.value && isPlaying.value) {
            const seek = currentHowl.value.seek() as number
            if (typeof seek === 'number' && isFinite(seek)) {
              currentTime.value = seek

              // Debug: Log progress every 5 seconds
              if (Math.floor(seek) % 5 === 0 && Math.floor(seek) !== Math.floor(currentTime.value)) {
                console.log(`[HowlerPlayer] Progress: ${seek.toFixed(1)}s / ${duration.value.toFixed(1)}s`)
              }

              // Update MediaSession position periodically
              if (Math.floor(seek) % 3 === 0) {
                updateMediaSessionPositionState()
              }

              // Save current state (surah + time) to localStorage every 10 seconds
              const currentTenSecondMark = Math.floor(seek / 10) * 10
              if (currentTenSecondMark !== lastSavedTime && currentTenSecondMark % 10 === 0 && currentSurah.value) {
                lastSavedTime = currentTenSecondMark
                localStorage.updateCurrentState(currentSurah.value, seek)
              }
            } else {
              // Debug: Log when seek is not a valid number
              console.warn('[HowlerPlayer] Invalid seek value:', seek)
            }
          }

          if (currentHowl.value) {
            requestAnimationFrame(updateTime)
          }
        }
        requestAnimationFrame(updateTime)
      }

    } catch (err) {
      console.error('[HowlerPlayer] Error loading audio:', err)
      error.value = 'เกิดข้อผิดพลาดในการโหลดเสียง กรุณาลองใหม่'
      isLoading.value = false

      // Clear current states to allow retry
      currentSurah.value = null
      currentReciter.value = null
    }
  }

  const togglePlay = async () => {
    if (isPlaying.value) {
      pause()
    } else {
      await play()
    }
  }

  // Seeking
  const seekTo = (seconds: number) => {
    if (!currentHowl.value) return

    if (!isFinite(seconds) || !isFinite(duration.value) || duration.value <= 0) {
      console.warn('[HowlerPlayer] Invalid seek parameters:', { seconds, duration: duration.value })
      return
    }

    const seekTime = Math.max(0, Math.min(seconds, duration.value))

    if (isFinite(seekTime)) {
      currentHowl.value.seek(seekTime)
      currentTime.value = seekTime
    }
  }

  const seekToProgress = (progressPercent: number) => {
    if (!isFinite(progressPercent) || progressPercent < 0 || progressPercent > 100) {
      console.warn('[HowlerPlayer] Invalid progress percentage:', progressPercent)
      return
    }

    const seconds = (progressPercent / 100) * duration.value
    seekTo(seconds)
  }

  // Volume controls
  const setVolume = (newVolume: number) => {
    volume.value = Math.max(0, Math.min(100, newVolume))
    if (currentHowl.value) {
      currentHowl.value.volume(volume.value / 100)
    }
    // Save to localStorage
    localStorage.updateVolume(volume.value)
  }

  const toggleMute = () => {
    isMuted.value = !isMuted.value
    if (currentHowl.value) {
      currentHowl.value.mute(isMuted.value)
    }
  }

  // Playback rate
  const setPlaybackRate = (rate: number) => {
    playbackRate.value = Math.max(0.25, Math.min(2.0, rate))
    if (currentHowl.value) {
      currentHowl.value.rate(playbackRate.value)
    }
    // Save to localStorage
    localStorage.updatePlaybackRate(playbackRate.value)
  }

  // Verse navigation (preserved from original)
  const goToVerse = (verseNumber: number) => {
    if (!audioFile.value?.verse_timings) return

    const verseTiming = audioFile.value.verse_timings.find(
      timing => timing.verse_key.endsWith(`:${verseNumber}`)
    )

    if (verseTiming && verseTiming.timestamp_from) {
      const startTime = verseTiming.timestamp_from / 1000

      if (isFinite(startTime) && startTime >= 0) {
        seekTo(startTime)
        currentVerse.value = verseNumber
      }
    }
  }

  const previousVerse = () => {
    const newTime = Math.max(0, currentTime.value - 10)
    seekTo(newTime)
  }

  const nextVerse = () => {
    const newTime = Math.min(duration.value, currentTime.value + 10)
    seekTo(newTime)
  }

  // Handle audio end with new player modes (supports both foreground and background)
  const handleAudioEnd = async () => {
    console.log('[HowlerPlayer] Audio ended, player mode:', playerMode.value)

    // For background compatibility: Use MediaSession nexttrack for auto-progression
    // This ensures auto-progression works even when page is backgrounded/minimized
    const needsAutoProgression = ['loop', 'shuffle', 'autoNext'].includes(playerMode.value)

    if (needsAutoProgression) {
      // Check if we have the necessary components for auto-progression
      if (!currentSurah.value || !currentReciter.value) {
        console.warn('[HowlerPlayer] Cannot auto-progress: missing surah or reciter info')
        return
      }
      
      console.log('[HowlerPlayer] Auto-progression needed, calling handleBackgroundNext for background compatibility')
      // Use the MediaSession-compatible handler which works in background
      await handleBackgroundNext()
    } else {
      console.log('[HowlerPlayer] No auto-progression mode active')
      // Update MediaSession to indicate no further action
      if (mediaSessionManager) {
        mediaSessionManager.updatePlaybackState('none')
      }
    }
  }

  // Play random surah for shuffle mode
  const playRandomSurah = async () => {
    console.log('[HowlerPlayer] playRandomSurah called')
    if (!currentReciter.value) {
      console.log('[HowlerPlayer] playRandomSurah: No current reciter')
      return
    }

    // Generate random surah ID (1-114), excluding current surah
    let randomSurahId
    do {
      randomSurahId = Math.floor(Math.random() * 114) + 1
    } while (randomSurahId === currentSurah.value)

    console.log('[HowlerPlayer] playRandomSurah: Selected surah', randomSurahId)

    try {
      await loadAudio(randomSurahId, currentReciter.value)
      await play()

      // Direct MediaSession metadata update (fallback)
      updateMediaSessionForCurrentTrack()

      // Call metadata callback if set
      if (onAutoPlayMetadataUpdate) {
        onAutoPlayMetadataUpdate(randomSurahId, currentReciter.value)
      }
    } catch (err) {
      console.error('[HowlerPlayer] Error loading random surah:', err)
      error.value = 'Failed to load random surah'
    }
  }

  // Select random surah from available surahs list when current surah is null
  const selectRandomSurahFromList = (surahs: readonly { readonly id: number }[]) => {
    if (!surahs.length) return null

    const randomIndex = Math.floor(Math.random() * surahs.length)
    const selectedSurahId = surahs[randomIndex]?.id ?? 1

    console.log(`🎲 No current surah found - selecting random surah: ${selectedSurahId} from ${surahs.length} available surahs`)

    return selectedSurahId
  }

  // Play next sequential surah
  const playNextSurah = async () => {
    console.log('[HowlerPlayer] playNextSurah called')
    if (!currentSurah.value || !currentReciter.value) {
      console.log('[HowlerPlayer] playNextSurah: Missing current surah or reciter')
      return
    }

    const nextSurahId = currentSurah.value + 1
    console.log('[HowlerPlayer] playNextSurah: Next surah ID', nextSurahId)

    // If we've reached the end (Surah 114), restart from Surah 1
    const targetSurahId = nextSurahId > 114 ? 1 : nextSurahId

    try {
      await loadAudio(targetSurahId, currentReciter.value)
      await play()

      // Direct MediaSession metadata update (fallback)
      updateMediaSessionForCurrentTrack()

      // Call metadata callback if set
      if (onAutoPlayMetadataUpdate) {
        onAutoPlayMetadataUpdate(targetSurahId, currentReciter.value)
      }
    } catch (err) {
      console.error('[HowlerPlayer] Error loading next surah:', err)
      error.value = 'Failed to load next surah'
    }
  }

  // Play previous sequential surah
  const playPreviousSurah = async () => {
    if (!currentSurah.value || !currentReciter.value) return

    const previousSurahId = currentSurah.value - 1

    // If we've reached the beginning (Surah 1), go to Surah 114
    const targetSurahId = previousSurahId < 1 ? 114 : previousSurahId

    try {
      await loadAudio(targetSurahId, currentReciter.value)
      await play()

      // Direct MediaSession metadata update (fallback)
      updateMediaSessionForCurrentTrack()

      // Call metadata callback if set
      if (onAutoPlayMetadataUpdate) {
        onAutoPlayMetadataUpdate(targetSurahId, currentReciter.value)
      }
    } catch (err) {
      console.error('[HowlerPlayer] Error loading previous surah:', err)
      error.value = 'Failed to load previous surah'
    }
  }

  // Callback for external metadata updates during auto-play (preserved from original)
  let onAutoPlayMetadataUpdate: ((surahId: number, reciterId: number) => void) | null = null

  // Set callback for metadata updates
  const setAutoPlayMetadataCallback = (callback: (surahId: number, reciterId: number) => void) => {
    onAutoPlayMetadataUpdate = callback
  }

  // Update MediaSession metadata for current track using MediaSessionManager
  const updateMediaSessionForCurrentTrack = () => {
    if (!mediaSessionManager || !currentSurah.value || !currentReciter.value) return

    // Simple metadata update with basic info
    const surahName = `ซูเราะฮ์ ${currentSurah.value}`
    const reciterName = `ภาษาไทยโดย ${currentReciter.value}`

    mediaSessionManager.updateMetadata({
      title: surahName,
      artist: reciterName,
      album: 'อัลกุรอานพร้อมความหมายภาษาไทย',
      artwork: [
        {
          src: '/cover.jpg',
          sizes: '512x512',
          type: 'image/jpeg'
        }
      ]
    })

    console.log(`[MediaSession] Updated metadata: ${surahName} by ${reciterName}`)
  }

  // Handle media session errors with recovery
  const handleMediaSessionError = async (errorType: MediaSessionError['type'], context: Record<string, any> = {}) => {
    if (!sessionRecoveryService) {
      console.warn('[useAudioPlayer] SessionRecoveryService not available for error handling')
      return false
    }

    console.log(`[useAudioPlayer] Handling media session error: ${errorType}`, context)

    // Check if session failure is detected
    const sessionFailed = sessionRecoveryService.detectSessionFailure()

    if (sessionFailed) {
      console.log('[useAudioPlayer] Session failure detected, attempting recovery')

      // Attempt automatic recovery
      const recoverySuccess = await sessionRecoveryService.attemptRecovery()

      if (recoverySuccess) {
        console.log('[useAudioPlayer] Media session recovery successful')

        // Update UI to show recovery success
        if (error.value?.includes('MediaSession')) {
          error.value = null
        }

        return true
      } else {
        console.error('[useAudioPlayer] Media session recovery failed')

        // Show user notification about recovery failure
        error.value = 'การเชื่อมต่อระบบเสียงมีปัญหา กรุณาลองใหม่หรือรีเฟรชหน้าเว็บ'

        return false
      }
    }

    return true // No recovery needed
  }

  // Check media session health periodically
  const startMediaSessionHealthCheck = (): ReturnType<typeof setInterval> | null => {
    if (!sessionRecoveryService || !import.meta.client) return null

    const interval = setInterval(async () => {
      if (!sessionRecoveryService) {
        clearInterval(interval)
        return
      }

      // Only check if we're currently playing
      if (!isPlaying.value) return

      const sessionFailed = sessionRecoveryService.detectSessionFailure()

      if (sessionFailed) {
        console.warn('[useAudioPlayer] Health check detected session failure')
        await handleMediaSessionError('session_lost', {
          source: 'health_check',
          isPlaying: isPlaying.value,
          currentSurah: currentSurah.value
        })
      }
    }, 15000) // Check every 15 seconds

    return interval
  }

  // Format time helper
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // Functions to set player mode (ensuring only one is active)
  const setPlayerMode = (mode: 'autoNext' | 'shuffle' | 'loop' | 'none') => {
    playerMode.value = mode
    localStorage.updatePlayerMode(mode)
  }

  const toggleShufflePlay = () => {
    const newMode = shufflePlay.value ? 'none' : 'shuffle'
    setPlayerMode(newMode)
  }

  const toggleLoopPlay = () => {
    const newMode = loopPlay.value ? 'none' : 'loop'
    setPlayerMode(newMode)
  }

  const toggleAutoPlayNext = () => {
    const newMode = autoPlayNext.value ? 'none' : 'autoNext'
    setPlayerMode(newMode)
  }

  // Watch reactive state changes to save to localStorage
  watch(showTranslation, (newValue) => {
    localStorage.updateShowTranslation(newValue)
  })

  // Clear error state and enable retry
  const clearError = () => {
    error.value = null
    isLoading.value = false

    // Reset recovery state if user manually clears error
    if (sessionRecoveryService) {
      sessionRecoveryService.resetRecoveryState()
    }
  }

  // Setup visibility handling for proper MediaSession management
  const setupVisibilityHandling = () => {
    if (!import.meta.client) return

    document.addEventListener('visibilitychange', () => {
      const isHidden = document.hidden

      // Re-acquire wake lock if document becomes visible and we are still playing
      if (!isHidden && isPlaying.value && !wakeLock) {
        console.log('[WakeLock] Re-acquiring on visibility change')
        acquireWakeLock()
      }

      if (mediaSessionManager) {
        // Ensure MediaSession stays active when page is hidden
        if (isHidden && isPlaying.value) {
          console.log('[HowlerPlayer] Page hidden while playing, ensuring MediaSession active')
          mediaSessionManager.updatePlaybackState('playing')
        }
      }
    })

    // Handle page lifecycle events for better mobile compatibility
    window.addEventListener('pagehide', () => {
      console.log('[HowlerPlayer] Page hide event - maintaining audio state')
      if (isPlaying.value && mediaSessionManager) {
        mediaSessionManager.updatePlaybackState('playing')
      }
    })

    window.addEventListener('pageshow', () => {
      console.log('[HowlerPlayer] Page show event - syncing audio state')
      if (isPlaying.value && mediaSessionManager) {
        mediaSessionManager.updatePlaybackState('playing')
      }
    })
  }

  // Store health check interval for cleanup
  let healthCheckInterval: ReturnType<typeof setInterval> | null = null

  // Cleanup
  const cleanup = () => {
    // Stop health check
    if (healthCheckInterval) {
      clearInterval(healthCheckInterval)
      healthCheckInterval = null
    }

    // Cleanup Howl instance
    if (currentHowl.value) {
      currentHowl.value.unload()
      currentHowl.value = null
      soundId.value = null
    }

    // Release wake lock
    releaseWakeLock()

    // Cleanup AndroidTrackTransitionManager
    if (trackTransitionManager) {
      trackTransitionManager.cleanup()
      trackTransitionManager = null
    }

    // Cleanup PlaybackStateManager
    if (playbackStateManager) {
      playbackStateManager.cleanup()
      playbackStateManager = null
    }

    // Cleanup SessionRecoveryService
    if (sessionRecoveryService) {
      sessionRecoveryService.resetRecoveryState()
      sessionRecoveryService = null
    }

    // Cleanup MediaSession
    if (mediaSessionManager) {
      mediaSessionManager.cleanup()
      mediaSessionManager = null
    }

    console.log('[HowlerPlayer] Cleanup complete')
  }

  // Initialize MediaSession on client (singleton pattern)
  onMounted(async () => {
    if (import.meta.client) {
      instanceCount.value++
      console.log(`[useAudioPlayer] Instance mounted, count: ${instanceCount.value}`)
      
      if (!isInitialized.value) {
        console.log('[useAudioPlayer] Initializing for the first time')
        isInitialized.value = true
        
        await initMediaSession()
        setupVisibilityHandling()

        // Start health monitoring
        healthCheckInterval = startMediaSessionHealthCheck()
      } else {
        console.log('[useAudioPlayer] Already initialized, skipping initialization')
      }
    }
  })

  // Cleanup on unmount (only when last instance is unmounted)
  onUnmounted(() => {
    if (import.meta.client) {
      instanceCount.value--
      console.log(`[useAudioPlayer] Instance unmounted, count: ${instanceCount.value}`)
      
      if (instanceCount.value <= 0) {
        // Don't cleanup if audio is still playing or loading - defer cleanup until audio stops
        const howlPlaying = currentHowl.value ? currentHowl.value.playing() : false
        console.log(`[useAudioPlayer] Last instance check - isPlaying: ${isPlaying.value}, isLoading: ${isLoading.value}, currentHowl exists: ${!!currentHowl.value}, howl playing: ${howlPlaying}`)
        
        if (isPlaying.value || isLoading.value || currentHowl.value || howlPlaying || autoNextInProgress) {
          console.log('[useAudioPlayer] Last instance unmounted but audio is active or auto-next in progress, deferring cleanup')
          instanceCount.value = 1 // Keep at least one instance active
        } else {
          console.log('[useAudioPlayer] Last instance unmounted, performing cleanup')
          cleanup()
          isInitialized.value = false
          instanceCount.value = 0
        }
      } else {
        console.log('[useAudioPlayer] Other instances still active, skipping cleanup')
      }
    }
  })

  return {
    // State
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    isMuted,
    currentSurah,
    currentReciter,
    currentVerse,
    audioElement,
    audioFile,
    error,
    showTranslation,
    repeatMode,
    playbackRate,
    autoPlay,
    
    // Debug state
    currentHowl,

    // Player configuration state
    playerMode,
    shufflePlay,
    loopPlay,
    autoPlayNext,
    setPlayerMode,
    toggleShufflePlay,
    toggleLoopPlay,
    toggleAutoPlayNext,

    // Howler.js specific state
    isBuffering,
    networkType,

    // Computed
    progress,
    currentVerseTiming,
    currentVerseNumber,
    totalVerses,
    isFirstVerse,
    isLastVerse,

    // Methods
    loadAudio,
    play,
    pause,
    togglePlay,
    seekTo,
    seekToProgress,
    goToVerse,
    previousVerse,
    nextVerse,
    setVolume,
    toggleMute,
    setPlaybackRate,
    formatTime,
    cleanup,
    clearError,
    updateMediaSessionMetadata,
    updateMediaMetadata: updateMediaSessionMetadata, // Alias for backward compatibility
    playNextSurah,
    playPreviousSurah,
    playRandomSurah,
    setAutoPlayMetadataCallback,

    // localStorage utilities
    clearPlayerState: localStorage.clearPlayerState,
    getRandomSurah: localStorage.getRandomSurah,
    updateCurrentTime: localStorage.updateCurrentTime,
    updateCurrentState: localStorage.updateCurrentState,

    // Utility functions
    selectRandomSurahFromList,

    // Error recovery functions
    getRecoveryStatus: () => sessionRecoveryService?.getRecoveryStats() || null,
    isRecoveryInProgress: () => sessionRecoveryService?.isRecoveryInProgress() || false,
    isFallbackModeActive: () => sessionRecoveryService?.isFallbackModeActive() || false,
    manualRecovery: async () => {
      if (sessionRecoveryService) {
        sessionRecoveryService.resetRecoveryState()
        return await handleMediaSessionError('session_lost', { source: 'manual_recovery' })
      }
      return false
    }
  }
}