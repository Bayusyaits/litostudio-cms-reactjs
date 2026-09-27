import { useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { messagesService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { MessagesPageView } from './MessagesPageView'
import type { ContactMessage } from '@/types/commerce.types'

export default function MessagesPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const filter = { search: queryState.search, status: queryState.filters.status ?? '', page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }

  const { data, isLoading } = useQuery({
    queryKey: ['messages', activeSite?.id, filter],
    queryFn: () =>
      messagesService.getList({
        site_id: activeSite!.id,
        search:  filter.search || undefined,
        status:  filter.status || undefined,
        page:    filter.page,
        limit:   filter.limit,
      }),
    enabled: !!activeSite,
    staleTime: 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // none of these 3 mutations had an onError handler.
  const markReadMutation = useMutation({
    mutationFn: (id: string) => messagesService.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not mark message as read', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const markRepliedMutation = useMutation({
    mutationFn: (id: string) => messagesService.markReplied(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not mark message as replied', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => messagesService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete message', description: getErrorMessage(err), variant: 'error' })
    },
  })

  /**
   * Open system mail client with message context pre-filled.
   * Marks message as 'replied' after opening mailto link.
   */
  const handleReply = useCallback((msg: ContactMessage) => {
    const subject = encodeURIComponent(`Re: ${msg.subject ?? 'Your message'}`)
    const body    = encodeURIComponent(
      `\n\n---\nOriginal message from ${msg.name}:\n${msg.message}`,
    )
    window.open(`mailto:${msg.email}?subject=${subject}&body=${body}`, '_blank')
    markRepliedMutation.mutate(msg.id)
  }, [markRepliedMutation])

  return (
    <MessagesPageView
      messages={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      onMarkRead={(id) => markReadMutation.mutate(id)}
      onMarkReplied={(id) => markRepliedMutation.mutate(id)}
      onReply={handleReply}
      onDelete={(id) => deleteMutation.mutate(id)}
    />
  )
}
