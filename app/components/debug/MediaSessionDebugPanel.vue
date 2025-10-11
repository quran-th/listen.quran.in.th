<template>
  <div v-if="isDebugMode" class="media-session-debug-panel">
    <div class="debug-header">
      <h3>Media Session Debug Panel</h3>
      <div class="debug-controls">
        <button @click="runDiagnostics" class="btn-diagnostic">
          Run Diagnostics
        </button>
        <button @click="exportDebugInfo" class="btn-export">
          Export Debug Info
        </button>
        <button @click="toggleDebugMode" class="btn-close">
          Close Debug
        </button>
      </div>
    </div>

    <div class="debug-content">
      <!-- Session Health Status -->
      <div class="debug-section">
        <h4>Session Health</h4>
        <div class="health-status" :class="debugData.sessionHealth.status">
          <span class="status-indicator"></span>
          <span class="status-text">{{ debugData.sessionHealth.status.toUpperCase() }}</span>
        </div>
        <ul v-if="debugData.sessionHealth.issues.length > 0" class="health-issues">
          <li v-for="issue in debugData.sessionHealth.issues" :key="issue">
            {{ issue }}
          </li>
        </ul>
      </div>

      <!-- Current State -->
      <div class="debug-section">
        <h4>Current State</h4>
        <div class="state-grid">
          <div class="state-item">
            <label>Playback State:</label>
            <span>{{ debugData.debugInfo.playbackState || 'Unknown' }}</span>
          </div>
          <div class="state-item">
            <label>Session Age:</label>
            <span>{{ formatDuration(debugData.debugInfo.sessionAge) }}</span>
          </div>
          <div class="state-item">
            <label>Platform:</label>
            <span>{{ debugData.debugInfo.platformInfo?.platform || 'Unknown' }}</span>
          </div>
          <div class="state-item">
            <label>Android Version:</label>
            <span>{{ debugData.debugInfo.platformInfo?.androidVersion || 'N/A' }}</span>
          </div>
        </div>
      </div>

      <!-- Action Handlers -->
      <div class="debug-section">
        <h4>Registered Action Handlers</h4>
        <div class="action-handlers">
          <span 
            v-for="handler in debugData.debugInfo.actionHandlersRegistered" 
            :key="handler"
            class="handler-tag"
          >
            {{ handler }}
          </span>
        </div>
      </div>

      <!-- Current Metadata -->
      <div v-if="debugData.debugInfo.metadata" class="debug-section">
        <h4>Current Metadata</h4>
        <div class="metadata-info">
          <div class="metadata-item">
            <label>Title:</label>
            <span>{{ debugData.debugInfo.metadata.title || 'None' }}</span>
          </div>
          <div class="metadata-item">
            <label>Artist:</label>
            <span>{{ debugData.debugInfo.metadata.artist || 'None' }}</span>
          </div>
          <div class="metadata-item">
            <label>Album:</label>
            <span>{{ debugData.debugInfo.metadata.album || 'None' }}</span>
          </div>
        </div>
      </div>

      <!-- Performance Metrics -->
      <div class="debug-section">
        <h4>Performance Metrics</h4>
        <div class="metrics-grid">
          <div class="metric-card">
            <h5>Track Transitions</h5>
            <div class="metric-value">
              {{ debugData.metrics.trackTransitions?.successRate?.toFixed(1) || 0 }}%
            </div>
            <div class="metric-label">Success Rate</div>
            <div class="metric-details">
              {{ debugData.metrics.trackTransitions?.successful || 0 }} / 
              {{ debugData.metrics.trackTransitions?.total || 0 }}
            </div>
          </div>
          
          <div class="metric-card">
            <h5>Recovery Operations</h5>
            <div class="metric-value">
              {{ debugData.metrics.recoveryOperations?.successRate?.toFixed(1) || 0 }}%
            </div>
            <div class="metric-label">Success Rate</div>
            <div class="metric-details">
              {{ debugData.metrics.recoveryOperations?.successful || 0 }} / 
              {{ debugData.metrics.recoveryOperations?.total || 0 }}
            </div>
          </div>

          <div class="metric-card">
            <h5>Average Transition Time</h5>
            <div class="metric-value">
              {{ Math.round(debugData.metrics.trackTransitions?.averageDuration || 0) }}ms
            </div>
            <div class="metric-label">Duration</div>
          </div>
        </div>
      </div>

      <!-- Recent Errors -->
      <div v-if="debugData.recentErrors.length > 0" class="debug-section">
        <h4>Recent Errors</h4>
        <div class="error-list">
          <div 
            v-for="error in debugData.recentErrors.slice(0, 5)" 
            :key="error.timestamp"
            class="error-item"
          >
            <div class="error-time">
              {{ formatTime(error.timestamp) }}
            </div>
            <div class="error-message">
              {{ error.message }}
            </div>
            <div class="error-category">
              {{ error.category }}
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Logs -->
      <div class="debug-section">
        <h4>Recent Logs</h4>
        <div class="log-controls">
          <select v-model="selectedLogLevel" @change="filterLogs">
            <option value="">All Levels</option>
            <option value="error">Error</option>
            <option value="warn">Warning</option>
            <option value="info">Info</option>
            <option value="debug">Debug</option>
          </select>
          <select v-model="selectedLogCategory" @change="filterLogs">
            <option value="">All Categories</option>
            <option value="state">State</option>
            <option value="transition">Transition</option>
            <option value="error">Error</option>
            <option value="recovery">Recovery</option>
            <option value="performance">Performance</option>
          </select>
        </div>
        <div class="log-list">
          <div 
            v-for="log in filteredLogs.slice(0, 20)" 
            :key="log.timestamp"
            class="log-item"
            :class="log.level"
          >
            <div class="log-time">
              {{ formatTime(log.timestamp) }}
            </div>
            <div class="log-level">
              {{ log.level.toUpperCase() }}
            </div>
            <div class="log-category">
              {{ log.category }}
            </div>
            <div class="log-message">
              {{ log.message }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Diagnostic Results Modal -->
    <div v-if="showDiagnostics" class="diagnostic-modal" @click="closeDiagnostics">
      <div class="diagnostic-content" @click.stop>
        <h4>Diagnostic Results</h4>
        <div class="diagnostic-results">
          <div class="diagnostic-item">
            <label>Media Session Support:</label>
            <span :class="diagnosticResults.mediaSessionSupport ? 'success' : 'error'">
              {{ diagnosticResults.mediaSessionSupport ? 'Supported' : 'Not Supported' }}
            </span>
          </div>
          
          <div class="diagnostic-section">
            <h5>Action Handler Tests</h5>
            <div 
              v-for="(result, action) in diagnosticResults.actionHandlerTests" 
              :key="action"
              class="diagnostic-item"
            >
              <label>{{ action }}:</label>
              <span :class="result ? 'success' : 'error'">
                {{ result ? 'Pass' : 'Fail' }}
              </span>
            </div>
          </div>

          <div class="diagnostic-item">
            <label>Metadata Test:</label>
            <span :class="diagnosticResults.metadataTest ? 'success' : 'error'">
              {{ diagnosticResults.metadataTest ? 'Pass' : 'Fail' }}
            </span>
          </div>

          <div class="diagnostic-item">
            <label>Playback State Test:</label>
            <span :class="diagnosticResults.playbackStateTest ? 'success' : 'error'">
              {{ diagnosticResults.playbackStateTest ? 'Pass' : 'Fail' }}
            </span>
          </div>

          <div v-if="diagnosticResults.issues.length > 0" class="diagnostic-section">
            <h5>Issues Found</h5>
            <ul>
              <li v-for="issue in diagnosticResults.issues" :key="issue">
                {{ issue }}
              </li>
            </ul>
          </div>

          <div v-if="diagnosticResults.recommendations.length > 0" class="diagnostic-section">
            <h5>Recommendations</h5>
            <ul>
              <li v-for="rec in diagnosticResults.recommendations" :key="rec">
                {{ rec }}
              </li>
            </ul>
          </div>
        </div>
        <button @click="closeDiagnostics" class="btn-close-modal">Close</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useMediaSessionDebug } from '~/composables/audio/debug/useMediaSessionDebug'

const { 
  isDebugMode, 
  debugData, 
  toggleDebugMode, 
  runDiagnostics: runDiag,
  exportDebugInfo: exportInfo 
} = useMediaSessionDebugger()

const selectedLogLevel = ref('')
const selectedLogCategory = ref('')
const showDiagnostics = ref(false)
const diagnosticResults = ref<any>({})

const filteredLogs = computed(() => {
  let logs = debugData.logs || []
  
  if (selectedLogLevel.value) {
    logs = logs.filter(log => log.level === selectedLogLevel.value)
  }
  
  if (selectedLogCategory.value) {
    logs = logs.filter(log => log.category === selectedLogCategory.value)
  }
  
  return logs.slice().reverse() // Show newest first
})

function filterLogs() {
  // Reactive computed will handle the filtering
}

function runDiagnostics() {
  diagnosticResults.value = runDiag()
  showDiagnostics.value = true
}

function closeDiagnostics() {
  showDiagnostics.value = false
}

function exportDebugInfo() {
  const debugInfo = exportInfo()
  const blob = new Blob([debugInfo], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `media-session-debug-${Date.now()}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString()
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  
  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`
  } else {
    return `${seconds}s`
  }
}
</script>

<style scoped>
.media-session-debug-panel {
  position: fixed;
  top: 0;
  right: 0;
  width: 400px;
  height: 100vh;
  background: rgba(0, 0, 0, 0.95);
  color: white;
  z-index: 10000;
  overflow-y: auto;
  font-family: 'Courier New', monospace;
  font-size: 12px;
}

.debug-header {
  padding: 16px;
  border-bottom: 1px solid #333;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.debug-header h3 {
  margin: 0;
  font-size: 14px;
}

.debug-controls {
  display: flex;
  gap: 8px;
}

.debug-controls button {
  padding: 4px 8px;
  font-size: 10px;
  border: 1px solid #555;
  background: #333;
  color: white;
  cursor: pointer;
  border-radius: 3px;
}

.debug-controls button:hover {
  background: #555;
}

.debug-content {
  padding: 16px;
}

.debug-section {
  margin-bottom: 24px;
  border-bottom: 1px solid #333;
  padding-bottom: 16px;
}

.debug-section h4 {
  margin: 0 0 12px 0;
  font-size: 13px;
  color: #ccc;
}

.debug-section h5 {
  margin: 0 0 8px 0;
  font-size: 11px;
  color: #aaa;
}

.health-status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.health-status.healthy .status-indicator {
  background: #4ade80;
}

.health-status.warning .status-indicator {
  background: #fbbf24;
}

.health-status.error .status-indicator {
  background: #ef4444;
}

.health-issues {
  list-style: none;
  padding: 0;
  margin: 0;
}

.health-issues li {
  padding: 4px 0;
  color: #fbbf24;
  font-size: 11px;
}

.state-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

.state-item {
  display: flex;
  justify-content: space-between;
}

.state-item label {
  color: #aaa;
}

.action-handlers {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.handler-tag {
  background: #333;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 10px;
  border: 1px solid #555;
}

.metadata-info {
  display: grid;
  gap: 4px;
}

.metadata-item {
  display: flex;
  justify-content: space-between;
}

.metadata-item label {
  color: #aaa;
}

.metrics-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.metric-card {
  background: #1a1a1a;
  padding: 12px;
  border-radius: 4px;
  border: 1px solid #333;
}

.metric-card h5 {
  margin: 0 0 8px 0;
  font-size: 11px;
  color: #ccc;
}

.metric-value {
  font-size: 18px;
  font-weight: bold;
  color: #4ade80;
}

.metric-label {
  font-size: 10px;
  color: #aaa;
  margin-top: 4px;
}

.metric-details {
  font-size: 10px;
  color: #666;
  margin-top: 2px;
}

.error-list {
  max-height: 200px;
  overflow-y: auto;
}

.error-item {
  padding: 8px;
  margin-bottom: 4px;
  background: #2a1a1a;
  border-left: 3px solid #ef4444;
  border-radius: 3px;
}

.error-time {
  font-size: 10px;
  color: #666;
}

.error-message {
  font-size: 11px;
  margin: 2px 0;
}

.error-category {
  font-size: 10px;
  color: #aaa;
}

.log-controls {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.log-controls select {
  background: #333;
  color: white;
  border: 1px solid #555;
  padding: 4px;
  font-size: 10px;
  border-radius: 3px;
}

.log-list {
  max-height: 300px;
  overflow-y: auto;
}

.log-item {
  padding: 6px;
  margin-bottom: 2px;
  border-radius: 3px;
  display: grid;
  grid-template-columns: auto auto auto 1fr;
  gap: 8px;
  align-items: center;
}

.log-item.error {
  background: rgba(239, 68, 68, 0.1);
  border-left: 2px solid #ef4444;
}

.log-item.warn {
  background: rgba(251, 191, 36, 0.1);
  border-left: 2px solid #fbbf24;
}

.log-item.info {
  background: rgba(59, 130, 246, 0.1);
  border-left: 2px solid #3b82f6;
}

.log-item.debug {
  background: rgba(107, 114, 128, 0.1);
  border-left: 2px solid #6b7280;
}

.log-time {
  font-size: 9px;
  color: #666;
}

.log-level {
  font-size: 9px;
  font-weight: bold;
}

.log-category {
  font-size: 9px;
  color: #aaa;
}

.log-message {
  font-size: 10px;
}

.diagnostic-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10001;
}

.diagnostic-content {
  background: #1a1a1a;
  padding: 24px;
  border-radius: 8px;
  max-width: 500px;
  max-height: 80vh;
  overflow-y: auto;
  border: 1px solid #333;
}

.diagnostic-content h4 {
  margin: 0 0 16px 0;
  color: white;
}

.diagnostic-results {
  margin-bottom: 16px;
}

.diagnostic-item {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  border-bottom: 1px solid #333;
}

.diagnostic-item label {
  color: #aaa;
}

.diagnostic-item .success {
  color: #4ade80;
}

.diagnostic-item .error {
  color: #ef4444;
}

.diagnostic-section {
  margin: 16px 0;
}

.diagnostic-section ul {
  list-style: none;
  padding: 0;
  margin: 8px 0;
}

.diagnostic-section li {
  padding: 2px 0;
  font-size: 11px;
  color: #ccc;
}

.btn-close-modal {
  background: #333;
  color: white;
  border: 1px solid #555;
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}

.btn-close-modal:hover {
  background: #555;
}
</style>