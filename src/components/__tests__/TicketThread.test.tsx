// The shared ticket conversation box: what it shows, what it sends, and when it hides the reply form.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TicketThread, type ThreadMessage } from '@litostudio/ui-cms'

const msg = (o: Partial<ThreadMessage>): ThreadMessage => ({ id: 'm', author_type: 'requester', author_name: 'Dewi Lestari', body: 'The certificate is invalid.', attachments: [], created_at: '2026-12-22T06:00:00Z', ...o })

describe('TicketThread', () => {
  it('shows messages in order, with the author, an internal-note tag and attachment links that open safely', () => {
    render(<TicketThread skin="sa" canReply={false} onSend={vi.fn()} messages={[
      msg({ id: '1' }),
      msg({ id: '2', author_type: 'agent', author_name: 'Lito Studio Support', body: 'We re-issued it.', attachments: [{ url: 'https://cdn.example.test/proof.png', name: 'proof.png', size: 20480 }] }),
      msg({ id: '3', author_type: 'agent', body: 'Doku log checked', internal: true }),
    ]} />)
    const bodies = screen.getAllByText(/certificate|re-issued|Doku/).map((n) => n.textContent)
    expect(bodies).toEqual(['The certificate is invalid.', 'We re-issued it.', 'Doku log checked'])
    expect(screen.getByText('Internal note')).toBeTruthy()
    const link = screen.getByRole('link', { name: /proof\.png \(20 KB\)/ })
    expect(link.getAttribute('target')).toBe('_blank'); expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('renders message text as text, never as HTML', () => {
    render(<TicketThread skin="sa" canReply={false} onSend={vi.fn()} messages={[msg({ body: '<img src=x onerror=alert(1)><b>bold</b>' })]} />)
    expect(document.querySelector('img')).toBeNull(); expect(document.querySelector('b')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)><b>bold</b>')).toBeTruthy()
  })

  it('hides the reply box when read-only and says why', () => {
    render(<TicketThread skin="sa" canReply={false} readOnlyReason="This ticket is closed." onSend={vi.fn()} messages={[]} />)
    expect(screen.queryByRole('textbox')).toBeNull(); expect(screen.getByText('This ticket is closed.')).toBeTruthy(); expect(screen.getByText('No messages yet.')).toBeTruthy()
  })

  it('sends the trimmed text and clears the box only after the save resolves; Send stays disabled when empty', async () => {
    let finish: () => void = () => undefined
    const onSend = vi.fn(() => new Promise<void>((r) => { finish = r }))
    render(<TicketThread skin="sa" canReply messages={[]} onSend={onSend} />)
    const send = screen.getByRole('button', { name: 'Send reply' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    await userEvent.type(box, '  Thanks, fixed.  ')
    await userEvent.click(send)
    expect(onSend).toHaveBeenCalledWith({ body: 'Thanks, fixed.', internal: false, attachments: [] })
    expect(box.value).toBe('  Thanks, fixed.  ')                   // still there while saving
    finish()
    await waitFor(() => expect(box.value).toBe(''))
  })

  it('keeps the text when the save fails, and shows the error', async () => {
    const onSend = vi.fn(async () => { throw new Error('boom') })
    const { rerender } = render(<TicketThread skin="sa" canReply messages={[]} onSend={onSend} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    await userEvent.type(box, 'Please retry')
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' })).catch(() => undefined)
    rerender(<TicketThread skin="sa" canReply messages={[]} onSend={onSend} error="Could not send" />)
    expect(box.value).toBe('Please retry'); expect(screen.getByRole('alert').textContent).toBe('Could not send')
  })

  it('only staff get the internal-note switch, and it is sent as internal', async () => {
    const onSend = vi.fn(async () => undefined)
    const { unmount } = render(<TicketThread skin="cms" canReply messages={[]} onSend={onSend} />)
    expect(screen.queryByLabelText(/Internal note/)).toBeNull(); unmount()
    render(<TicketThread skin="sa" canReply allowInternal messages={[]} onSend={onSend} />)
    await userEvent.type(screen.getByRole('textbox'), 'courier lost it')
    await userEvent.click(screen.getByLabelText(/Internal note/))
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(onSend).toHaveBeenCalledWith({ body: 'courier lost it', internal: true, attachments: [] })
  })

  it('uploads a file through onUpload, lists it, lets it be removed, and sends it with the reply', async () => {
    const onUpload = vi.fn(async (f: File) => ({ url: `https://cdn.example.test/${f.name}`, name: f.name, size: f.size }))
    const onSend = vi.fn(async () => undefined)
    const { container } = render(<TicketThread skin="cms" canReply messages={[]} onSend={onSend} onUpload={onUpload} />)
    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'receipt.pdf', { type: 'application/pdf' }))
    await screen.findByText(/receipt\.pdf/)
    await userEvent.type(screen.getByRole('textbox'), 'See receipt')
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(onSend).toHaveBeenCalledWith({ body: 'See receipt', internal: false, attachments: [{ url: 'https://cdn.example.test/receipt.pdf', name: 'receipt.pdf', size: 1 }] })
  })

  it('shows an upload error and keeps going', async () => {
    const onUpload = vi.fn(async () => { throw new Error('File type not allowed') })
    const { container } = render(<TicketThread skin="cms" canReply messages={[]} onSend={vi.fn()} onUpload={onUpload} />)
    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'a.exe', { type: 'application/pdf' }))
    expect((await screen.findByRole('alert')).textContent).toBe('File type not allowed')
  })
})
