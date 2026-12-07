// Keeps this browser's call-alert subscription attached to whoever is signed in.
import { defineNuxtPlugin } from '#app'
import { watch } from 'vue'
import { useSupabaseUser } from '#imports'

export default defineNuxtPlugin(() => {
  const push = useWebPush()
  if (!push.supported) return
  const user = useSupabaseUser()
  watch(() => user.value?.id, (id) => { if (id) void push.sync() }, { immediate: true })
})
