// modules/site-chrome/SiteHeaderPage.tsx
// CMS Header editor (2026-09-25) — thin route wrapper; the editor lives in
// @litostudio/ui-cms (chrome/ChromeEditorPage.tsx) next to the canvas renderers.
import { ChromeEditorPage } from '@litostudio/ui-cms'

export default function SiteHeaderPage() {
  return <ChromeEditorPage region="header" />
}
