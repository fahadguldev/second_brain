import { MicrophoneSlash } from '@phosphor-icons/react'
import { motion, useReducedMotion } from 'motion/react'
import type { CallState } from '../../hooks/useVoiceCall'
import { AudioWaveform } from '../ui/AudioWaveform'

interface VoiceVisualizerProps {
  callState: CallState
  isMuted: boolean
}

const STATUS: Record<CallState, string> = {
  connecting: 'Connecting…',
  listening: 'Listening to you',
  processing: 'Fahad is thinking',
  speaking: 'Fahad is speaking',
}

/**
 * Fahad's monogram with rings that breathe while he talks or listens.
 * Blue ink = Fahad speaking, white = you, amber = thinking, red = muted.
 */
export function VoiceVisualizer({ callState, isMuted }: VoiceVisualizerProps) {
  const reduce = useReducedMotion()
  const muted = isMuted && callState === 'listening'

  const tone = muted
    ? 'text-margin'
    : callState === 'speaking'
    ? 'text-accent'
    : callState === 'processing'
    ? 'text-warn'
    : 'text-ink'

  const active = !reduce && (callState === 'speaking' || (callState === 'listening' && !isMuted))

  return (
    <div className="flex flex-col items-center">
      <div className={`relative grid h-64 w-64 place-items-center sm:h-80 sm:w-80 ${tone}`}>
        {[0, 1, 2].map(i => (
          <motion.span
            key={i}
            aria-hidden="true"
            className="absolute rounded-full border border-current"
            style={{ inset: `${i * 10}%` }}
            animate={
              active
                ? { scale: [1, 1.06, 1], opacity: [0.12 + i * 0.1, 0.35 + i * 0.12, 0.12 + i * 0.1] }
                : { scale: 1, opacity: 0.12 + i * 0.08 }
            }
            transition={
              active
                ? { repeat: Infinity, duration: callState === 'speaking' ? 1.4 : 2.4, delay: i * 0.18, ease: 'easeInOut' }
                : { duration: 0.4 }
            }
          />
        ))}

        <div className="relative grid h-36 w-36 place-items-center rounded-full bg-surface sm:h-40 sm:w-40">
          {muted ? (
            <MicrophoneSlash size={40} weight="fill" />
          ) : callState === 'speaking' ? (
            <AudioWaveform isPlaying barCount={7} size="md" color="bg-accent" />
          ) : (
            <span className="font-display text-[44px] font-semibold tracking-[-0.04em] text-ink sm:text-[52px]">
              FG
            </span>
          )}
          {callState === 'processing' && (
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-2 border-transparent border-t-warn"
              animate={reduce ? undefined : { rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
            />
          )}
        </div>
      </div>

      <p role="status" aria-live="polite" className={`mt-4 text-[15px] font-medium ${tone}`}>
        {muted ? 'Your microphone is muted' : STATUS[callState]}
      </p>
    </div>
  )
}
