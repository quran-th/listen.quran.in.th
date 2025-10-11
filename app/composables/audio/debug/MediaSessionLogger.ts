/**
 * MediaSessionLogger - Structured logging system for media session operations
 * 
 * Provides comprehensive logging with timestamps, categories, and platform information
 * following requirements 5.1 and 5.2 for debugging and monitoring media session behavior.
 */

export interface MediaSessionLog {
  timestamp: number
  level: 'debug' | 'info' | 'warn' | 'error'
  category: 'state' | 'transition' | 'error' | 'recovery' | 'performance' | 'initialization' | 'action'
  message: string
  context: Record<string, any>
  platform: string
  androidVersion?: number
  deviceManufacturer?: string
  sessionId: string
}

export interface PlatformInfo {
  platform: string
  androidVersion?: number
  deviceManufacturer?: string
  userAgent: string
  supportsMediaSession: boolean
  supportsWebLocks: boolean
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogCategory = 'state' | 'transition' | 'error' | 'recovery' | 'performance' | 'initialization' | 'action'

export class MediaSessionLogger {
  private logs: MediaSessionLog[] = []
  private maxLogs = 1000
  private currentLogLevel: LogLevel = 'info'
  private platformInfo: PlatformInfo
  private sessionId: string
  private logListeners: ((log: MediaSessionLog) => void)[] = []

  constructor(logLevel: LogLevel = 'info') {
    this.currentLogLevel = logLevel
    this.sessionId = this.generateSessionId()
    this.platformInfo = this.detectPlatformInfo()
    
    this.log('info', 'initialization', 'MediaSessionLogger initialized', {
      logLevel,
      sessionId: this.sessionId,
      platformInfo: this.platformInfo
    })
  }

  /**
   * Set the minimum log level to capture
   */
  setLogLevel(level: LogLevel): void {
    this.currentLogLevel = level
    this.log('info', 'initialization', `Log level changed to ${level}`)
  }

  /**
   * Add a listener for new log entries (useful for real-time monitoring)
   */
  addLogListener(listener: (log: MediaSessionLog) => void): void {
    this.logListeners.push(listener)
  }

  /**
   * Remove a log listener
   */
  removeLogListener(listener: (log: MediaSessionLog) => void): void {
    const index = this.logListeners.indexOf(listener)
    if (index > -1) {
      this.logListeners.splice(index, 1)
    }
  }

  /**
   * Main logging method
   */
  log(level: LogLevel, category: LogCategory, message: string, context: Record<string, any> = {}): void {
    if (!this.shouldLog(level)) {
      return
    }

    const logEntry: MediaSessionLog = {
      timestamp: Date.now(),
      level,
      category,
      message,
      context: { ...context },
      platform: this.platformInfo.platform,
      androidVersion: this.platformInfo.androidVersion,
      deviceManufacturer: this.platformInfo.deviceManufacturer,
      sessionId: this.sessionId
    }

    this.addLogEntry(logEntry)
    this.notifyListeners(logEntry)
    this.outputToConsole(logEntry)
  }

  /**
   * Convenience methods for different log levels
   */
  debug(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('debug', category, message, context)
  }

  info(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('info', category, message, context)
  }

  warn(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('warn', category, message, context)
  }

  error(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('error', category, message, context)
  }

  /**
   * Get logs with optional filtering
   */
  getLogs(options: {
    level?: LogLevel
    category?: LogCategory
    since?: number
    limit?: number
  } = {}): MediaSessionLog[] {
    let filteredLogs = [...this.logs]

    if (options.level) {
      const levelPriority = this.getLevelPriority(options.level)
      filteredLogs = filteredLogs.filter(log => 
        this.getLevelPriority(log.level) >= levelPriority
      )
    }

    if (options.category) {
      filteredLogs = filteredLogs.filter(log => log.category === options.category)
    }

    if (options.since) {
      filteredLogs = filteredLogs.filter(log => log.timestamp >= options.since!)
    }

    if (options.limit) {
      filteredLogs = filteredLogs.slice(-options.limit)
    }

    return filteredLogs
  }

  /**
   * Get recent errors for debugging
   */
  getRecentErrors(limit = 10): MediaSessionLog[] {
    return this.getLogs({ level: 'error', limit })
  }

  /**
   * Get logs for a specific category
   */
  getLogsByCategory(category: LogCategory, limit?: number): MediaSessionLog[] {
    return this.getLogs({ category, limit })
  }

  /**
   * Clear all logs
   */
  clearLogs(): void {
    this.logs = []
    this.log('info', 'initialization', 'Logs cleared')
  }

  /**
   * Export logs as JSON string
   */
  exportLogs(): string {
    return JSON.stringify({
      sessionId: this.sessionId,
      platformInfo: this.platformInfo,
      exportTime: Date.now(),
      logs: this.logs
    }, null, 2)
  }

  /**
   * Get platform information
   */
  getPlatformInfo(): PlatformInfo {
    return { ...this.platformInfo }
  }

  /**
   * Get current session ID
   */
  getSessionId(): string {
    return this.sessionId
  }

  private shouldLog(level: LogLevel): boolean {
    const currentPriority = this.getLevelPriority(this.currentLogLevel)
    const logPriority = this.getLevelPriority(level)
    return logPriority >= currentPriority
  }

  private getLevelPriority(level: LogLevel): number {
    const priorities = { debug: 0, info: 1, warn: 2, error: 3 }
    return priorities[level]
  }

  private addLogEntry(logEntry: MediaSessionLog): void {
    this.logs.push(logEntry)
    
    // Maintain max logs limit
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs)
    }
  }

  private notifyListeners(logEntry: MediaSessionLog): void {
    this.logListeners.forEach(listener => {
      try {
        listener(logEntry)
      } catch (error) {
        console.error('Error in log listener:', error)
      }
    })
  }

  private outputToConsole(logEntry: MediaSessionLog): void {
    const timestamp = new Date(logEntry.timestamp).toISOString()
    const prefix = `[${timestamp}] [${logEntry.level.toUpperCase()}] [${logEntry.category}]`
    const message = `${prefix} ${logEntry.message}`
    
    const contextStr = Object.keys(logEntry.context).length > 0 
      ? `\nContext: ${JSON.stringify(logEntry.context, null, 2)}`
      : ''

    switch (logEntry.level) {
      case 'debug':
        console.debug(message + contextStr)
        break
      case 'info':
        console.info(message + contextStr)
        break
      case 'warn':
        console.warn(message + contextStr)
        break
      case 'error':
        console.error(message + contextStr)
        break
    }
  }

  private generateSessionId(): string {
    return `ms_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private detectPlatformInfo(): PlatformInfo {
    // Check if we're on the client side
    if (typeof navigator === 'undefined') {
      return {
        platform: 'server',
        androidVersion: undefined,
        deviceManufacturer: 'unknown',
        userAgent: 'server-side-rendering',
        supportsMediaSession: false,
        supportsWebLocks: false
      }
    }

    const userAgent = navigator.userAgent
    const platform = this.detectPlatform(userAgent)
    
    return {
      platform,
      androidVersion: this.detectAndroidVersion(userAgent),
      deviceManufacturer: this.detectDeviceManufacturer(userAgent),
      userAgent,
      supportsMediaSession: 'mediaSession' in navigator,
      supportsWebLocks: 'locks' in navigator
    }
  }

  private detectPlatform(userAgent: string): string {
    if (/Android/i.test(userAgent)) return 'android'
    if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
    if (/Windows/i.test(userAgent)) return 'windows'
    if (/Mac/i.test(userAgent)) return 'macos'
    if (/Linux/i.test(userAgent)) return 'linux'
    return 'unknown'
  }

  private detectAndroidVersion(userAgent: string): number | undefined {
    const match = userAgent.match(/Android (\d+(?:\.\d+)?)/i)
    return match && match[1] ? parseFloat(match[1]) : undefined
  }

  private detectDeviceManufacturer(userAgent: string): string | undefined {
    // Common Android manufacturer patterns
    const manufacturers = [
      { pattern: /Samsung/i, name: 'Samsung' },
      { pattern: /Xiaomi|Mi |Redmi/i, name: 'Xiaomi' },
      { pattern: /Huawei|Honor/i, name: 'Huawei' },
      { pattern: /OnePlus/i, name: 'OnePlus' },
      { pattern: /Oppo/i, name: 'Oppo' },
      { pattern: /Vivo/i, name: 'Vivo' },
      { pattern: /LG/i, name: 'LG' },
      { pattern: /Sony/i, name: 'Sony' },
      { pattern: /Motorola|Moto/i, name: 'Motorola' },
      { pattern: /Google|Pixel/i, name: 'Google' }
    ]

    for (const manufacturer of manufacturers) {
      if (manufacturer.pattern.test(userAgent)) {
        return manufacturer.name
      }
    }

    return undefined
  }
}

// Singleton instance for global use
let globalLogger: MediaSessionLogger | null = null

/**
 * Get or create the global MediaSessionLogger instance
 */
export function getMediaSessionLogger(logLevel?: LogLevel): MediaSessionLogger {
  if (!globalLogger) {
    globalLogger = new MediaSessionLogger(logLevel)
  }
  return globalLogger
}

/**
 * Convenience function for quick logging
 */
export function logMediaSession(
  level: LogLevel, 
  category: LogCategory, 
  message: string, 
  context?: Record<string, any>
): void {
  getMediaSessionLogger().log(level, category, message, context)
}