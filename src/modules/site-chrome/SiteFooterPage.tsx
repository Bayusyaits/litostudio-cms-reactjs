// modules/site-chrome/SiteFooterPage.tsx
// CMS Footer editor (2026-09-25) — thin route wrapper; the editor lives in
// @litostudio/ui-cms (chrome/ChromeEditorPage.tsx) next to the canvas renderers.
import { ChromeEditorPage } from '@litostudio/ui-cms'

export default function SiteFooterPage() {
  return <ChromeEditorPage region="footer" />
}
