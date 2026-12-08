import type { ChatMessage } from '../../types'

export function MetaRow({ info }: { info: NonNullable<ChatMessage['info']> }) {
  if (typeof info.latency !== 'number') return null
  return (
    <span
      className="ml-2 text-[12px] tabular-nums text-faint"
      title={info.model ? `Answered by ${info.model}` : undefined}
    >
      Answered in {info.latency.toFixed(1)}s
    </span>
  )
}
