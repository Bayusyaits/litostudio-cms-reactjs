// /account — the signed-in person's own profile: details, appearance, password and billing.
import { lazy, Suspense } from 'react'
import { LevelBadges } from './LevelBadges'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AccountRow, AccountSection, AccountSettings, AvatarRow, EmailRow, GoogleRow, NameRow, PasswordSection, PhoneNumberManager, Select, formatDateTime, type AccountTab, useOrgStore } from '@litostudio/ui-cms'
import { DangerZone } from '@/modules/settings/DangerZone'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeStore } from '@/stores/theme.store'
import { accountService, authService } from '@/services/auth.service'

// Its own tabs use ?tab=, so the sections here are part of the path.
const OrganizationTab = lazy(() => import('@/modules/settings/organization/OrganizationTab'))
const BillingHistoryPage = lazy(() => import('@/modules/settings/billing/BillingHistoryPage'))

export default function AccountPage() {
  const { section } = useParams()
  const navigate = useNavigate()
  const { user, setUser, fullLogout } = useAuthStore()
  const org = useOrgStore((s) => s.org)
  const { colorMode, setColorMode } = useThemeStore()
  const qc = useQueryClient()
  const profile = useQuery({ queryKey: ['account-profile', user?.id], queryFn: () => accountService.getProfile(), enabled: !!user }).data
  if (!user) return null

  async function setAvatar(avatar_url: string | null) {
    setUser({ ...user!, avatar_url })
    await qc.invalidateQueries({ queryKey: ['account-profile'] })
  }

  async function saveName(full_name: string) {
    await authService.updateProfile({ full_name })
    setUser({ ...user!, full_name })
  }

  // Ends the session on the server too, then clears this browser.
  async function signOut() {
    await authService.signOut().catch(() => {})
    fullLogout('/login')
  }

  async function changePassword(current: string, next: string) {
    await accountService.changePassword(current, next)
    fullLogout('/login')
  }

  const lastSignIn = profile?.last_sign_in?.at

  const tabs: AccountTab[] = [
    {
      key: 'account', label: 'Account',
      content: (
        <>
        <AccountSection title="Account" description="Review your account details">
          <AvatarRow
            name={user.full_name ?? user.email}
            src={user.avatar_url}
            onUpload={async (image) => setAvatar(await accountService.uploadAvatar(image))}
            onRemove={async () => { await accountService.removeAvatar(); await setAvatar(null) }}
          />
          <NameRow name={user.full_name ?? ''} onSave={saveName} />
          <EmailRow email={user.email} verified={profile?.email_verified} onResend={() => authService.resendVerification(user.email)} />
          <GoogleRow google={profile?.google} onConnect={accountService.connectGoogle} />
          <AccountRow label="Role" hint="Your role in this workspace"><span className="capitalize">{user.org_role ?? 'Member'}</span></AccountRow>
          {org && (
            <AccountRow label="Plan" hint={`The plan of ${org.name}`}>
              <span className="capitalize">{(org.plan ?? 'free').replace(/-/g, ' ')}</span>
              <Link to="/account/billing" className="cms-btn">Billing</Link>
            </AccountRow>
          )}
          <AccountRow label="Last signed in" hint={profile?.last_sign_in?.device ?? 'Your most recent sign-in'}>
            <span>{lastSignIn ? formatDateTime(lastSignIn) : '—'}</span>
          </AccountRow>
          <AccountRow label="Log out" hint="End your session in this browser">
            <button type="button" className="cms-btn" onClick={() => void signOut()}>Log out</button>
          </AccountRow>
        </AccountSection>
        <LevelBadges />
        <AccountSection title="Phone number" description="Verified with a code sent on WhatsApp">
          <div className="p-5"><PhoneNumberManager /></div>
        </AccountSection>
        </>
      ),
    },
    {
      key: 'organization', label: 'Organization',
      content: <Suspense fallback={<p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}><OrganizationTab /></Suspense>,
    },
    {
      key: 'general', label: 'General',
      content: (
        <>
          <AccountSection title="General" description="Preferences for this browser">
            <AccountRow label="Appearance" hint="Light, dark, or the same as your device">
              <Select aria-label="Appearance" value={colorMode} onChange={(v) => setColorMode(v as typeof colorMode)}
                options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
            </AccountRow>
          </AccountSection>
          {(user.org_role === 'owner' || user.org_role === 'admin') && <DangerZone />}
        </>
      ),
    },
    {
      key: 'security', label: 'Password & security',
      content: (
        <>
          <PasswordSection onChange={changePassword} />
          <AccountSection title="Sign-in protection" description="Two-factor authentication and your devices">
            <AccountRow label="Two-factor authentication" hint="Ask for a code from an authenticator app when you sign in">
              <Link to="/settings/security" className="cms-btn">Manage</Link>
            </AccountRow>
            <AccountRow label="Devices" hint="See where you are signed in and remove a device">
              <Link to="/settings/security" className="cms-btn">Manage</Link>
            </AccountRow>
          </AccountSection>
        </>
      ),
    },
    {
      key: 'billing', label: 'Billing',
      content: <Suspense fallback={<p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}><BillingHistoryPage embedded /></Suspense>,
    },
  ]

  return <AccountSettings tabs={tabs} active={section ?? null} onTab={(key) => navigate(`/account/${key}`)} />
}
