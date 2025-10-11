/**
 * Audio Engine Composable
 * 
 * Handles core Howler.js operations:
 * - Audio loading, playing, pausing
 * - Volume, playback rate controls
 * - Audio event handlers
 * - Wake lock management
 */

import { Howl } from 'howler'
import type { VerseTiming, AudioFile, Surah } from '~/types/quran'
import { useLocalStorage } from '../../storage/useLocalStorage'

export interface AudioEngineState {
  currentHowl: Ref<Howl | null>
  soundId: Ref<number | null>
  isBuffering: Ref<boolean>
  networkType: Ref<'cellular' | 'wifi' | 'unknown'>
  audioElement: Ref<HTMLAudioElement | null>
}

export interface AudioEngineActions {
  loadAudio: (surah: Surah, reciterId: number) => Promise<void>
  play: () => Promise<void>
  pause: () => void
  togglePlay: () => Promise<void>
  seekTo: (time: number) => void
  seekToProgress: (progress: number) => void
  setVolume: (newVolume: number) => void
  toggleMute: () => void
  setPlaybackRate: (rate: number) => void
  formatTime: (seconds: number) => string
  clearError: () => void
}

export interface WakeLockActions {
  acquireWakeLock: () => Promise<void>
  releaseWakeLock: () => void
}

export const useAudioEngine = () => {
  const localStorage = useLocalStorage()

  // Core Howler state
  const currentHowl = useState<Howl | null>('player-currentHowl', () => null)
  const soundId = useState<number | null>('player-soundId', () => null)
  const isBuffering = useState<boolean>('player-isBuffering', () => false)
  const networkType = useState<'cellular' | 'wifi' | 'unknown'>('player-networkType', () => 'unknown')
  const audioElement = useState<HTMLAudioElement | null>('player-audioElement', () => null)

  // Wake Lock Management
  let wakeLock: WakeLockSentinel | null = null

  const acquireWakeLock = async () => {
    if (!import.meta.client || !('wakeLock' in navigator)) return

    try {
      wakeLock = await navigator.wakeLock.request('screen')
      console.log('[WakeLock] Acquired')
      
      wakeLock.addEventListener('release', () => {
        console.log('[WakeLock] Released by browser')
      })
    } catch (error) {
      console.warn('[WakeLock] Failed to acquire:', error)
    }
  }

  const releaseWakeLock = () => {
    if (wakeLock) {
      wakeLock.release()
      wakeLock = null
      console.log('[WakeLock] Released programmatically')
    }
  }

  // Network Detection
  const detectNetworkType = () => {
    if (!import.meta.client) return 'unknown'
    
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection
    if (!connection) return 'unknown'
    
    const effectiveType = connection.effectiveType
    if (effectiveType === '4g' || effectiveType === '3g') {
      return connection.type === 'wifi' ? 'wifi' : 'cellular'
    }
    
    return 'unknown'
  }

  // Format time utility
  const formatTime = (seconds: number): string => {
    if (!isFinite(seconds) || seconds < 0) return '0:00'
    
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = Math.floor(seconds % 60)
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  // Initialize network detection
  if (import.meta.client) {
    networkType.value = detectNetworkType()
    
    const connection = (navigator as any).connection
    if (connection) {
      connection.addEventListener('change', () => {
        networkType.value = detectNetworkType()
      })
    }
  }

  return {
    // State
    currentHowl,
    soundId,
    isBuffering,
    networkType,
    audioElement,

    // Wake Lock Actions
    acquireWakeLock,
    releaseWakeLock,

    // Utilities
    formatTime,
    detectNetworkType
  }
}