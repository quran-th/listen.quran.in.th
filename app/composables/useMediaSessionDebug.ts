/**
 * useMediaSessionDebug - Composable for easy debug mode integration
 * 
 * Provides a simple interface for components to enable/disable debug mode
 * and access debug functionality throughout the application.
 */

import { ref, computed } from 'vue'
import { getMediaSessionDebugger } from './MediaSessionDebugger'
import { getMediaSessionLogger } from './MediaSessionLogger'
import { getMediaSessionMetrics } from './MediaSessionMetrics'

const debuggerInstance = getMediaSessionDebugger()
const logger = getMediaSessionLogger()
const metrics = getMediaSessionMetrics()

// Global debug mode state
const isGlobalDebugEnabled = ref(false)

// Keyboard shortcut listener
let keyboardListenerAdded = false

export function useMediaSessionDebug() {
  // Add keyboard shortcut listener (Ctrl+Shift+D or Cmd+Shift+D)
  if (!keyboardListenerAdded) {
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'D') {
        event.preventDefault()
        toggleDebugMode()
      }
    })
    keyboardListenerAdded = true
  }

  const isDebugMode = computed(() => debuggerInstance.isDebugModeEnabled())
  const debugData = debuggerInstance.getDebugData()

  function enableDebugMode() {
    debuggerInstance.enableDebugMode()
    isGlobalDebugEnabled.value = true
    logger.info('initialization', 'Debug mode enabled via composable')
  }

  function disableDebugMode() {
    debuggerInstance.disableDebugMode()
    isGlobalDebugEnabled.value = false
    logger.info('initialization', 'Debug mode disabled via composable')
  }

  function toggleDebugMode() {
    if (isDebugMode.value) {
      disableDebugMode()
    } else {
      enableDebugMode()
    }
  }

  function runQuickDiagnostics() {
    return debuggerInstance.runDiagnostics()
  }

  function exportDebugData() {
    return debuggerInstance.exportDebugInfo()
  }

  function getSessionHealth() {
    return debuggerInstance.getSessionHealth()
  }

  // Convenience methods for logging
  function logDebug(category: string, message: string, context?: Record<string, any>) {
    logger.debug(category as any, message, context)
  }

  function logInfo(category: string, message: string, context?: Record<string, any>) {
    logger.info(category as any, message, context)
  }

  function logWarn(category: string, message: string, context?: Record<string, any>) {
    logger.warn(category as any, message, context)
  }

  function logError(category: string, message: string, context?: Record<string, any>) {
    logger.error(category as any, message, context)
  }

  // Convenience methods for metrics
  function startTrackingTransition(type: string, lockScreenActive = false) {
    return metrics.startTrackTransition(type as any, lockScreenActive)
  }

  function completeTrackingTransition(id: string, success: boolean, error?: string) {
    metrics.completeTrackTransition(id, success, error, error)
  }

  function startTrackingRecovery(errorType: string, strategy: string, attempt = 1) {
    return metrics.startRecovery(errorType, strategy, attempt)
  }

  function completeTrackingRecovery(id: string, success: boolean) {
    metrics.completeRecovery(id, success)
  }

  function getPerformanceStats() {
    return metrics.getPerformanceStats()
  }

  // Test utilities
  function testMediaSessionFunction(functionName: string, ...args: any[]) {
    return debuggerInstance.testMediaSessionFunction(functionName, ...args)
  }

  function simulateError(errorType: string, message: string) {
    logger.error('error', `Simulated error: ${message}`, {
      errorType,
      simulated: true,
      timestamp: Date.now()
    })
  }

  function simulateRecovery(errorType: string, strategy: string) {
    const recoveryId = startTrackingRecovery(errorType, strategy)
    
    // Simulate recovery process
    setTimeout(() => {
      const success = Math.random() > 0.3 // 70% success rate
      completeTrackingRecovery(recoveryId, success)
      
      if (success) {
        logInfo('recovery', `Simulated recovery successful`, {
          errorType,
          strategy,
          recoveryId
        })
      } else {
        logError('recovery', `Simulated recovery failed`, {
          errorType,
          strategy,
          recoveryId
        })
      }
    }, Math.random() * 2000 + 500) // 500-2500ms delay
    
    return recoveryId
  }

  return {
    // State
    isDebugMode,
    debugData,
    isGlobalDebugEnabled,

    // Debug mode controls
    enableDebugMode,
    disableDebugMode,
    toggleDebugMode,

    // Diagnostics and health
    runQuickDiagnostics,
    exportDebugData,
    getSessionHealth,

    // Logging utilities
    logDebug,
    logInfo,
    logWarn,
    logError,

    // Metrics utilities
    startTrackingTransition,
    completeTrackingTransition,
    startTrackingRecovery,
    completeTrackingRecovery,
    getPerformanceStats,

    // Testing utilities
    testMediaSessionFunction,
    simulateError,
    simulateRecovery,

    // Direct access to services
    logger,
    metrics,
    debugger: debuggerInstance
  }
}

// Global debug utilities for console access
if (typeof window !== 'undefined') {
  (window as any).mediaSessionDebug = {
    enable: () => getMediaSessionDebugger().enableDebugMode(),
    disable: () => getMediaSessionDebugger().disableDebugMode(),
    toggle: () => getMediaSessionDebugger().toggleDebugMode(),
    export: () => getMediaSessionDebugger().exportDebugInfo(),
    diagnostics: () => getMediaSessionDebugger().runDiagnostics(),
    health: () => getMediaSessionDebugger().getSessionHealth(),
    logger: getMediaSessionLogger(),
    metrics: getMediaSessionMetrics()
  }
}