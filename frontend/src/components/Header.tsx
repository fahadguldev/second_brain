import { List, MoonStars, PhoneCall, Sun } from '@phosphor-icons/react'
import { BrandMark } from './BrandMark'

export interface HeaderProps {
  isThinking: boolean
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onMenu?: () => void
  onStartCall?: () => void
  onFocusSearch?: () => void
}

export function Header({
  isThinking,
  theme,
  onToggleTheme,
  onMenu,
  onStartCall,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-bg/85 px-3 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        {onMenu && (
          <button
            type="button"
            onClick={onMenu}
            aria-label="Open conversations"
            className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink lg:hidden"
          >
            <List size={19} />
          </button>
        )}
        <div className="flex items-center gap-2 lg:hidden">
          <BrandMark size={26} />
          <span className="truncate font-display text-[15px] font-semibold tracking-tight">
            Fahad&apos;s second brain
          </span>
        </div>

        <p
          role="status"
          aria-live="polite"
          className={`hidden items-center gap-2 text-[13px] text-muted transition-opacity lg:flex ${
            isThinking ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          {isThinking ? 'Looking through Fahad’s notes…' : ''}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {onStartCall && (
          <button
            type="button"
            onClick={onStartCall}
            aria-label="Start a voice call with Fahad"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-accent pl-3 pr-4 text-[13.5px] font-semibold text-accent-ink transition-[filter,transform] hover:brightness-110 active:translate-y-px"
          >
            <PhoneCall size={16} weight="fill" />
            <span>
              Call<span className="hidden sm:inline"> Fahad</span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          {theme === 'dark' ? <Sun size={18} /> : <MoonStars size={18} />}
        </button>
      </div>
    </header>
  )
}
