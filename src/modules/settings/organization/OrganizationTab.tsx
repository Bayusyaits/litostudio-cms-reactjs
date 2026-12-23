// Account > Organization: the workspace's own details (name, website), the organizations you own, and verification.
import SettingsPageContainer from '@/modules/settings/SettingsPageContainer'
import OrganizationsPageContainer from '@/modules/organizations/OrganizationsPageContainer'
import { VerificationCards } from '@/modules/settings/verification/VerificationPage'
import { SellerLevelCard } from './SellerLevelCard'
import { OpeningHoursCard } from '@/components/molecules/OpeningHoursCard'

// The pieces were built as full pages; inside the Account tab the account layout already sets the width.
const flat = '[&>div]:!px-0 [&>div]:!pb-0 [&>div]:!max-w-none'

export default function OrganizationTab() {
  return (
    <div className="space-y-6">
      <div className={flat}><SettingsPageContainer section="general" /></div>
      <div className={flat}><OrganizationsPageContainer /></div>
      <OpeningHoursCard />
      <SellerLevelCard />
      <VerificationCards />
    </div>
  )
}
