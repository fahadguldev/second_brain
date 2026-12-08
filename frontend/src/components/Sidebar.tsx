import { useMemo, useState } from 'react'
import { MagnifyingGlass, NotePencil, X } from '@phosphor-icons/react'
import { BrandBlock } from './BrandMark'
import type { Conversation } from '../types'

export interface SidebarProps {
  turnCount: number
  onSuggest: (text: string) => void
  conversations: Conversation[]
  activeConversationId: string | null
  onSelectConversation: (id: string) => void
  onNewConversation: () => void
}

type Group = { label: string; items: Conversation[] }

function groupByDay(conversations: Conversation[]): Group[] {
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const day = 86_400_000
  const buckets: Group[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Earlier this week', items: [] },
    { label: 'Older', items: [] },
  ]
  for (const c of conversations) {
    const t = new Date(c.updated_at || c.created_at).getTime()
    const diff = startOfToday.getTime() - t
    if (Number.isNaN(t) || diff > 6 * day) buckets[3].items.push(c)
    else if (diff <= 0) buckets[0].items.push(c)
    else if (diff <= day) buckets[1].items.push(c)
    else buckets[2].items.push(c)
  }
  return buckets.filter(b => b.items.length > 0)
}

export function Sidebar({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
}: SidebarProps) {
  const [filterQuery, setFilterQuery] = useState('')

  const groups = useMemo(() => {
    const q = filterQuery.trim().toLowerCase()
    const list = q
      ? conversations.filter(c => c.title.toLowerCase().includes(q))
      : conversations
    return groupByDay(list)
  }, [conversations, filterQuery])

  return (
    <aside className="flex h-full flex-col border-r border-line bg-sunken/50 px-4 pb-4 pt-5">
      <div className="px-1">
        <BrandBlock />
      </div>

      <button
        type="button"
        onClick={onNewConversation}
        className="mt-6 flex h-10 w-full items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3 text-[14px] font-medium text-ink transition-colors hover:border-accent hover:text-accent active:translate-y-px"
      >
        <NotePencil size={17} weight="regular" className="text-accent" />
        New conversation
      </button>

      {conversations.length > 2 && (
        <div className="relative mt-3">
          <MagnifyingGlass
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={filterQuery}
            onChange={e => setFilterQuery(e.target.value)}
            placeholder="Find a conversation"
            aria-label="Find a conversation"
            className="h-9 w-full rounded-lg border border-transparent bg-raised/70 pl-8 pr-8 text-[13px] text-ink placeholder:text-faint focus:border-accent/60 focus:bg-surface focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-muted hover:text-ink"
            >
              <X size={12} weight="bold" />
            </button>
          )}
        </div>
      )}

      <nav
        aria-label="Past conversations"
        className="-mx-1 mt-5 min-h-0 flex-1 overflow-y-auto px-1"
      >
        {conversations.length === 0 ? (
          <p className="px-1 text-[13px] leading-relaxed text-muted">
            Your conversations will be listed here, so you can come back to
            any answer later.
          </p>
        ) : groups.length === 0 ? (
          <p className="px-1 text-[13px] text-muted">
            No conversation matches &ldquo;{filterQuery}&rdquo;.
          </p>
        ) : (
          groups.map(group => (
            <div key={group.label} className="mb-5 last:mb-0">
              <h2 className="px-2 pb-1.5 text-[12px] font-medium text-faint">
                {group.label}
              </h2>
              <ul className="space-y-px">
                {group.items.map(conversation => {
                  const isActive = activeConversationId === conversation.id
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conversation.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative block w-full truncate rounded-md py-1.5 pl-3 pr-2 text-left text-[13.5px] transition-colors ${
                          isActive
                            ? 'bg-surface font-medium text-ink shadow-soft'
                            : 'text-muted hover:bg-raised/70 hover:text-ink'
                        }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-margin"
                          />
                        )}
                        {conversation.title}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </nav>

      <p className="mt-4 border-t border-line px-1 pt-3 text-[12px] leading-snug text-faint">
        Answers come from Fahad&apos;s own videos and notes.
      </p>
    </aside>
  )
}
