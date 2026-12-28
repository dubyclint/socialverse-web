// End-to-end encryption for direct chats, built on the Matrix crypto SDK (vodozemac Olm/Megolm, audited).
// Private keys live only in this device's IndexedDB store; the server sees public keys and ciphertext.
import type * as Sdk from '@matrix-org/matrix-sdk-crypto-wasm'

const SERVER = 'viorp.com'
export const E2EE_ALGORITHM = 'm.megolm.v1.aes-sha2'
const mxid = (userId: string) => `@${userId}:${SERVER}`

let sdk: typeof Sdk | null = null
let machine: Sdk.OlmMachine | null = null
let machineUser = ''
let deviceId = ''
let starting: Promise<Sdk.OlmMachine | null> | null = null
let syncing: Promise<void> | null = null
let syncTimer: ReturnType<typeof setInterval> | undefined

const deviceKey = (userId: string) => `viorp-e2ee-device:${userId}`
const syncKey = (userId: string) => `viorp-e2ee-sync:${userId}`

const api = <T>(path: string, body: unknown) =>
  $fetch<T>(`/api/e2ee/${path}`, { method: 'POST', body: body as Record<string, unknown>, headers: { 'x-e2ee-device': deviceId } })

/** Sends every request the crypto machine has queued (key upload/query/claim, room keys) and reports back. */
const flush = async () => {
  if (!machine || !sdk) return
  for (const req of await machine.outgoingRequests()) {
    const r = req as { id?: string, type: Sdk.RequestType, body: string, event_type?: string }
    let res: unknown
    if (r.type === sdk.RequestType.KeysUpload) res = await api('keys/upload', JSON.parse(r.body))
    else if (r.type === sdk.RequestType.KeysQuery) res = await api('keys/query', JSON.parse(r.body))
    else if (r.type === sdk.RequestType.KeysClaim) res = await api('keys/claim', JSON.parse(r.body))
    else if (r.type === sdk.RequestType.ToDevice) res = await api('send-to-device', { event_type: r.event_type, ...JSON.parse(r.body) })
    else continue
    if (r.id) await machine.markRequestAsSent(r.id, r.type, JSON.stringify(res))
  }
}

const sendToDevice = async (reqs: Sdk.ToDeviceRequest[]) => {
  if (!machine || !sdk) return
  for (const r of reqs) {
    const res = await api('send-to-device', { event_type: r.event_type, ...JSON.parse(r.body) })
    await machine.markRequestAsSent(r.id, sdk.RequestType.ToDevice, JSON.stringify(res))
  }
}

type SyncResponse = { to_device: { events: unknown[] }, ack: number[], more: boolean, device_lists: { changed: string[], left: string[] }, device_one_time_keys_count: Record<string, number>, device_unused_fallback_key_types: string[], now: string }

/** Pulls room keys and device changes for this device. */
export const e2eeSync = (): Promise<void> => {
  if (!machine || !sdk) return Promise.resolve()
  syncing ??= (async () => {
    try {
      const m = machine!; const s = sdk!
      for (let round = 0; round < 5; round++) {
        const saved = JSON.parse(localStorage.getItem(syncKey(machineUser)) || '{}') as { ack?: number[], devicesSince?: string }
        const res = await api<SyncResponse>('sync', saved)
        await m.receiveSyncChanges(
          JSON.stringify(res.to_device.events),
          new s.DeviceLists(res.device_lists.changed.map(u => new s.UserId(u)), []),
          new Map(Object.entries(res.device_one_time_keys_count)),
          new Set(res.device_unused_fallback_key_types)
        )
        localStorage.setItem(syncKey(machineUser), JSON.stringify({ ack: res.ack, devicesSince: res.now }))
        await flush()
        if (!res.more) break
      }
    } catch { /* offline: next sync retries */ } finally { syncing = null }
  })()
  return syncing
}

/** Starts (once) this device's crypto machine for the signed-in user. Returns null where unsupported. */
export const startE2ee = (userId: string): Promise<Sdk.OlmMachine | null> => {
  if (!import.meta.client || !userId || typeof WebAssembly === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null)
  if (machine && machineUser === userId) return Promise.resolve(machine)
  starting ??= (async () => {
    try {
      sdk ??= await import('@matrix-org/matrix-sdk-crypto-wasm')
      await sdk.initAsync()
      deviceId = localStorage.getItem(deviceKey(userId)) || ''
      if (!deviceId) {
        deviceId = `V${crypto.randomUUID().replace(/-/g, '').slice(0, 15).toUpperCase()}`
        localStorage.setItem(deviceKey(userId), deviceId)
      }
      machine = await sdk.OlmMachine.initialize(new sdk.UserId(mxid(userId)), new sdk.DeviceId(deviceId), `viorp-e2ee-${userId}`)
      machineUser = userId
      // A network failure here is not "unsupported": the keys stay queued and e2eeEncrypt retries the upload
      // (and fails, so the outbox retries) instead of falling back to plain text.
      await flush().catch(() => {})
      await e2eeSync()
      clearInterval(syncTimer)
      syncTimer = setInterval(() => { if (document.visibilityState === 'visible') void e2eeSync() }, 30_000)
      return machine
    } catch (err) {
      // Only reached when WebAssembly/IndexedDB or the key store cannot start on this device.
      console.warn('[e2ee] unavailable', err)
      machine = null
      return null
    } finally { starting = null }
  })()
  return starting
}

/**
 * Encrypts a direct-chat message for every device of the given members (including the sender's other devices).
 * Returns the Megolm ciphertext as a JSON string, or null when a member has no encryption device yet.
 */
export const e2eeEncrypt = async (userId: string, roomId: string, memberIds: string[], content: Record<string, unknown>): Promise<string | null> => {
  const m = await startE2ee(userId)
  if (!m || !sdk) return null
  // Rust takes ownership of id objects passed in, so each call gets fresh ones.
  const members = [...new Set([userId, ...memberIds])]
  const users = () => members.map(u => new sdk!.UserId(mxid(u)))
  await m.updateTrackedUsers(users())
  await flush()
  for (const u of members) {
    if (u === userId) continue
    let devices = await m.getUserDevices(new sdk.UserId(mxid(u)), 5)
    if (!devices.devices().length) {
      // They may have set up encryption since we last looked: a sync reports their new device.
      await e2eeSync()
      devices = await m.getUserDevices(new sdk.UserId(mxid(u)), 5)
    }
    if (!devices.devices().length) return null
  }
  const claim = await m.getMissingSessions(users())
  if (claim) {
    const res = await api('keys/claim', JSON.parse(claim.body))
    await m.markRequestAsSent(claim.id, sdk.RequestType.KeysClaim, JSON.stringify(res))
  }
  const room = () => new sdk!.RoomId(`!${roomId}:${SERVER}`)
  const settings = new sdk.EncryptionSettings()
  settings.sharingStrategy = sdk.CollectStrategy.allDevices()
  await sendToDevice(await m.shareRoomKey(room(), users(), settings))
  return await m.encryptRoomEvent(room(), 'm.room.message', JSON.stringify(content))
}

/**
 * True when every member has at least one encryption device, so a message to them can be end-to-end encrypted.
 * Throws when that can't be determined (network), so callers never silently fall back to plain uploads.
 */
export const e2eeCanEncrypt = async (userId: string, memberIds: string[]): Promise<boolean> => {
  const m = await startE2ee(userId)
  if (!m || !sdk) return false
  try {
    const members = [...new Set([userId, ...memberIds])]
    await m.updateTrackedUsers(members.map(u => new sdk!.UserId(mxid(u))))
    await flush()
    for (const u of members) {
      if (u === userId) continue
      let devices = await m.getUserDevices(new sdk.UserId(mxid(u)), 5)
      if (!devices.devices().length) {
        await e2eeSync()
        devices = await m.getUserDevices(new sdk.UserId(mxid(u)), 5)
      }
      if (!devices.devices().length) return false
    }
    return true
  } catch {
    throw new Error('Could not check encryption. Check your connection and try again.')
  }
}

/** Decrypts a stored message. Returns null if the key has not arrived yet (call again after a sync). */
export const e2eeDecrypt = async (userId: string, msg: { id: string, chatId: string, senderId: string, timestamp: number, e2ee: string }): Promise<Record<string, unknown> | null> => {
  const m = await startE2ee(userId)
  if (!m || !sdk) return null
  const roomId = `!${msg.chatId}:${SERVER}`
  const room = () => new sdk!.RoomId(roomId)
  const event = JSON.stringify({ event_id: `$${msg.id}`, sender: mxid(msg.senderId), origin_server_ts: msg.timestamp, type: 'm.room.encrypted', room_id: roomId, content: JSON.parse(msg.e2ee) })
  const settings = () => new sdk!.DecryptionSettings(sdk!.TrustRequirement.Untrusted)
  try {
    const out = await m.decryptRoomEvent(event, room(), settings())
    return (JSON.parse(out.event) as { content?: Record<string, unknown> }).content ?? null
  } catch {
    await e2eeSync()
    try {
      const out = await m.decryptRoomEvent(event, room(), settings())
      return (JSON.parse(out.event) as { content?: Record<string, unknown> }).content ?? null
    } catch { return null }
  }
}
