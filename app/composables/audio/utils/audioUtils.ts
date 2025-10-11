/**
 * Audio Utility Functions
 * 
 * Pure utility functions extracted from useAudioPlayer
 * for better organization and testability
 */

// Format time utility
export const formatTime = (seconds: number): string => {
  if (!isFinite(seconds) || seconds < 0) return '0:00'
  
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}

// Network Detection
export const detectNetworkType = (): 'cellular' | 'wifi' | 'unknown' => {
  if (!import.meta.client) return 'unknown'
  
  const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection
  if (!connection) return 'unknown'
  
  const effectiveType = connection.effectiveType
  if (effectiveType === '4g' || effectiveType === '3g') {
    return connection.type === 'wifi' ? 'wifi' : 'cellular'
  }
  
  return 'unknown'
}

// Get audio URL for both environments
export const getAudioUrl = async (surahId: number, reciterId: number): Promise<string> => {
  const paddedReciterId = reciterId.toString().padStart(3, '0')
  const paddedSurahId = surahId.toString().padStart(3, '0')

  return `/api/audio/${paddedReciterId}/${paddedSurahId}`
}

// Random surah selection utility (supports both array formats)
export const selectRandomSurahFromList = (surahs: readonly { readonly id: number }[] | number[], currentSurah?: number | null): number => {
  if (!surahs.length) {
    // Fallback to any random surah (1-114)
    return Math.floor(Math.random() * 114) + 1
  }

  // Handle both object array and number array formats
  const surahIds: number[] = Array.isArray(surahs) && surahs.length > 0 && typeof surahs[0] === 'object'
    ? (surahs as readonly { readonly id: number }[]).map(s => s.id)
    : (surahs as unknown as number[])

  // Filter out current surah to avoid repeating
  const filteredSurahs = currentSurah
    ? surahIds.filter(id => id !== currentSurah)
    : surahIds

  const availableSurahs = filteredSurahs.length > 0 ? filteredSurahs : surahIds
  const randomIndex = Math.floor(Math.random() * availableSurahs.length)
  const selectedId = availableSurahs[randomIndex] || 1

  console.log(`🎲 Selected random surah: ${selectedId} from ${availableSurahs.length} available surahs`)
  return selectedId
}