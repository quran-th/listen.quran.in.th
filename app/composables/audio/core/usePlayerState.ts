/**
 * Player State Composable
 * 
 * Manages all reactive state for the audio player:
 * - Core playback state
 * - Audio metadata
 * - Player configuration
 * - Computed properties
 */

import type { VerseTiming, AudioFile } from '~/types/quran'
import { useLocalStorage } from '../../storage/useLocalStorage'

export interface PlayerStateReturn {
  // Core playback state
  isPlaying: Ref<boolean>
  isLoading: Ref<boolean>
  currentTime: Ref<number>
  duration: Ref<number>
  volume: Ref<number>
  isMuted: Ref<boolean>
  
  // Audio metadata
  currentSurah: Ref<number | null>
  currentReciter: Ref<number | null>
  currentVerse: Ref<number>
  audioFile: Ref<AudioFile | null>
  error: Ref<string | null>
  
  // Player configuration
  showTranslation: Ref<boolean>
  repeatMode: Ref<'none' | 'one' | 'all'>
  playbackRate: Ref<number>
  autoPlay: Ref<boolean>
  playerMode: Ref<'autoNext' | 'shuffle' | 'loop' | 'none'>
  shufflePlay: Ref<boolean>
  loopPlay: Ref<boolean>
  autoPlayNext: Ref<boolean>
  
  // Computed properties
  progress: ComputedRef<number>
  currentVerseTiming: ComputedRef<VerseTiming | null>
  currentVerseNumber: ComputedRef<number>
  totalVerses: ComputedRef<number>
  isFirstVerse: ComputedRef<boolean>
  isLastVerse: ComputedRef<boolean>
  
  // State management methods
  clearError: () => void
  setPlayerMode: (mode: 'autoNext' | 'shuffle' | 'loop' | 'none') => void
  toggleShufflePlay: () => void
  toggleLoopPlay: () => void
  toggleAutoPlayNext: () => void
}

export const usePlayerState = () => {
  const localStorage = useLocalStorage()
  
  // Load initial state from localStorage or set defaults
  const initialState = localStorage.loadPlayerState()

  // Core playback state
  const isPlaying = useState<boolean>('player-isPlaying', () => false)
  const isLoading = useState<boolean>('player-isLoading', () => false)
  const currentTime = useState<number>('player-currentTime', () => initialState.currentTime)
  const duration = useState<number>('player-duration', () => 0)
  const volume = useState<number>('player-volume', () => initialState.volume)
  const isMuted = useState<boolean>('player-isMuted', () => false)

  // Audio metadata
  const currentSurah = useState<number | null>('player-currentSurah', () => initialState.currentSurah)
  const currentReciter = useState<number | null>('player-currentReciter', () => initialState.currentReciter)
  const currentVerse = useState<number>('player-currentVerse', () => 1)
  const audioFile = useState<AudioFile | null>('player-audioFile', () => null)
  const error = useState<string | null>('player-error', () => null)

  // Player configuration
  const showTranslation = useState<boolean>('player-showTranslation', () => initialState.showTranslation)
  const repeatMode = useState<'none' | 'one' | 'all'>('player-repeatMode', () => 'none')
  const playbackRate = useState<number>('player-playbackRate', () => initialState.playbackRate)
  const autoPlay = useState<boolean>('player-autoPlay', () => true)

  // Player mode state (unified approach)
  const playerMode = useState<'autoNext' | 'shuffle' | 'loop' | 'none'>('player-mode', () => initialState.playerMode || 'none')
  const shufflePlay = useState<boolean>('player-shufflePlay', () => initialState.playerMode === 'shuffle')
  const loopPlay = useState<boolean>('player-loopPlay', () => initialState.playerMode === 'loop')
  const autoPlayNext = useState<boolean>('player-autoPlayNext', () => initialState.playerMode === 'autoNext')

  // Computed properties
  const progress = computed(() => {
    if (duration.value === 0) return 0
    return (currentTime.value / duration.value) * 100
  })

  const currentVerseTiming = computed((): VerseTiming | null => {
    if (!audioFile.value?.verse_timings) return null

    const timings = audioFile.value.verse_timings
    const currentTimeMs = currentTime.value * 1000

    // Find the verse that contains the current time
    for (let i = 0; i < timings.length; i++) {
      const timing = timings[i]
      if (!timing) continue

      const nextTiming = timings[i + 1]

      if (currentTimeMs >= timing.timestamp_from) {
        // If this is the last verse, or current time is before next verse
        if (!nextTiming || currentTimeMs < nextTiming.timestamp_from) {
          return timing
        }
      }
    }

    return null
  })

  const currentVerseNumber = computed(() => {
    const timing = currentVerseTiming.value
    if (!timing || !timing.verse_key) return 1

    // Extract verse number from verse_key (format: "chapter:verse")
    const parts = timing.verse_key.split(':')
    return parseInt(parts[1] || '1') || 1
  })

  const totalVerses = computed(() => {
    if (!audioFile.value?.verse_timings) return 0
    return audioFile.value.verse_timings.length
  })

  const isFirstVerse = computed(() => currentVerseNumber.value === 1)

  const isLastVerse = computed(() => {
    if (!audioFile.value?.verse_timings) return false
    return currentVerseNumber.value === totalVerses.value
  })

  // State management methods
  const clearError = () => {
    error.value = null
  }

  const setPlayerMode = (mode: 'autoNext' | 'shuffle' | 'loop' | 'none') => {
    playerMode.value = mode
    
    // Update individual flags for backward compatibility
    shufflePlay.value = mode === 'shuffle'
    loopPlay.value = mode === 'loop'
    autoPlayNext.value = mode === 'autoNext'
    
    // Save to localStorage
    localStorage.updatePlayerMode(mode)
  }

  const toggleShufflePlay = () => {
    const newMode = playerMode.value === 'shuffle' ? 'none' : 'shuffle'
    setPlayerMode(newMode)
  }

  const toggleLoopPlay = () => {
    const newMode = playerMode.value === 'loop' ? 'none' : 'loop'
    setPlayerMode(newMode)
  }

  const toggleAutoPlayNext = () => {
    const newMode = playerMode.value === 'autoNext' ? 'none' : 'autoNext'
    setPlayerMode(newMode)
  }

  return {
    // Core playback state
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    isMuted,
    
    // Audio metadata
    currentSurah,
    currentReciter,
    currentVerse,
    audioFile,
    error,
    
    // Player configuration
    showTranslation,
    repeatMode,
    playbackRate,
    autoPlay,
    playerMode,
    shufflePlay,
    loopPlay,
    autoPlayNext,
    
    // Computed properties
    progress,
    currentVerseTiming,
    currentVerseNumber,
    totalVerses,
    isFirstVerse,
    isLastVerse,
    
    // State management methods
    clearError,
    setPlayerMode,
    toggleShufflePlay,
    toggleLoopPlay,
    toggleAutoPlayNext
  }
}