import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ClosedCaptioning, X } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import type { CallState } from '../hooks/useVoiceCall'
import { VoiceVisualizer } from './voice/VoiceVisualizer'
import { VoiceControlsDock } from './voice/VoiceControlsDock'
import { BrandMark } from './BrandMark'

export interface VoiceCallModalProps {
  isOpen: boolean
  callState: CallState
  duration: number
  isMuted: boolean
  currentTranscript: string
  lastAIResponse: string
  error: string | null
  provider?: string
  onEndCall: () => void
  onToggleMute: () => void
  onInterrupt: () => void
  onSendTextMessage: (text: string) => void
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

export function VoiceCallModal({
  isOpen,
  callState,
  duration,
  isMuted,
  currentTranscript,
  lastAIResponse,
  error,
  onEndCall,
  onToggleMute,
  onInterrupt,
  onSendTextMessage,
}: VoiceCallModalProps) {
  const [showSubtitles, setShowSubtitles] = useState(true)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [inputText, setInputText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isChatOpen) {
      setTimeout(() => inputRef.current?.focus(), 60)
    }
  }, [isChatOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement).tagName
      if (e.key === 'Escape') {
        if (isChatOpen) {
          setIsChatOpen(false)
        } else {
          onEndCall()
        }
      } else if (
        e.code === 'Space' &&
        targetTag !== 'TEXTAREA' &&
        targetTag !== 'INPUT'
      ) {
        e.preventDefault()
        onToggleMute()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, isChatOpen, onEndCall, onToggleMute])

  if (!isOpen) return null

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = inputText.trim()
    if (!trimmed) return
    onSendTextMessage(trimmed)
    setInputText('')
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label="Voice call with Fahad"
        // Calls always use the night palette, whatever the page theme.
        className="dark fixed inset-0 z-50 flex select-none flex-col bg-bg px-5 pb-6 pt-5 text-ink sm:px-10 sm:pb-10"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandMark size={36} />
            <div className="leading-tight">
              <h2 className="font-display text-[16px] font-semibold tracking-tight">Fahad Gul</h2>
              <p className="text-[13px] tabular-nums text-muted">
                On a call, {formatDuration(duration)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSubtitles(prev => !prev)}
              aria-pressed={showSubtitles}
              aria-label={showSubtitles ? 'Hide captions' : 'Show captions'}
              title={showSubtitles ? 'Hide captions' : 'Show captions'}
              className={`grid h-10 w-10 place-items-center rounded-full transition-colors ${
                showSubtitles ? 'bg-raised text-ink' : 'text-muted hover:bg-raised hover:text-ink'
              }`}
            >
              <ClosedCaptioning size={20} weight={showSubtitles ? 'fill' : 'regular'} />
            </button>
            <button
              type="button"
              onClick={onEndCall}
              aria-label="Close and end call"
              className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center">
          <VoiceVisualizer callState={callState} isMuted={isMuted} />

          {error && (
            <p className="mt-3 max-w-md text-center text-[14px] font-medium text-danger">
              {error}
            </p>
          )}

          {showSubtitles && (
            <div className="mt-8 min-h-[84px] w-full max-w-xl px-2 text-center" aria-live="polite">
              {callState === 'speaking' && lastAIResponse ? (
                <motion.p
                  key="response"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="line-clamp-3 font-serif text-[19px] leading-[1.55] text-ink/90 sm:text-[21px]"
                >
                  <span className="mr-2 font-display text-[14px] font-semibold text-accent">Fahad</span>
                  {lastAIResponse}
                </motion.p>
              ) : currentTranscript ? (
                <motion.p
                  key="transcript"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="line-clamp-2 font-serif text-[19px] leading-[1.55] text-ink/75 sm:text-[21px]"
                >
                  <span className="mr-2 font-display text-[14px] font-semibold text-muted">You</span>
                  {currentTranscript}
                </motion.p>
              ) : callState === 'listening' && !isMuted ? (
                <p className="text-[14px] text-muted">
                  Go ahead and talk, or press Type to write your question.
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div className="mx-auto w-full max-w-md">
          <AnimatePresence>
            {isChatOpen && (
              <motion.form
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.16 }}
                onSubmit={handleSendMessage}
                className="mb-6 flex items-center gap-2 rounded-2xl border border-line-strong bg-surface p-1.5 focus-within:border-accent"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={inputText}
                  onChange={e => setInputText(e.target.value)}
                  placeholder="Type your question"
                  aria-label="Type your question"
                  className="flex-1 bg-transparent px-3 py-2 text-[16px] text-ink placeholder:text-faint outline-none"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  aria-label="Send question"
                  className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp size={18} weight="bold" />
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          <VoiceControlsDock
            callState={callState}
            isMuted={isMuted}
            isChatOpen={isChatOpen}
            onToggleMute={onToggleMute}
            onToggleChat={() => setIsChatOpen(prev => !prev)}
            onInterrupt={onInterrupt}
            onEndCall={onEndCall}
          />

          <p className="mt-5 hidden text-center text-[12px] text-faint sm:block">
            Space mutes your mic. Esc ends the call.
          </p>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
