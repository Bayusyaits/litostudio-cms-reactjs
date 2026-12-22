import { useState } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, Link } from 'react-router-dom'
import { useUnsavedChangesGuard } from '../../../../packages/ui-cms/src/hooks/useUnsavedChangesGuard'

function Editor({ loaded = true }: { loaded?: boolean }) {
  const [title, setTitle] = useState(loaded ? 'Hello' : '')
  const { dialog, markSaved } = useUnsavedChangesGuard({ title })
  return (
    <div>
      {dialog}
      <input aria-label="title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <button onClick={markSaved}>save</button>
      <Link to="/other">other</Link>
    </div>
  )
}

const setup = () => {
  const router = createMemoryRouter([{ path: '/edit', element: <Editor /> }, { path: '/other', element: <p>other page</p> }], { initialEntries: ['/edit'] })
  render(<RouterProvider router={router} />)
  return router
}
const typeTitle = (v: string) => fireEvent.change(screen.getByLabelText('title'), { target: { value: v } })

describe('useUnsavedChangesGuard', () => {
  it('lets you leave when nothing was changed', async () => {
    const router = setup()
    fireEvent.click(screen.getByText('other'))
    expect(await screen.findByText('other page')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/other')
  })
  it('asks first when something was edited, and Keep editing stays', async () => {
    const router = setup()
    typeTitle('Changed')
    fireEvent.click(screen.getByText('other'))
    expect(await screen.findByText('Leave this page?')).toBeTruthy()
    fireEvent.click(screen.getByText('Keep editing'))
    expect(screen.queryByText('Leave this page?')).toBeNull()
    expect(router.state.location.pathname).toBe('/edit')
  })
  it('Leave without saving goes on to the next page', async () => {
    setup()
    typeTitle('Changed')
    fireEvent.click(screen.getByText('other'))
    fireEvent.click(await screen.findByText('Leave without saving'))
    expect(await screen.findByText('other page')).toBeTruthy()
  })
  it('does not ask after the edit was undone or the page was saved', async () => {
    setup()
    typeTitle('Changed'); typeTitle('Hello')
    fireEvent.click(screen.getByText('other'))
    expect(await screen.findByText('other page')).toBeTruthy()
  })
  it('does not ask after saving', async () => {
    setup()
    typeTitle('Changed')
    fireEvent.click(screen.getByText('save'))
    fireEvent.click(screen.getByText('other'))
    expect(await screen.findByText('other page')).toBeTruthy()
  })
})
