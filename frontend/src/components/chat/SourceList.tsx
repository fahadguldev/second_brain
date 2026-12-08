import { useState } from 'react'
import { CaretDown, FileText } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import type { ChatMessage, SourceItem } from '../../types'

function sourceMetadata(item: SourceItem) {
  return item.payload?.metadata ?? item.metadata
}

function sourceLabel(item: SourceItem): string {
  const type = sourceMetadata(item)?.source?.type
  if (!type) return 'Note'
  const short = type.replace(/_/g, ' ')
  const label = short.charAt(0).toUpperCase() + short.slice(1)
  return label.length > 32 ? label.slice(0, 32) + '…' : label
}

function scorePct(score?: number): string {
  if (typeof score !== 'number') return ''
  return `${Math.round(score * 100)}%`
}

export function SourceList({
  sources,
}: {
  sources: NonNullable<ChatMessage['info']>['sources']
}) {
  const [open, setOpen] = useState(false)
  if (!sources || sources.length === 0) return null

  const count = sources.length

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-faint transition-colors hover:text-ink"
      >
        <FileText size={14} />
        Based on {count} {count === 1 ? 'source' : 'sources'} from Fahad’s notes
        <CaretDown
          size={12}
          className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ol
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-2 overflow-hidden border-l border-line pl-4"
          >
            {sources.map((s, i) => (
              <li
                key={i}
                className="flex items-baseline justify-between gap-4 border-b border-line/70 py-1.5 text-[13px] text-muted last:border-b-0"
              >
                <span className="truncate">{sourceLabel(s)}</span>
                {typeof s.score === 'number' && (
                  <span className="shrink-0 tabular-nums text-faint" title="How closely this source matches your question">
                    {scorePct(s.score)} match
                  </span>
                )}
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  )
}
