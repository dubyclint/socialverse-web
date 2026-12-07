import { vapidPublicKey } from '~/server/utils/web-push'

/** Public VAPID key browsers need to subscribe for call alerts. */
export default defineEventHandler(() => ({ key: vapidPublicKey() }))
