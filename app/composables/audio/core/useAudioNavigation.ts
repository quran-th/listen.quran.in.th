/**
 * Audio Navigation Composable
 * 
 * Handles track and verse navigation:
 * - Seek operations
 * - Verse navigation
 * - Track transitions
 */

import type { VerseTiming, AudioFile } from '~/types/quran'
import { useLocalStorage } from '../../storage/useLocalStorage'

export interface AudioNavigationReturn {
  seekTo: (time: number) => void
  seekToProgress: (progress: number) => void
  goToVerse: (verseNumber: number) => void
  previousVerse: () => void
  nextVerse: () => void
  playNextSurah: () => Promise<void>
  playPreviousSurah: () => Promise<void>
  playRandomSurah: () => Promise<void>
  selectRandomSurahFromList: (availableSurahs: number[]) => number
}

export const useAudioNavigation = (
  // Dependencies from other composables
  currentHowl: Ref<any>,
  currentTime: Ref<number>,
  duration: Ref<number>,
  audioFile: Ref<AudioFile | null>,
  currentSurah: Ref<number | null>,
  currentReciter: Ref<number | null>,
  currentVerse: Ref<number>,
  loadAudio: (surahId: number, reciterId: number) => Promise<void>
) => {
  const localStorage = useLocalStorage()

  // Seek to specific time
  const seekTo = (time: number) => {
    if (!currentHowl.value) return

    const clampedTime = Math.max(0, Math.min(time, duration.value))
    currentHowl.value.seek(clampedTime)
    currentTime.value = clampedTime

    // Save current time to localStorage
    if (currentSurah.value) {
      localStorage.updateCurrentTime(clampedTime)
    }
  }

  // Seek to progress percentage (0-100)
  const seekToProgress = (progress: number) => {
    if (!currentHowl.value || duration.value === 0) return

    const clampedProgress = Math.max(0, Math.min(progress, 100))
    const time = (clampedProgress / 100) * duration.value
    seekTo(time)
  }

  // Navigate to specific verse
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

  // Navigate to previous verse (or seek back 10 seconds)
  const previousVerse = () => {
    const newTime = Math.max(0, currentTime.value - 10)
    seekTo(newTime)
  }

  // Navigate to next verse (or seek forward 10 seconds)
  const nextVerse = () => {
    const newTime = Math.min(duration.value, currentTime.value + 10)
    seekTo(newTime)
  }

  // Play next surah in sequence
  const playNextSurah = async () => {
    if (!currentSurah.value || !currentReciter.value) return

    const nextSurahId = currentSurah.value === 114 ? 1 : currentSurah.value + 1
    await loadAudio(nextSurahId, currentReciter.value)
  }

  // Play previous surah in sequence
  const playPreviousSurah = async () => {
    if (!currentSurah.value || !currentReciter.value) return

    const prevSurahId = currentSurah.value === 1 ? 114 : currentSurah.value - 1
    await loadAudio(prevSurahId, currentReciter.value)
  }

  // Select random surah from available list
  const selectRandomSurahFromList = (availableSurahs: number[]): number => {
    if (availableSurahs.length === 0) {
      // Fallback to any random surah (1-114)
      return Math.floor(Math.random() * 114) + 1
    }

    // Filter out current surah to avoid repeating
    const filteredSurahs = currentSurah.value 
      ? availableSurahs.filter(id => id !== currentSurah.value)
      : availableSurahs

    const surahs = filteredSurahs.length > 0 ? filteredSurahs : availableSurahs
    const randomIndex = Math.floor(Math.random() * surahs.length)
    return surahs[randomIndex] || 1
  }

  // Play random surah
  const playRandomSurah = async () => {
    console.log('[AudioNavigation] playRandomSurah called')
    if (!currentReciter.value) {
      console.warn('[AudioNavigation] No reciter selected for random play')
      return
    }

    try {
      // Get random surah using localStorage utility
      const randomSurah = localStorage.getRandomSurah()
      console.log('[AudioNavigation] Selected random surah:', randomSurah)
      
      await loadAudio(randomSurah, currentReciter.value)
    } catch (error) {
      console.error('[AudioNavigation] Error playing random surah:', error)
    }
  }

  return {
    seekTo,
    seekToProgress,
    goToVerse,
    previousVerse,
    nextVerse,
    playNextSurah,
    playPreviousSurah,
    playRandomSurah,
    selectRandomSurahFromList
  }
}