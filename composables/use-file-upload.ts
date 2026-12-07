// composables/useFileUpload.ts
// ============================================================================
// FILE UPLOAD COMPOSABLE - Handle file uploads from components
// ============================================================================

import { ref, computed } from 'vue'
import { useUserSettings } from '~/composables/use-user-settings'

const STANDARD_MAX_EDGE = 1600

/** Downsize a photo in the browser; returns the original when it is already small or not a raster image. */
const downscaleImage = async (file: File): Promise<File> => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, STANDARD_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1) {
    bitmap.close()
    return file
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob || blob.size >= file.size) return file
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
}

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
        reject(new Error('This file is larger than storage currently allows. Try a shorter or compressed video.'))
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`))
      }
    })
    xhr.addEventListener('error', () => reject(new Error('Network error during upload. Check your connection and try again.')))
    xhr.send(body)
  })

  /** Browser → storage via a signed URL, so big files skip the web servers entirely. */
  const uploadDirect = async (file: File, bucket: string): Promise<UploadedFile | 'unsupported'> => {
    let ticket: { bucket: string, path: string, signedUrl: string, publicUrl: string }
    try {
      ticket = await $fetch('/api/upload/sign', {
        method: 'POST',
        body: { bucket, filename: file.name, mimeType: file.type, size: file.size }
      })
    } catch (err: any) {
      const status = err?.statusCode ?? err?.response?.status
      if (status === 404 || status === 405) return 'unsupported'
      throw new Error(err?.data?.statusMessage || err?.statusMessage || 'Could not start the upload. Please try again.')
    }

    await sendWithProgress('PUT', ticket.signedUrl, file, {
      'content-type': file.type || 'application/octet-stream',
      'cache-control': 'max-age=31536000',
      'x-upsert': 'false'
    }, () => null)

    const done = await $fetch<{ id?: string, size: number, type: string, uploadedAt: string }>('/api/upload/complete', {
      method: 'POST',
      body: { bucket: ticket.bucket, path: ticket.path, filename: file.name }
    })

    return {
      url: ticket.publicUrl,
      path: ticket.path,
      size: done.size || file.size,
      bucket: ticket.bucket,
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
        if (userSettings.value.storage_data.uploadQuality === 'standard') file = await downscaleImage(file)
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
