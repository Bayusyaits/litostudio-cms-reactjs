import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http } from '@litostudio/ui-cms'
import { CsvImportButton } from '../CsvImportButton'

const session = vi.hoisted(() => ({ role: 'editor' as string }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { org_role: session.role } }) }))
vi.mock('@litostudio/ui-cms', () => ({
  Button: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => <button onClick={onClick} disabled={disabled}>{children}</button>,
  Modal: ({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) => <div role="dialog" aria-label={title}>{children}{footer}</div>,
  Spinner: () => null,
  useWebsiteStore: (select: (s: unknown) => unknown) => select({ activeSite: { id: 'site' } }),
  http: { get: vi.fn(), post: vi.fn() },
}))

const open = () => {
  render(<QueryClientProvider client={new QueryClient()}><CsvImportButton module="blog" label="Blog posts" /></QueryClientProvider>)
  fireEvent.click(screen.getByText('Import CSV'))
}

beforeEach(() => {
  session.role = 'editor'
  vi.mocked(http.get).mockResolvedValue({ data: { columns: ['title'], required: ['title'], example: {}, updatable: true, max_rows: 500, quota: { max: 20, used: 18 } } })
  vi.mocked(http.post).mockReset()
})

describe('CsvImportButton', () => {
  const choose = async (name: string, content: string) => {
    const file = new File([content], name, { type: 'text/csv' })
    Object.defineProperty(file, 'text', { value: async () => content })
    await screen.findByText('Download template')
    fireEvent.change(screen.getByLabelText('CSV file'), { target: { files: [file] } })
  }
  const preview = (errors: unknown[]) => ({ data: { columns: ['title'], rows: [{ row: 2, action: 'add', values: { title: 'Hello' } }], errors } })

  it('lists the rows and saves only after the person confirms', async () => {
    vi.mocked(http.post)
      .mockResolvedValueOnce(preview([]))
      .mockResolvedValueOnce({ data: { imported: 1, updated: 0, skipped: 0, errors: [] } })
    open()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('you can add 2 more'))
    await choose('posts.csv', 'title\nHello\n')

    await screen.findByText('Hello')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(vi.mocked(http.post).mock.calls[0]![0]).toBe('/api/v1/cms/csv/blog/preview')

    fireEvent.click(screen.getByText('OK, save 1 item'))
    await screen.findByText('1 added, 0 updated, 0 skipped.')
    expect(http.post).toHaveBeenLastCalledWith('/api/v1/cms/csv/blog/import', { site_id: 'site', csv_content: 'title\nHello\n', update_existing: false })
  })

  it('rejects a file with an invalid row and cannot save it', async () => {
    vi.mocked(http.post).mockResolvedValue(preview([{ row: 3, message: 'title is required' }]))
    open()
    await choose('a.csv', 'title\nHello\n\n')

    expect((await screen.findByRole('alert')).textContent).toContain('Row 3: title is required')
    expect((screen.getByText('Save') as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows why the whole file was refused', async () => {
    vi.mocked(http.post).mockRejectedValue(new Error('This file adds 5 new items, but your Starter plan has room for 2 more'))
    open()
    await choose('a.csv', 'title\nA\n')

    expect((await screen.findByRole('alert')).textContent).toContain('room for 2 more')
  })

  it('is hidden from viewers', () => {
    session.role = 'viewer'
    render(<QueryClientProvider client={new QueryClient()}><CsvImportButton module="blog" label="Blog posts" /></QueryClientProvider>)
    expect(screen.queryByText('Import CSV')).toBeNull()
  })
})
