import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import Cookies from 'js-cookie'
import type { User, LoginResponse } from '@litostudio/ui-cms'
import { SESSION_COOKIE } from '@/lib/http/auth'
import { SUPPORT_TOKEN_KEY } from '@/modules/auth/supportSession'
import { authService } from '@/services/auth.service'

type LoginUser = LoginResponse['user']

// Keys used by our persisted Zustand stores — cleared on full logout
const PERSISTED_STORE_KEYS = ['cms-auth', 'cms-org', 'cms-website', 'cms-workspace-owner'] as const

/**
 * Hard session TTL: 24 hours (matches the server's absolute session ceiling —
 * apps/backend/src/modules/auth/policy/securityPolicy.ts, CMS_SESSION_MAX_AGE_DAYS).
 *
 * /senior-security Stage 1: raised from 6 hours. Before this stage the 6h
 * figure here was the ONLY thing enforcing any session ceiling at all — the
 * backend never checked one, so this was trivially bypassed by anything
 * that didn't go through this frontend. Now that the backend enforces its
 * own 24-hour ceiling server-side (independent of this timer), this constant
 * exists purely for UX — proactively logging the user out with a clear
 * message before they'd hit a bare 401 mid-action — and is kept in sync
 * with the server's policy rather than being shorter than it.
 */
export const SESSION_DURATION_MS = 24 * 60 * 60 * 1_000

interface AuthStore {
  user: User | null
  token: string | null
  /** Supabase refresh_token. In-memory only as of /senior-security Stage 1 —
   * no longer persisted to localStorage (XSS exposure fix; see
   * sessionCookies.ts's header comment for the matching backend half). The
   * HttpOnly `cms_refresh` cookie the backend sets is what survives a page
   * reload now, not this field. */
  refreshToken: string | null
  /** Unix timestamp (ms) when the current access_token expires */
  expiresAt: number | null
  /** Unix timestamp (ms) of the hard session ceiling — set once at login */
  sessionExpiresAt: number | null
  isAuthenticated: boolean
  /** True once Zustand persist has rehydrated AND (when applicable) the
   * post-reload silent refresh has resolved — see onRehydrateStorage below.
   * Renamed in spirit but kept as `_hasHydrated` to avoid touching every
   * call site; it now means "safe to render protected content," not merely
   * "localStorage read finished." */
  _hasHydrated: boolean

  setAuth: (user: LoginUser, token: string, expiresAt: number, refreshToken?: string | null) => void
  setUser: (user: User) => void
  /** Set while a platform admin manages a customer's organization; never refreshed. */
  support: { expiresAt: number } | null
  startSupport: (user: LoginUser, token: string, expiresAt: number) => void
  /** Update access token + refresh token after a successful refresh call (no session reset). */
  updateTokens: (token: string, refreshToken: string, expiresAt: number) => void
  /**
   * Soft logout — clears auth state only. Use `fullLogout()` for the
   * complete eviction path (401, explicit sign-out).
   */
  logout: () => void
  /**
   * Full eviction — clears auth + org + website store persistence,
   * removes any legacy session cookie, and optionally redirects to /login.
   *
   * This MUST be called on:
   *   - User-initiated logout
   *   - 401 Unauthorized responses on protected pages
   *   - Expired/revoked refresh tokens
   */
  fullLogout: (redirectTo?: string) => void
  setHasHydrated: (value: boolean) => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user:             null,
      token:            null,
      refreshToken:     null,
      expiresAt:        null,
      sessionExpiresAt: null,
      isAuthenticated:  false,
      _hasHydrated:     false,
      support:          null,

      startSupport: (loginUser, token, expiresAt) => {
        sessionStorage.setItem(SUPPORT_TOKEN_KEY, token)
        set({
          user: loginUser as User,
          token,
          refreshToken:     null,
          expiresAt,
          sessionExpiresAt: expiresAt,
          isAuthenticated:  true,
          support:          { expiresAt },
        })
      },

      setHasHydrated: (value) => set({ _hasHydrated: value }),

      setAuth: (loginUser, token, expiresAt, refreshToken = null) => {
        const user: User = {
          id:         loginUser.id,
          email:      loginUser.email,
          full_name:  loginUser.full_name,
          avatar_url: loginUser.avatar_url,
          org_id:     loginUser.org_id,
          org_role:   loginUser.org_role,
        }
        // sessionExpiresAt is set ONCE at login — not renewed on refresh
        set({
          user,
          token,
          refreshToken:     refreshToken ?? null,
          expiresAt:        expiresAt * 1_000,  // convert from Unix seconds to ms
          sessionExpiresAt: Date.now() + SESSION_DURATION_MS,
          isAuthenticated:  true,
          support:          null,
        })
      },

      updateTokens: (token, refreshToken, expiresAt) => {
        set({
          token,
          refreshToken,
          expiresAt: expiresAt * 1_000,
          // sessionExpiresAt intentionally NOT updated — hard ceiling
        })
      },

      setUser: (user) => set({ user }),

      logout: () => {
        // Best-effort cleanup of the legacy JS-readable cookie this store
        // used to write directly (pre-Stage-1) — harmless no-op for anyone
        // who never had it, but clears it for browsers that still do.
        Cookies.remove(SESSION_COOKIE)
        set({ user: null, token: null, refreshToken: null, expiresAt: null, sessionExpiresAt: null, isAuthenticated: false, support: null })
      },

      fullLogout: (redirectTo) => {
        // 1. Remove any legacy session cookie (see logout() above)
        Cookies.remove(SESSION_COOKIE)

        // 2. Clear ALL persisted Zustand stores from localStorage to prevent
        //    stale state from being rehydrated on next load.
        //    This stops the auth loop: without this, isAuthenticated=true
        //    would be rehydrated → protected page loads → 401 → loop.
        for (const key of PERSISTED_STORE_KEYS) {
          try { localStorage.removeItem(key) } catch { /* SSR / private browsing */ }
        }

        try { sessionStorage.removeItem(SUPPORT_TOKEN_KEY) } catch { /* private browsing */ }

        // 3. Reset in-memory auth state (other stores reset on next reload)
        set({ user: null, token: null, refreshToken: null, expiresAt: null, sessionExpiresAt: null, isAuthenticated: false, support: null })

        // 4. Redirect (hard reload clears all React state + query cache)
        if (typeof window !== 'undefined') {
          const dest = redirectTo ?? '/login'
          // Hard navigation ensures React re-mounts from scratch — no stale
          // Zustand slices from memory remain.
          window.location.replace(dest)
        }
      },
    }),
    {
      name: 'cms-auth',
      partialize: (state) => ({
        user:             state.user,
        isAuthenticated:  state.isAuthenticated,
        expiresAt:        state.expiresAt,
        sessionExpiresAt: state.sessionExpiresAt,
        support:          state.support,
        // refreshToken is intentionally NOT persisted as of Stage 1 (see the
        // field's own doc comment) — readers of an OLDER persisted blob
        // that still has one will see it once on the next rehydrate (below
        // uses it as a one-time bridge), then it stops being written.
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return

        const pastCeiling = state.sessionExpiresAt !== null && Date.now() >= state.sessionExpiresAt
        if (state.isAuthenticated && pastCeiling) {
          state.fullLogout('/login?reason=session_expired')
          return
        }

        if (!state.isAuthenticated) {
          state.setHasHydrated(true)
          return
        }

        // A support session must never fall back to the refresh cookie: that would be the admin's own account.
        if (state.support) {
          const supportToken = sessionStorage.getItem(SUPPORT_TOKEN_KEY)
          if (!supportToken) {
            state.fullLogout('/login')
            return
          }
          useAuthStore.setState({ token: supportToken, _hasHydrated: true })
          return
        }

        // The access token is never persisted (memory-only), and as of
        // Stage 1 neither is the refresh token — a page reload always needs
        // a fresh access token. `state.refreshToken` here is either (a)
        // undefined for any session created after this deploy, in which
        // case the request relies entirely on the HttpOnly `cms_refresh`
        // cookie the backend already sends automatically, or (b) a
        // still-present value from an OLDER persisted blob (pre-Stage-1),
        // used here as a one-time bridge so an already-logged-in user isn't
        // forced to re-authenticate immediately — the very next persist
        // write drops it for good since partialize no longer includes it.
        authService.refresh(state.refreshToken ?? undefined)
          .then((res) => {
            state.updateTokens(res.access_token, res.refresh_token, res.expires_at)
            state.setHasHydrated(true)
          })
          .catch(() => {
            state.fullLogout('/login?reason=session_expired')
          })
      },
    },
  ),
)

/**
 * Convenience helper that can be called from non-React code (e.g. the HTTP
 * interceptor). Equivalent to `useAuthStore.getState().fullLogout(redirectTo)`.
 */
export function evictSession(redirectTo?: string): void {
  useAuthStore.getState().fullLogout(redirectTo)
}
