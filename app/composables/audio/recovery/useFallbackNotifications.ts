/**
 * useFallbackNotifications - Composable for managing fallback mode notifications
 * 
 * Provides reactive state management for fallback notifications and user interactions.
 */

import type { FallbackNotification } from '../managers/FallbackModeManager'

export const useFallbackNotifications = () => {
  const notifications = ref<FallbackNotification[]>([])
  const isVisible = ref(false)

  /**
   * Updates notifications from fallback mode manager
   */
  const updateNotifications = (newNotifications: FallbackNotification[]) => {
    notifications.value = newNotifications
    isVisible.value = newNotifications.length > 0
  }

  /**
   * Dismisses a specific notification
   */
  const dismissNotification = (id: string) => {
    notifications.value = notifications.value.filter(n => n.id !== id)
    isVisible.value = notifications.value.length > 0
  }

  /**
   * Dismisses all notifications
   */
  const dismissAll = () => {
    notifications.value = []
    isVisible.value = false
  }

  /**
   * Gets the most recent notification
   */
  const latestNotification = computed(() => {
    if (notifications.value.length === 0) return null
    return notifications.value[notifications.value.length - 1]
  })

  /**
   * Gets notifications by type
   */
  const getNotificationsByType = (type: 'warning' | 'error' | 'info') => {
    return notifications.value.filter(n => n.type === type)
  }

  /**
   * Checks if there are any error notifications
   */
  const hasErrors = computed(() => {
    return notifications.value.some(n => n.type === 'error')
  })

  /**
   * Checks if there are any warning notifications
   */
  const hasWarnings = computed(() => {
    return notifications.value.some(n => n.type === 'warning')
  })

  return {
    notifications: readonly(notifications),
    isVisible: readonly(isVisible),
    latestNotification,
    hasErrors,
    hasWarnings,
    updateNotifications,
    dismissNotification,
    dismissAll,
    getNotificationsByType
  }
}