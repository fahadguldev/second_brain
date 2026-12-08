import {
  CircleNotch,
  Pause,
  SpeakerHigh,
  WarningCircle,
} from '@phosphor-icons/react'
import { motion, useReducedMotion } from 'motion/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatMessage } from '../types'
import { ThinkingDots } from './ThinkingDots'
import { AudioWaveform } from './ui/AudioWaveform'
import { CopyButton } from './ui/CopyButton'
import { MetaRow } from './chat/MetaRow'
import { SourceList } from './chat/SourceList'
import { VideoRecommendations } from './chat/VideoRecommendations'

export interface MessageBubbleProps {
  msg: ChatMessage
  /** 1-based position of this question in the conversation (user turns only). */
  questionNumber?: number
  onPlayVoice?: (messageId: string, text: string) => void
  isPlayingVoice?: boolean
  isVoiceLoading?: boolean
  voiceError?: string | null
}

const EASE = [0.16, 1, 0.3, 1] as const

export function MessageBubble({
  msg,
  questionNumber,
  onPlayVoice,
  isPlayingVoice = false,
  isVoiceLoading = false,
  voiceError = null,
}: MessageBubbleProps) {
  const reduce = useReducedMotion()

  if (msg.pending) {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        className="mt-4 flex items-center gap-3 font-serif text-[16px] italic text-muted"
      >
        <ThinkingDots />
        Looking through Fahad’s notes…
      </motion.div>
    )
  }

  // A question: set as a heading on the page, numbered in the margin.
  if (msg.role === 'user') {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className={`group relative ${
          questionNumber && questionNumber > 1 ? 'mt-12 border-t border-line pt-10' : 'mt-2'
        }`}
      >
        {questionNumber && (
          <span
            aria-hidden="true"
            className="absolute -left-10 w-7 pr-2 text-right font-display text-[15px] font-semibold leading-[25.65px] sm:leading-[28.35px] tabular-nums text-margin sm:-left-20 sm:w-[60px] sm:pr-3"
          >
            {questionNumber}
          </span>
        )}
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 whitespace-pre-wrap text-pretty font-display text-[19px] font-semibold leading-[1.35] tracking-[-0.01em] text-ink sm:text-[21px]">
            {msg.text}
          </h2>
          <CopyButton
            text={msg.text}
            title="Copy question"
            className="-mt-0.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          />
        </div>
      </motion.div>
    )
  }

  // An answer: Fahad's words, set in the reading serif.
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="mt-4 flex w-full flex-col"
    >
      {msg.error && (
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-danger">
          <WarningCircle size={15} weight="fill" />
          This answer didn’t come through. Ask the question again to retry.
        </p>
      )}

      <div
        className={`font-serif text-[16.5px] leading-[1.72] sm:text-[17px] ${
          msg.error ? 'text-muted' : 'text-ink/90'
        }`}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
            strong: ({ children }) => (
              <strong className="font-semibold text-ink">{children}</strong>
            ),
            em: ({ children }) => <em className="italic">{children}</em>,
            h1: ({ children }) => (
              <h3 className="mb-2 mt-6 font-display text-[18px] font-semibold text-ink first:mt-0">{children}</h3>
            ),
            h2: ({ children }) => (
              <h3 className="mb-2 mt-6 font-display text-[18px] font-semibold text-ink first:mt-0">{children}</h3>
            ),
            h3: ({ children }) => (
              <h4 className="mb-2 mt-5 font-display text-[16px] font-semibold text-ink first:mt-0">{children}</h4>
            ),
            ul: ({ children }) => (
              <ul className="mb-4 list-disc space-y-1.5 pl-5 marker:text-accent last:mb-0">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="mb-4 list-decimal space-y-1.5 pl-5 marker:font-display marker:text-[0.9em] marker:text-accent last:mb-0">{children}</ol>
            ),
            li: ({ children }) => <li className="pl-1">{children}</li>,
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent underline decoration-accent/40 underline-offset-[3px] transition-colors hover:decoration-accent"
              >
                {children}
              </a>
            ),
            code: ({ className, children, ...props }) => {
              const isInline = !className
              return isInline ? (
                <code
                  className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.84em] text-ink"
                  {...props}
                >
                  {children}
                </code>
              ) : (
                <pre className="my-4 overflow-x-auto rounded-lg border border-line bg-sunken/60 p-4 font-mono text-[13px] leading-relaxed text-ink">
                  <code className={className} {...props}>
                    {children}
                  </code>
                </pre>
              )
            },
            blockquote: ({ children }) => (
              <blockquote className="my-4 border-l-2 border-accent pl-4 italic text-muted">
                {children}
              </blockquote>
            ),
          }}
        >
          {msg.text}
        </ReactMarkdown>
      </div>

      {msg.info?.sources && msg.info.sources.length > 0 && (
        <div className="mt-5 space-y-3">
          <VideoRecommendations sources={msg.info.sources} />
          <SourceList sources={msg.info.sources} />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1 text-muted">
        {onPlayVoice && !msg.error && (
          <button
            type="button"
            onClick={() => onPlayVoice(msg.id, msg.text)}
            disabled={isVoiceLoading}
            aria-label={isPlayingVoice ? 'Pause' : 'Listen in Fahad’s voice'}
            className={`-ml-2 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors ${
              isPlayingVoice
                ? 'bg-accent-soft text-accent'
                : 'text-muted hover:bg-raised hover:text-ink'
            }`}
          >
            {isVoiceLoading ? (
              <>
                <CircleNotch size={14} className="animate-spin text-accent" />
                Preparing audio…
              </>
            ) : isPlayingVoice ? (
              <>
                <Pause size={14} weight="fill" />
                Pause
                <AudioWaveform isPlaying barCount={4} size="sm" />
              </>
            ) : (
              <>
                <SpeakerHigh size={15} />
                Listen in his voice
              </>
            )}
          </button>
        )}

        <CopyButton text={msg.text} title="Copy answer" />

        {msg.info && <MetaRow info={msg.info} />}

        {voiceError && (
          <span className="ml-2 max-w-[260px] truncate text-[12px] text-danger" title={voiceError}>
            {voiceError}
          </span>
        )}
      </div>
    </motion.div>
  )
}
