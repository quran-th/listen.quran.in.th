import type { Surah } from '~/types/quran'
import { useLocalStorage } from '../../storage/useLocalStorage'
import { MediaSessionManager, type MediaSessionCallbacks } from '../media-session/MediaSessionManager'
import { PlaybackStateManager } from '../managers/PlaybackStateManager'
import { AndroidTrackTransitionManager } from '../managers/AndroidTrackTransitionManager'
import { SessionRecoveryService, type MediaSessionError } from '../recovery/SessionRecoveryService'

// Import utility functions
import { formatTime, selectRandomSurahFromList } from '../utils/audioUtils'

// Import extracted composables
import { usePlayerState } from './usePlayerState'
import { useAudioNavigation } from './useAudioNavigation'
import { useAutoNext } from './useAutoNext'

/**
 * Main Audio Player Composable
 *
 * Orchestration layer that composes extracted composables:
 * - usePlayerState: Reactive state management
 * - useAudioNavigation: Track and verse navigation
 * - useAutoNext: Auto-next and track transition logic
 *
 * This composable maintains the public API while delegating
 * implementation to specialized composables.
 */
export const useAudioPlayer = () => {
  const localStorage = useLocalStorage()

  // ============================================================================
  // STATE MANAGEMENT - Delegate to usePlayerState
  // ============================================================================

  const playerState = usePlayerState()

  // Extract state for easier access (maintaining exact same variable names)
  const {
    isPlaying, isLoading, currentTime, duration, volume, isMuted,
    currentSurah, currentReciter, currentVerse, audioFile, error,
    showTranslation, repeatMode, playbackRate, autoPlay, playerMode,
    shufflePlay, loopPlay, autoPlayNext,
    progress, currentVerseTiming, currentVerseNumber, totalVerses, isFirstVerse, isLastVerse,
    clearError, setPlayerMode, toggleShufflePlay, toggleLoopPlay, toggleAutoPlayNext
  } = playerState

  // ============================================================================
  // HOWLER STATE & MANAGERS - Keep in main composable for coordination
  // ============================================================================

  // Howler.js specific state
  const currentHowl = useState<any>('player-currentHowl', () => null)
  const soundId = useState<number | null>('player-soundId', () => null)
  const isBuffering = useState<boolean>('player-isBuffering', () => false)
  const networkType = useState<'cellular' | 'wifi' | 'unknown'>('player-networkType', () => 'unknown')
  const audioElement = useState<HTMLAudioElement | null>('player-audioElement', () => null)

  // Singleton flag to prevent multiple initializations
  const isInitialized = useState<boolean>('player-initialized', () => false)
  const instanceCount = useState<number>('player-instance-count', () => 0)

  // Manager instances (wrapped in refs for composable compatibility)
  let mediaSessionManager: MediaSessionManager | null = null
  let trackTransitionManager: AndroidTrackTransitionManager | null = null
  let playbackStateManager: PlaybackStateManager | null = null
  let sessionRecoveryService: SessionRecoveryService | null = null

  // Flag to track if auto-next is in progress
  let autoNextInProgress = false

  // Track last saved time to prevent excessive localStorage updates
  let lastSavedTime = 0

  // ============================================================================
  // CORE AUDIO ENGINE - Simplified implementations with Howler coordination
  // ============================================================================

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
          navigation.seekTo(details.seekTime)
        }
      },
      onSeekForward: async (details: MediaSessionActionDetails) => {
        const skipTime = details.seekOffset || 10
        const newTime = Math.min(duration.value, currentTime.value + skipTime)
        console.log('[MediaSession] Seek forward action triggered:', skipTime)
        navigation.seekTo(newTime)
      },
      onSeekBackward: async (details: MediaSessionActionDetails) => {
        const skipTime = details.seekOffset || 10
        const newTime = Math.max(0, currentTime.value - skipTime)
        console.log('[MediaSession] Seek backward action triggered:', skipTime)
        navigation.seekTo(newTime)
      }
    }

    mediaSessionManager = new MediaSessionManager(config, callbacks)
    return mediaSessionManager
  }

  // Simplified play function
  const play = async () => {
    if (!currentHowl.value) return

    try {
      isBuffering.value = true

      currentHowl.value.volume(volume.value / 100)
      currentHowl.value.rate(playbackRate.value)
      soundId.value = currentHowl.value.play() as number

      await new Promise(resolve => setTimeout(resolve, 50))

      if (!currentHowl.value.playing(soundId.value)) {
        console.warn('[HowlerPlayer] Audio play() called but not actually playing')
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

  const togglePlay = async () => {
    if (isPlaying.value) {
      pause()
    } else {
      await play()
    }
  }

  // Volume controls
  const setVolume = (newVolume: number) => {
    volume.value = Math.max(0, Math.min(100, newVolume))
    if (currentHowl.value) {
      currentHowl.value.volume(volume.value / 100)
    }
    localStorage.updateVolume(volume.value)
  }

  const toggleMute = () => {
    isMuted.value = !isMuted.value
    if (currentHowl.value) {
      currentHowl.value.mute(isMuted.value)
    }
  }

  const setPlaybackRate = (rate: number) => {
    playbackRate.value = Math.max(0.25, Math.min(2.0, rate))
    if (currentHowl.value) {
      currentHowl.value.rate(playbackRate.value)
    }
    localStorage.updatePlaybackRate(playbackRate.value)
  }

  // Simplified loadAudio - core Howler coordination only
  const loadAudio = async (surahId: number, reciterId: number) => {
    console.log(`[useAudioPlayer] Loading audio: Surah ${surahId}, Reciter ${reciterId}`)

    try {
      if (currentHowl.value) {
        currentHowl.value.unload()
        currentHowl.value = null
        soundId.value = null
      }

      isLoading.value = true
      error.value = null
      currentSurah.value = surahId
      currentReciter.value = reciterId
      currentTime.value = 0

      localStorage.updateSurah(surahId)
      localStorage.updateReciter(reciterId)

      // Load metadata
      const response = await $fetch<{ reciterId: string, surahs: Surah[], total: number }>(`/api/surahs/${reciterId}`)
      const surahData = response.surahs.find(s => s.id === surahId)

      if (surahData) {
        audioFile.value = {
          id: surahId,
          chapter_id: surahId,
          file_size: surahData.fileSize || 0,
          format: surahData.format || 'ogg',
          audio_url: `/api/audio/${reciterId.toString().padStart(3, '0')}/${surahId.toString().padStart(3, '0')}`,
          duration: surahData.duration || 0,
          verse_timings: []
        }
      }

      const audioUrl = `/api/audio/${reciterId.toString().padStart(3, '0')}/${surahId.toString().padStart(3, '0')}`

      // Create Howl instance with simplified event handlers
      const { Howl } = await import('howler')
      const howl = new Howl({
        src: [audioUrl],
        html5: true,
        preload: 'metadata',
        format: ['ogg'],
        onload: () => {
          duration.value = howl.duration()
          isLoading.value = false
          console.log('[useAudioPlayer] Audio loaded, duration:', duration.value)
        },
        onloaderror: async (id, loadError) => {
          console.error('[useAudioPlayer] Load error:', loadError)
          error.value = 'ไม่พบไฟล์เสียงสำหรับซูเราะฮฺนี้'
          isLoading.value = false
        },
        onplay: () => {
          isPlaying.value = true
          isBuffering.value = false

          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('playing')
            mediaSessionManager.startPositionUpdates(() => ({
              duration: duration.value,
              position: currentTime.value,
              playbackRate: playbackRate.value
            }))
          }
        },
        onpause: () => {
          isPlaying.value = false

          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('paused')
            mediaSessionManager.stopPositionUpdates()
          }

          if (currentSurah.value) {
            localStorage.updateCurrentState(currentSurah.value, currentTime.value)
          }
        },
        onend: async () => {
          isPlaying.value = false

          if (mediaSessionManager) {
            mediaSessionManager.updatePlaybackState('paused')
            mediaSessionManager.stopPositionUpdates()
          }

          await handleAudioEnd()
        },
        onplayerror: async (id, playError) => {
          console.error('[useAudioPlayer] Play error:', playError)
          error.value = 'เกิดข้อผิดพลาดในการเล่นเสียง'
          isPlaying.value = false
          isBuffering.value = false
        }
      })

      currentHowl.value = howl
      lastSavedTime = 0

      // Time tracking
      if (import.meta.client) {
        const updateTime = () => {
          if (currentHowl.value && isPlaying.value) {
            const seek = currentHowl.value.seek() as number
            if (typeof seek === 'number' && isFinite(seek)) {
              currentTime.value = seek

              const currentTenSecondMark = Math.floor(seek / 10) * 10
              if (currentTenSecondMark !== lastSavedTime && currentTenSecondMark % 10 === 0 && currentSurah.value) {
                lastSavedTime = currentTenSecondMark
                localStorage.updateCurrentState(currentSurah.value, seek)
              }
            }
          }

          if (currentHowl.value) {
            requestAnimationFrame(updateTime)
          }
        }
        requestAnimationFrame(updateTime)
      }

    } catch (err) {
      console.error('[useAudioPlayer] Error loading audio:', err)
      error.value = 'เกิดข้อผิดพลาดในการโหลดเสียง'
      isLoading.value = false
      currentSurah.value = null
      currentReciter.value = null
    }
  }

  const handleMediaSessionError = async (errorType: MediaSessionError['type'], context: Record<string, any> = {}) => {
    if (!sessionRecoveryService) return false

    console.log(`[useAudioPlayer] Handling media session error: ${errorType}`, context)

    const sessionFailed = sessionRecoveryService.detectSessionFailure()

    if (sessionFailed) {
      console.log('[useAudioPlayer] Session failure detected, attempting recovery')
      const recoverySuccess = await sessionRecoveryService.attemptRecovery()

      if (recoverySuccess) {
        console.log('[useAudioPlayer] Media session recovery successful')
        if (error.value?.includes('MediaSession')) {
          error.value = null
        }
        return true
      } else {
        console.error('[useAudioPlayer] Media session recovery failed')
        error.value = 'การเชื่อมต่อระบบเสียงมีปัญหา กรุณาลองใหม่หรือรีเฟรชหน้าเว็บ'
        return false
      }
    }

    return true
  }

  const navigation = useAudioNavigation(
    currentHowl, currentTime, duration, audioFile,
    currentSurah, currentReciter, currentVerse, loadAudio
  )

  const {
    seekTo, seekToProgress, goToVerse, previousVerse, nextVerse,
    playNextSurah, playPreviousSurah, playRandomSurah
  } = navigation

  const autoNext = useAutoNext(
    playerMode, currentSurah, currentReciter, isInitialized, instanceCount,
    { value: trackTransitionManager },
    { value: mediaSessionManager },
    { value: playbackStateManager },
    { value: sessionRecoveryService },
    initializeMediaSessionManager,
    handleMediaSessionError,
    loadAudio,
    play,
    playRandomSurah
  )

  const {
    handleAudioEnd, handleBackgroundNext, setAutoPlayMetadataCallback
  } = autoNext

  // Fallback for handleBackgroundPrevious if not in autoNext
  const handleBackgroundPrevious = async () => {
    console.log('[useAudioPlayer] Previous track triggered')
    await playPreviousSurah()
  }

  // MEDIA SESSION INITIALIZATION
  const initMediaSession = async () => {
    if (!import.meta.client) return

    try {
      const manager = initializeMediaSessionManager()
      if (manager) {
        await manager.initialize()
        console.log('[useAudioPlayer] MediaSessionManager initialized')

        playbackStateManager = new PlaybackStateManager(manager)

        const androidConfig = AndroidTrackTransitionManager.createAndroidConfiguration()
        trackTransitionManager = new AndroidTrackTransitionManager(
          manager,
          playbackStateManager,
          androidConfig
        )

        sessionRecoveryService = new SessionRecoveryService(manager, {
          maxRecoveryAttempts: 3,
          recoveryTimeoutMs: 5000,
          healthCheckIntervalMs: 15000,
          enableFallbackMode: true
        })

        console.log('[useAudioPlayer] Managers initialized')
      }
    } catch (error) {
      console.error('[useAudioPlayer] Failed to initialize MediaSession:', error)
    }
  }

  const updateMediaSessionMetadata = (surahName: string, reciterName: string) => {
    if (!mediaSessionManager) return

    mediaSessionManager.updateMetadata({
      title: surahName,
      artist: reciterName,
      album: 'อัลกุรอาน - Al-Quran',
      artwork: [
        { src: '/cover.jpg', sizes: '512x512', type: 'image/jpeg' },
        { src: '/favicon.ico', sizes: '48x48', type: 'image/x-icon' }
      ]
    })

    mediaSessionManager.updatePlaybackState(isPlaying.value ? 'playing' : 'paused')
  }

  const setupVisibilityHandling = () => {
    if (!import.meta.client) return

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isPlaying.value && mediaSessionManager) {
        console.log('[useAudioPlayer] Page visible, ensuring MediaSession active')
        mediaSessionManager.updatePlaybackState('playing')
      }
    })
  }

  let healthCheckInterval: ReturnType<typeof setInterval> | null = null

  const startMediaSessionHealthCheck = () => {
    if (!sessionRecoveryService || !import.meta.client) return null

    const interval = setInterval(async () => {
      if (!sessionRecoveryService) {
        clearInterval(interval)
        return
      }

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
    }, 15000)

    return interval
  }

  const cleanup = () => {
    if (healthCheckInterval) {
      clearInterval(healthCheckInterval)
      healthCheckInterval = null
    }

    if (currentHowl.value) {
      currentHowl.value.unload()
      currentHowl.value = null
      soundId.value = null
    }

    if (trackTransitionManager) {
      trackTransitionManager.cleanup()
      trackTransitionManager = null
    }

    if (playbackStateManager) {
      playbackStateManager.cleanup()
      playbackStateManager = null
    }

    if (sessionRecoveryService) {
      sessionRecoveryService.resetRecoveryState()
      sessionRecoveryService = null
    }

    if (mediaSessionManager) {
      mediaSessionManager.cleanup()
      mediaSessionManager = null
    }

    console.log('[useAudioPlayer] Cleanup complete')
  }

  // LIFECYCLE HOOKS
  onMounted(async () => {
    if (import.meta.client) {
      instanceCount.value++
      console.log(`[useAudioPlayer] Instance mounted, count: ${instanceCount.value}`)

      if (!isInitialized.value) {
        console.log('[useAudioPlayer] Initializing for the first time')
        isInitialized.value = true

        await initMediaSession()
        setupVisibilityHandling()
        healthCheckInterval = startMediaSessionHealthCheck()
      }
    }
  })

  onUnmounted(() => {
    if (import.meta.client) {
      instanceCount.value--
      console.log(`[useAudioPlayer] Instance unmounted, count: ${instanceCount.value}`)

      if (instanceCount.value <= 0) {
        const howlPlaying = currentHowl.value ? currentHowl.value.playing() : false

        if (isPlaying.value || isLoading.value || howlPlaying || autoNextInProgress) {
          console.log('[useAudioPlayer] Audio active, deferring cleanup')
          instanceCount.value = 1
        } else {
          console.log('[useAudioPlayer] Performing cleanup')
          cleanup()
          isInitialized.value = false
          instanceCount.value = 0
        }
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
