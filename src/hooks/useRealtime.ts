/**
 * useRealtime — live events from the backend over a WebSocket (modules/realtime).
 * A new contact message or order refreshes its list and shows a toast, with no reload.
 *
 * The socket needs a one-use ticket (the browser cannot send the session header on a WebSocket), so each (re)connect
 * asks for a fresh one. It reconnects with a growing delay and stops when the layout unmounts or the user signs out.
 * Mount once, in DashboardLayout.
 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { http, useToast } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import type { ApiResponse } from '@/types/api.types'

interface LiveEvent { type: 'message.created' | 'order.created' | 'order.paid' | 'ticket.created' | 'ticket.replied' | 'chat.message'; id: string; label: string }

const MAX_DELAY_MS = 30_000

const socketUrl = (ticket: string) => {
  const base = (import.meta.env.VITE_API_URL as string | undefined) || window.location.origin
  return `${base.replace(/^http/, 'ws')}/api/v1/realtime?ticket=${encodeURIComponent(ticket)}`
}

export function useRealtime(): void {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isAuthenticated) return
    let socket: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let stopped = false

    const onEvent = (e: LiveEvent) => {
      if (e.type !== 'order.created' && e.type !== 'order.paid') void qc.invalidateQueries({ queryKey: ['inbox'] })
      if (e.type === 'message.created') {
        void qc.invalidateQueries({ queryKey: ['messages'] })
        toast.show({ variant: 'info', message: 'New message', description: e.label, action: { label: 'Open', onClick: () => navigate('/messages') } })
        return
      }
      if (e.type === 'chat.message') {
        void qc.invalidateQueries({ queryKey: ['chat'] })
        toast.show({ variant: 'info', message: 'New chat message', description: e.label, action: { label: 'Open', onClick: () => navigate('/chat') } })
        return
      }
      if (e.type === 'ticket.created' || e.type === 'ticket.replied') {
        void qc.invalidateQueries({ queryKey: ['support'] })
        toast.show({ variant: 'info', message: e.type === 'ticket.created' ? 'New support ticket' : 'New reply on a ticket', description: e.label, action: { label: 'Open', onClick: () => navigate('/support') } })
        return
      }
      void qc.invalidateQueries({ queryKey: ['orders'] })
      toast.show({
        variant: 'info',
        message: e.type === 'order.paid' ? 'Order paid' : 'New order',
        description: e.label,
        action: { label: 'Open', onClick: () => navigate(`/orders/${e.id}`) },
      })
    }

    const retry = () => {
      if (stopped) return
      attempt += 1
      timer = setTimeout(() => { void connect() }, Math.min(MAX_DELAY_MS, 1000 * 2 ** Math.min(attempt, 5)))
    }

    async function connect() {
      try {
        const { ticket } = (await http.post<ApiResponse<{ ticket: string }>>('/api/v1/cms/realtime/ticket', {})).data
        if (stopped) return
        socket = new WebSocket(socketUrl(ticket))
        socket.onopen = () => { attempt = 0 }
        socket.onmessage = (m) => {
          try { onEvent(JSON.parse(String(m.data)) as LiveEvent) } catch { /* ignore a malformed frame */ }
        }
        socket.onclose = retry
      } catch {
        retry()
      }
    }

    void connect()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      socket?.close()
    }
    // toast and navigate are stable for the layout's lifetime; reconnecting on their identity would drop the socket
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, qc])
}
