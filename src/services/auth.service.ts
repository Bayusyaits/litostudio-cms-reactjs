/// <reference types="vite/client" />
import { http, startGoogleLogin } from '@litostudio/ui-cms'
import type { GoogleLoginOptions, GoogleStartResponse } from '@litostudio/ui-cms'
import { withIdempotencyKey } from '@litostudio/ui-cms'
import type { LoginResponse, SessionResponse } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

const BASE = '/api/v1/auth'

export interface AccountProfile {
  email: string
  email_verified: boolean
  avatar_url: string | null
  google: { connected: boolean; email: string | null }
}

export const authService = {
  /** Email + password login — returns flat response (access_token at top level) */
  async login(email: string, password: string): Promise<LoginResponse> {
    return http.post<LoginResponse>(`${BASE}/sign-in`, { email, password })
  },

  /**
   * Register new account — POST /api/v1/auth/sign-up
   * Idempotency-keyed per email — a double-submitted signup form (or a
   * lost-response retry) reuses the same key instead of risking a confusing
   * second attempt.
   */
  async register(params: {
    email: string
    password: string
    full_name: string
  }): Promise<{ id: string; email: string; email_confirmed: boolean }> {
    return withIdempotencyKey(`sign-up:${params.email.toLowerCase()}`, async (headers) => {
      const res = await http.post<ApiResponse<{ id: string; email: string; email_confirmed: boolean }>>(
        `${BASE}/sign-up`,
        params,
        { headers },
      )
      return res.data
    })
  },

  /** Send forgot-password email. Idempotency-keyed per email — prevents a
   *  double-click on "Forgot password" sending two reset emails. */
  async forgotPassword(email: string): Promise<{ message: string }> {
    return withIdempotencyKey(`forgot-password:${email.toLowerCase()}`, async (headers) => {
      const res = await http.post<{ success: boolean; message: string }>(`${BASE}/forgot-password`, { email }, { headers })
      return { message: res.message }
    })
  },

  /**
   * Complete password reset.
   * token — the access_token obtained from the reset-password email redirect URL.
   * It is sent as the Authorization Bearer header; only { password } goes in the body.
   */
  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    return withIdempotencyKey(`reset-password:${token}`, async (idempotencyHeaders) => {
      const res = await http.post<{ success: boolean; message: string }>(
        `${BASE}/reset-password`,
        { password },
        { headers: { Authorization: `Bearer ${token}`, ...idempotencyHeaders } },
      )
      return { message: res.message }
    })
  },

  /** Resend email verification — POST /api/v1/auth/verify-email */
  async verifyEmail(email: string): Promise<{ message: string }> {
    const res = await http.post<{ success: boolean; message: string }>(`${BASE}/verify-email`, { email })
    return { message: res.message }
  },

  /** Alias for verifyEmail — both map to POST /api/v1/auth/verify-email */
  async resendVerification(email: string): Promise<{ message: string }> {
    return authService.verifyEmail(email)
  },

  /**
   * Initiate Google OAuth (PKCE flow).
   * 1. Fetch the OAuth URL + code_verifier from the backend.
   * 2. Persist the verifier in sessionStorage (callback page retrieves it).
   * 3. Redirect the browser to Google's OAuth URL.
   */
  async loginWithGoogle(opts?: GoogleLoginOptions): Promise<void> {
    await startGoogleLogin(
      (path, body) => http.post<GoogleStartResponse>(`${BASE}${path}`, body),
      { verifierStorageKey: 'oauth_code_verifier' },
      opts,
    )
  },

  /**
   * Exchange the OAuth authorization code for a session.
   * Called by the /auth/callback page after Google redirects back.
   */
  async exchangeOAuthCode(
    code: string,
    codeVerifier: string,
  ): Promise<{ access_token: string; refresh_token: string | null; expires_at: number; user: { id: string; email: string; full_name: string | null; avatar_url: string | null } }> {
    const res = await http.post<{
      success: boolean
      data: { access_token: string; refresh_token: string | null; expires_at: number; user: { id: string; email: string; full_name: string | null; avatar_url: string | null } }
    }>(`${BASE}/exchange-code`, { code, code_verifier: codeVerifier })
    return res.data
  },

  /**
   * Exchange a refresh_token for a new access_token + refresh_token pair.
   * Called by useTokenRefresh before the current access_token expires, and
   * by auth.store.ts's onRehydrateStorage right after a page reload.
   *
   * /senior-security Stage 1: refreshToken is now optional — when omitted,
   * the backend falls back to its HttpOnly `cms_refresh` cookie (sent
   * automatically via `credentials: 'include'`, already the default for
   * every request through this http client). Still passed explicitly when
   * the caller has it in memory, for backward compatibility.
   */
  async refresh(refreshToken?: string): Promise<{ access_token: string; refresh_token: string; expires_at: number }> {
    return http.post<{ success: boolean; access_token: string; refresh_token: string; expires_at: number }>(
      `${BASE}/refresh`,
      refreshToken ? { refresh_token: refreshToken } : {},
    )
  },

  /** Get current session user from cookie-backed token */
  async getSession(): Promise<SessionResponse['data'] | null> {
    try {
      const res = await http.get<SessionResponse>(`${BASE}/session`)
      return res.data
    } catch {
      return null
    }
  },

  /** Get current user profile */
  async getMe(): Promise<SessionResponse['data']> {
    const res = await http.get<SessionResponse>(`${BASE}/me`)
    return res.data
  },

  /** Sign out and clear server cookie */
  async signOut(): Promise<void> {
    await http.post(`${BASE}/sign-out`, {})
  },

  /**
   * Patch user_metadata on the server (Supabase admin.updateUserById).
   * Only the supplied fields are changed — existing metadata is preserved.
   */
  async updateProfile(payload: { full_name?: string; onboarding_tasks?: string[] }): Promise<void> {
    await http.patch(`${BASE}/me`, payload)
  },

  async getProfile(): Promise<AccountProfile> {
    return (await http.get<{ data: AccountProfile }>(`${BASE}/me/profile`)).data
  },

  async uploadAvatar(image: string): Promise<string> {
    return (await http.put<{ data: { avatar_url: string } }>(`${BASE}/me/avatar`, { image })).data.avatar_url
  },

  async removeAvatar(): Promise<void> {
    await http.delete(`${BASE}/me/avatar`)
  },

  async linkGoogle(): Promise<string> {
    return (await http.post<{ data: { url: string } }>(`${BASE}/me/google/link`, { redirect_to: `${window.location.origin}/auth/callback` })).data.url
  },

  /** Needs the current password. Ends every session, this one included. */
  async changePassword(current_password: string, new_password: string): Promise<void> {
    await http.post(`${BASE}/change-password`, { current_password, new_password })
  },
}
