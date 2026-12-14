// ============================================================================
// FILE: /services/profileService.ts - BUSINESS LOGIC LAYER
// ============================================================================
import { api, unwrap } from './http'
import type { Profile, ProfileUpdateInput } from '~/types/profile'

export const profileService = {
  // Fetch current user via our centralized API fetcher
  /** `token` pins the request to a session that was just issued, before storage/cookies catch up. */
  async getMe(token?: string): Promise<Profile> {
    return unwrap<Profile>(await api('/profile/me', token ? { headers: { Authorization: `Bearer ${token}` } } : {}))
  },

  /** getMe with backoff (0.5 s, 1 s, 2 s) so a cold connection never surfaces as "failed to load profile". */
  async getMeWithRetry(token?: string, delays = [500, 1000, 2000]): Promise<Profile> {
    for (let i = 0; ; i++) {
      try {
        return await profileService.getMe(token)
      } catch (err) {
        const status = (err as { statusCode?: number, response?: { status?: number } })?.statusCode ?? (err as { response?: { status?: number } })?.response?.status
        if (i >= delays.length || status === 403 || status === 404) throw err
        await new Promise(resolve => setTimeout(resolve, delays[i]))
      }
    }
  },

  // Update profile via centralized API
  async update(payload: ProfileUpdateInput): Promise<Profile> {
    const res = await api<{ profile?: Profile, data?: Profile }>('/profile/update', {
      method: 'POST',
      body: payload
    })
    return res.profile ?? unwrap<Profile>(res)
  },

  // Upload user avatar
  async uploadAvatar(file: File): Promise<string> {
    const formData = new FormData()
    formData.append('file', file)

    // Note: Do not manually set Content-Type; 
    // the browser will set it with the correct boundary for FormData.
    const response = await api('/profile/avatar-upload', {
      method: 'POST',
      body: formData
    })

    const result = unwrap<{ avatar_url: string }>(response)
    return result.avatar_url
  },

  // Direct Supabase interaction for specific settings
  async updateStreamConfig(
    userId: string,
    data: { title: string; quality: string }
  ): Promise<{ default_stream_title: string | null; stream_quality: string | null }> {
    const client = useSupabaseClient()
    const { data: updated, error } = await client
      .from('user')
      .update({
        default_stream_title: data.title,
        stream_quality: data.quality
      })
      .eq('user_id', userId)
      .select('default_stream_title, stream_quality')
      .single()

    if (error) throw error
    return updated
  }
}
