import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { ArrowUp, Microphone } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { AudioWaveform } from './ui/AudioWaveform'

export interface ComposerProps {
  onSend: (text: string) => void
  disabled: boolean
}

export function Composer({ onSend, disabled }: ComposerProps) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  const handleTranscript = useCallback((transcript: string) => {
    setValue(prev => {
      const separator = prev && !prev.endsWith(' ') ? ' ' : ''
      return `${prev}${separator}${transcript}`.trimStart()
    })
  }, [])

  const { isListening, isSupported, toggleListening } = useVoiceInput({
    onTranscript: handleTranscript,
  })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [value])

  const submit = () => {
    const trimmed = value.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setValue('')
    ref.current?.focus()
  }

  const hasText = Boolean(value.trim())

  return (
    <div className="relative bg-gradient-to-t from-bg via-bg to-bg/0 px-3 pb-3 pt-4 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-[46rem] sm:pl-20">
        <div
          className={`flex items-end gap-1.5 rounded-2xl border bg-surface p-2 shadow-lift transition-colors ${
            isListening
              ? 'border-margin ring-4 ring-margin/15'
              : disabled
              ? 'border-line'
              : 'border-line-strong focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15'
          }`}
        >
          <textarea
            ref={ref}
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            rows={1}
            placeholder={isListening ? 'Listening, speak now…' : 'Ask Fahad a question'}
            aria-label="Your question"
            disabled={disabled}
            className="max-h-44 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-[11px] text-[16px] leading-[1.4] text-ink outline-none placeholder:text-faint disabled:opacity-60"
          />

          {isSupported && (
            <motion.button
              type="button"
              onClick={toggleListening}
              disabled={disabled}
              whileTap={{ scale: 0.94 }}
              aria-label={isListening ? 'Stop dictating' : 'Dictate your question'}
              aria-pressed={isListening}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                isListening
                  ? 'bg-margin text-white'
                  : 'text-muted hover:bg-raised hover:text-ink'
              }`}
            >
              {isListening ? (
                <AudioWaveform isPlaying barCount={3} size="sm" color="bg-white" />
              ) : (
                <Microphone size={19} />
              )}
            </motion.button>
          )}

          <motion.button
            type="button"
            onClick={submit}
            disabled={disabled || !hasText}
            whileTap={{ scale: 0.94 }}
            aria-label="Send question"
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${
              hasText && !disabled
                ? 'bg-accent text-accent-ink hover:brightness-110'
                : 'cursor-not-allowed bg-raised text-faint'
            }`}
          >
            <ArrowUp size={19} weight="bold" />
          </motion.button>
        </div>

        <p className="mt-2 hidden text-center text-[12px] text-faint sm:block">
          {isListening
            ? 'Listening. Press the mic again when you’re done.'
            : 'Enter to send. Shift + Enter for a new line.'}
        </p>
      </div>
    </div>
  )
}
