import {
  HandPalm,
  Keyboard,
  Microphone,
  MicrophoneSlash,
  PhoneDisconnect,
} from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import type { CallState } from '../../hooks/useVoiceCall'

interface VoiceControlsDockProps {
  callState: CallState
  isMuted: boolean
  isChatOpen: boolean
  onToggleMute: () => void
  onToggleChat: () => void
  onInterrupt: () => void
  onEndCall: () => void
}

function Control({
  label,
  onClick,
  pressed,
  disabled,
  className,
  children,
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  className: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={pressed}
        aria-label={label}
        className={`grid h-14 w-14 place-items-center rounded-full transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-30 ${className}`}
      >
        {children}
      </button>
      <span aria-hidden="true" className="text-[12px] text-muted">
        {label}
      </span>
    </div>
  )
}

export function VoiceControlsDock({
  callState,
  isMuted,
  isChatOpen,
  onToggleMute,
  onToggleChat,
  onInterrupt,
  onEndCall,
}: VoiceControlsDockProps) {
  const neutral = 'bg-raised text-ink hover:bg-line-strong'
  return (
    <div className="flex items-start justify-center gap-5 sm:gap-7">
      <Control
        label={isMuted ? 'Unmute' : 'Mute'}
        onClick={onToggleMute}
        pressed={isMuted}
        className={isMuted ? 'bg-ink text-bg' : neutral}
      >
        {isMuted ? <MicrophoneSlash size={22} weight="fill" /> : <Microphone size={22} />}
      </Control>

      <Control
        label="Type"
        onClick={onToggleChat}
        pressed={isChatOpen}
        className={isChatOpen ? 'bg-ink text-bg' : neutral}
      >
        <Keyboard size={22} />
      </Control>

      <Control
        label="Interrupt"
        onClick={onInterrupt}
        disabled={callState !== 'speaking'}
        className={neutral}
      >
        <HandPalm size={22} />
      </Control>

      <Control
        label="End call"
        onClick={onEndCall}
        className="bg-[#D23B2F] text-white hover:bg-[#E0463A]"
      >
        <PhoneDisconnect size={24} weight="fill" />
      </Control>
    </div>
  )
}
