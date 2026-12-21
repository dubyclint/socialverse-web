// composables/useFileUpload.ts
// ============================================================================
// FILE UPLOAD COMPOSABLE - Handle file uploads from components
// ============================================================================

import { ref, computed } from 'vue'
import { useUserSettings } from '~/composables/use-user-settings'
import { withRetry } from '~/utils/retry'

const STANDARD_MAX_EDGE = 1600
const HD_MAX_EDGE = 2560
const webpSupported = (() => {
  try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp') } catch { return false }
})

/**
 * Re-encodes photos in the browser (WebP where supported, else JPEG) and caps their size, which typically
 * turns a 4 MB phone photo into a few hundred KB. Returns the original when that would not be smaller.
 */
/** Animated PNG (acTL before IDAT) or WebP (VP8X animation flag): a canvas would keep only the first frame. */
const isAnimated = async (file: File) => {
  const b = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer())
  if (file.type === 'image/webp') return b.length > 20 && String.fromCharCode(b[12]!, b[13]!, b[14]!, b[15]!) === 'VP8X' && (b[20]! & 0x02) !== 0
  if (file.type === 'image/png') {
    const s = new TextDecoder('latin1').decode(b)
    const anim = s.indexOf('acTL')
    const data = s.indexOf('IDAT')
    return anim >= 0 && (data < 0 || anim < data)
  }
  return false
}

const downscaleImage = async (file: File, maxEdge = STANDARD_MAX_EDGE): Promise<File> => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  if (await isAnimated(file).catch(() => true)) return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 400 * 1024) {
    bitmap.close()
    return file
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const type = webpSupported() ? 'image/webp' : 'image/jpeg'
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.82))
  if (!blob || blob.size >= file.size) return file
  return new File([blob], file.name.replace(/\.\w+$/, '') + (type === 'image/webp' ? '.webp' : '.jpg'), { type })
}

/** First clear frame of a video as a small JPEG, for grids and posters (no <video> needed to show it). */
const captureVideoFrame = (file: File): Promise<Blob | null> => new Promise((resolve) => {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  const done = (blob: Blob | null) => { URL.revokeObjectURL(url); video.removeAttribute('src'); resolve(blob) }
  const timer = setTimeout(() => done(null), 8000)
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 2) / 3) }
  video.onseeked = () => {
    clearTimeout(timer)
    const scale = Math.min(1, 540 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(done, 'image/jpeg', 0.75)
  }
  video.onerror = () => { clearTimeout(timer); done(null) }
  video.src = url
})

interface UploadProgress {
  loaded: number
  total: number
  percentage: number
}

interface UploadedFile {
  url: string
  path: string
  size: number
  thumbnailUrl?: string
  bucket: string
  filename: string
  mimeType: string
  uploadedAt: string
}

interface UploadResponse {
  success: boolean
  data?: UploadedFile
  error?: string
}

export const useFileUpload = () => {
  const { settings: userSettings, load: loadUserSettings } = useUserSettings()
  const uploading = ref(false)
  const progress = ref<UploadProgress>({ loaded: 0, total: 0, percentage: 0 })
  const error = ref<string | null>(null)
  const uploadedFiles = ref<UploadedFile[]>([])

  const progressPercentage = computed(() => progress.value.percentage)

  const sendWithProgress = <T>(
    method: string,
    url: string,
    body: XMLHttpRequestBodyInit,
    headers: Record<string, string>,
    parse: (xhr: XMLHttpRequest) => T
  ) => new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value)
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        progress.value = {
          loaded: event.loaded,
          total: event.total,
          percentage: Math.round((event.loaded / event.total) * 100)
        }
      }
    })
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(parse(xhr))
        } catch {
          reject(new Error('Invalid upload response'))
        }
      } else if (xhr.status === 413 || /EntityTooLarge|maximum allowed size/i.test(xhr.responseText)) {
        reject(Object.assign(new Error('This file is larger than storage currently allows. Try a shorter or compressed video.'), { statusCode: 413 }))
      } else {
        reject(Object.assign(new Error(`Upload failed with status ${xhr.status}`), { statusCode: xhr.status }))
      }
    })
    xhr.addEventListener('error', () => reject(new Error('Network error during upload. Check your connection and try again.')))
    xhr.send(body)
  })

  /** Best effort: a missing poster only means grids show a placeholder. */
  const uploadPoster = async (video: File, bucket: string, videoPath: string, storage: 'supabase' | 'r2') => {
    try {
      const blob = await captureVideoFrame(video)
      if (!blob) return
      const ticket = await $fetch<{ signedUrl: string, path: string, bucket: string }>('/api/upload/sign', {
        method: 'POST',
        body: { bucket, filename: 'poster.jpg', mimeType: 'image/jpeg', size: blob.size, posterFor: videoPath, storage }
      })
      const put = await fetch(ticket.signedUrl, { method: 'PUT', body: blob, headers: storage === 'r2' ? { 'content-type': 'image/jpeg' } : { 'content-type': 'image/jpeg', 'cache-control': 'max-age=31536000', 'x-upsert': 'true' } })
      // Recorded like any upload, so posters count toward the user's storage quota.
      if (put.ok) await $fetch('/api/upload/complete', { method: 'POST', body: { bucket: ticket.bucket, path: ticket.path, filename: 'poster.jpg', storage } })
    } catch { /* no poster */ }
  }

  /** Browser → storage via a signed URL, so big files skip the web servers entirely. */
  const uploadDirect = async (file: File, bucket: string): Promise<UploadedFile | 'unsupported'> => {
    type Ticket = { bucket: string, path: string, signedUrl: string, publicUrl: string, storage?: 'supabase' | 'r2', fallback?: 'r2' | null }
    let ticket: Ticket
    const sign = (storage?: 'r2') => $fetch<Ticket>('/api/upload/sign', {
      method: 'POST',
      body: { bucket, filename: file.name, mimeType: file.type, size: file.size, storage }
    })
    try {
      ticket = await withRetry(() => sign())
    } catch (err: any) {
      const status = err?.statusCode ?? err?.response?.status
      if (status === 404 || status === 405) return 'unsupported'
      throw new Error(err?.data?.statusMessage || err?.statusMessage || 'Could not start the upload. Please try again.')
    }

    const put = (t: Ticket) => sendWithProgress('PUT', t.signedUrl, file, t.storage === 'r2'
      ? { 'content-type': file.type || 'application/octet-stream' }
      : { 'content-type': file.type || 'application/octet-stream', 'cache-control': 'max-age=31536000', 'x-upsert': 'false' }, () => null)
    // Transient failures get a fresh signed URL each attempt (a half-written object would refuse a second PUT).
    const putFresh = (storage?: 'r2') => withRetry(async (attempt) => {
      if (attempt > 0 || storage) ticket = await sign(storage)
      await put(ticket)
    })
    try {
      await putFresh()
    } catch (err) {
      // Supabase refused it (size cap, quota, outage): retry on the R2 fallback store when the server has one.
      if (ticket.storage === 'r2' || ticket.fallback !== 'r2') throw err
      await putFresh('r2')
    }
    const storage = ticket.storage ?? 'supabase'

    const done = await withRetry(() => $fetch<{ id?: string, size: number, type: string, uploadedAt: string }>('/api/upload/complete', {
      method: 'POST',
      body: { bucket: ticket.bucket, path: ticket.path, filename: file.name, storage }
    }))

    if (file.type.startsWith('video/')) void uploadPoster(file, ticket.bucket, ticket.path, storage)

    return {
      url: ticket.publicUrl,
      path: ticket.path,
      size: done.size || file.size,
      bucket: storage === 'r2' ? `r2:${ticket.bucket}` : ticket.bucket,
      filename: file.name,
      mimeType: done.type || file.type,
      uploadedAt: done.uploadedAt
    }
  }

  /**
   * Upload a single file
   */
  const uploadFile = async (
    file: File,
    bucket: string = 'posts',
    options: {
      optimize?: boolean
      generateThumbnail?: boolean
    } = {}
  ): Promise<UploadedFile | null> => {
    try {
      uploading.value = true
      error.value = null

      // ✅ Validate file on client side
      const maxSize = 200 * 1024 * 1024 // 200MB
      if (file.size > maxSize) {
        error.value = `File size exceeds ${maxSize / 1024 / 1024}MB limit`
        return null
      }

      if (options.optimize) {
        await loadUserSettings()
        file = await downscaleImage(file, userSettings.value.storage_data.uploadQuality === 'standard' ? STANDARD_MAX_EDGE : HD_MAX_EDGE)
      }

      const direct = await uploadDirect(file, bucket)
      if (direct !== 'unsupported') {
        uploadedFiles.value.push(direct)
        return direct
      }

      // Legacy path for servers without the signed-upload endpoint.
      const formData = new FormData()
      formData.append('file', file)
      formData.append('bucket', bucket)
      if (options.optimize) formData.append('optimize', 'true')
      if (options.generateThumbnail) formData.append('generateThumbnail', 'true')

      const response = await sendWithProgress('POST', '/api/upload', formData, {}, xhr => JSON.parse(xhr.responseText) as UploadResponse)

      if (!response.success) {
        error.value = response.error || 'Upload failed'
        return null
      }

      if (!response.data) {
        error.value = 'Upload failed'
        return null
      }

      const uploadedFile = response.data
      uploadedFiles.value.push(uploadedFile)

      return uploadedFile
    } catch (err: any) {
      error.value = err.message || 'Upload failed'
      console.error('Upload error:', err)
      return null
    } finally {
      uploading.value = false
      progress.value = { loaded: 0, total: 0, percentage: 0 }
    }
  }

  /**
   * Upload multiple files
   */
  const uploadMultiple = async (
    files: File[],
    bucket: string = 'posts',
    options: {
      optimize?: boolean
      generateThumbnail?: boolean
    } = {}
  ): Promise<UploadedFile[]> => {
    const results: UploadedFile[] = []

    for (const file of files) {
      const result = await uploadFile(file, bucket, options)
      if (result) {
        results.push(result)
      }
    }

    return results
  }

  /**
   * Delete an uploaded file
   */
  const deleteFile = async (bucket: string, path: string): Promise<boolean> => {
    try {
      const response = await $fetch<any>('/api/storage/delete', {
        method: 'POST',
        body: { bucket, path }
      })

      if (response.success) {
        uploadedFiles.value = uploadedFiles.value.filter(f => f.path !== path)
        return true
      }

      error.value = response.message || 'Delete failed'
      return false
    } catch (err: any) {
      error.value = err.message || 'Delete failed'
      console.error('Delete error:', err)
      return false
    }
  }

  /**
   * Clear all uploaded files from state
   */
  const clearUploaded = () => {
    uploadedFiles.value = []
  }

  /**
   * Clear error message
   */
  const clearError = () => {
    error.value = null
  }

  return {
    uploading,
    progress,
    progressPercentage,
    error,
    uploadedFiles,
    uploadFile,
    uploadMultiple,
    deleteFile,
    clearUploaded,
    clearError
  }
}
