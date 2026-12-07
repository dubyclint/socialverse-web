// Keeps this browser's call-alert subscription attached to whoever is signed in.
import { defineNuxtPlugin } from '#app'
import { watch } from 'vue'
import { useSupabaseUser } from '#imports'

export default defineNuxtPlugin(() => {
  const push = useWebPush()
  if (!push.supported) return
  const user = useSupabaseUser()
  watch(() => user.value?.id, (id, previous) => {
    if (id) void push.sync()
    // Signed out: stop this browser showing that account's calls and alerts.
    else if (previous) void push.unsubscribe()
  }, { immediate: true })
  // Permission granted elsewhere (another prompt, browser settings): subscribe then.
  navigator.permissions?.query({ name: 'notifications' as PermissionName }).then((status) => {
    status.onchange = () => {
      push.permission.value = Notification.permission
      if (user.value) void push.sync()
    }
  }).catch(() => undefined)
})
