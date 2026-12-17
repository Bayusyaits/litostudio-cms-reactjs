// /settings/activity — owner only (the API enforces it).
import { ActivityHistory } from '@litostudio/ui-cms'

export default function ActivityPage() {
  return <div className="px-8 pb-5 max-w-[760px]"><ActivityHistory /></div>
}
