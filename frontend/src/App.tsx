import { Suspense, useEffect, useMemo, useState } from 'react'
import { lazy } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useChat } from './hooks/useChat'
import { useTheme } from './hooks/useTheme'
import { useVoicePlayer } from './hooks/useVoicePlayer'
import { useVoiceCall } from './hooks/useVoiceCall'
import { Sidebar } from './components/Sidebar'
import { Header } from './components/Header'
import { Composer } from './components/Composer'
import { EmptyState } from './components/EmptyState'
import { MessageBubble } from './components/MessageBubble'
import { VoiceCallModal } from './components/VoiceCallModal'
import { ScrollToBottomButton } from './components/ui/ScrollToBottomButton'

// Split the admin console out of the chat bundle: visitors to / only
// download the chat UI, /admin loads this chunk on demand.
const AdminApp = lazy(() =>
  import('./components/AdminApp').then(m => ({ default: m.AdminApp }))
)

function ChatApp() {
  const {
    messages,
    conversations,
    activeConversationId,
    isThinking,
    isLoading,
    sendMessage,
    selectConversation,
    newConversation,
    scrollRef,
  } = useChat()
  const { theme, toggle } = useTheme()
  const {
    playingId,
    loadingId,
    errorId,
    errorMessage,
    play: playVoice,
    stop: stopVoice,
  } = useVoicePlayer()

  const voiceCall = useVoiceCall({
    onSendMessage: sendMessage,
    isThinking,
  })

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showScrollBottom, setShowScrollBottom] = useState(false)

  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen])

  const reduceMotion = useReducedMotion()
  const turns = messages.filter(m => m.role === 'user').length

  // Number each question in order, for the margin of the page.
  const questionNumbers = useMemo(() => {
    const map = new Map<string, number>()
    let n = 0
    for (const m of messages) if (m.role === 'user') map.set(m.id, ++n)
    return map
  }, [messages])

  const focusComposer = () => {
    document.querySelector('textarea')?.focus()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        focusComposer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140
    setShowScrollBottom(!isNearBottom && messages.length > 2)
  }

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      })
    }
  }

  const handlePick = (text: string) => {
    stopVoice()
    void sendMessage(text)
  }

  const closeSidebar = () => setSidebarOpen(false)
  const handleSelectConversation = (id: string) => {
    stopVoice()
    selectConversation(id)
    closeSidebar()
  }
  const handleNewConversation = () => {
    stopVoice()
    newConversation()
    closeSidebar()
  }

  const sidebar = (
    <Sidebar
      turnCount={turns}
      onSuggest={handlePick}
      conversations={conversations}
      activeConversationId={activeConversationId}
      onSelectConversation={handleSelectConversation}
      onNewConversation={handleNewConversation}
    />
  )

  return (
    <div className="h-[100dvh] overflow-hidden bg-bg text-ink">
      {/* Mobile Drawer with Animated Backdrop & Spring Slide */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-ink/40"
              onClick={closeSidebar}
              aria-hidden
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              className="absolute inset-y-0 left-0 w-[300px] max-w-[85vw] overflow-y-auto bg-bg shadow-lift"
            >
              {sidebar}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop Layout Grid */}
      <div className="grid h-full w-full grid-cols-1 overflow-hidden lg:grid-cols-[272px_minmax(0,1fr)]">
        <div className="hidden lg:flex lg:flex-col lg:overflow-y-auto">
          {sidebar}
        </div>

        <main className="relative flex h-full min-h-0 flex-col overflow-hidden">
          <Header
            isThinking={isThinking}
            theme={theme}
            onToggleTheme={toggle}
            onMenu={() => setSidebarOpen(true)}
            onStartCall={voiceCall.startCall}
            onFocusSearch={focusComposer}
          />

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-6"
          >
            {/* One page of the notebook: red margin rule on the left,
                question numbers sit in the margin. */}
            <div className="relative mx-auto flex min-h-full max-w-[46rem] flex-col pb-8 pl-10 pr-1 pt-8 sm:pl-20 sm:pt-12">
              <motion.span
                aria-hidden="true"
                initial={reduceMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.9, ease: [0.65, 0, 0.35, 1] }}
                className="margin-rule left-7 origin-top sm:left-[60px]"
              />

              {isLoading ? (
                <p className="m-auto text-[14px] text-muted">Opening your conversation…</p>
              ) : messages.length === 0 ? (
                <EmptyState onPick={handlePick} />
              ) : (
                <>
                  {messages.map(msg => (
                    <MessageBubble
                      key={msg.id}
                      msg={msg}
                      questionNumber={questionNumbers.get(msg.id)}
                      onPlayVoice={playVoice}
                      isPlayingVoice={playingId === msg.id}
                      isVoiceLoading={loadingId === msg.id}
                      voiceError={errorId === msg.id ? errorMessage : null}
                    />
                  ))}

                  {turns > 0 && !isThinking && (
                    <div className="mt-14 border-t border-dashed border-line pt-5">
                      <button
                        type="button"
                        onClick={handleNewConversation}
                        className="text-[14px] font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                      >
                        Start a new conversation
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Floating Scroll to Bottom Button */}
          <ScrollToBottomButton
            visible={showScrollBottom}
            onClick={scrollToBottom}
          />

          <Composer onSend={handlePick} disabled={isThinking} />
        </main>
      </div>

      {/* 1-on-1 Voice Call Modal Overlay */}
      <VoiceCallModal
        isOpen={voiceCall.isCallActive}
        callState={voiceCall.callState}
        duration={voiceCall.duration}
        isMuted={voiceCall.isMuted}
        currentTranscript={voiceCall.currentTranscript}
        lastAIResponse={voiceCall.lastAIResponse}
        error={voiceCall.error}
        provider={voiceCall.provider}
        onEndCall={voiceCall.endCall}
        onToggleMute={voiceCall.toggleMute}
        onInterrupt={voiceCall.interrupt}
        onSendTextMessage={voiceCall.sendTextMessage}
      />
    </div>
  )
}

export default function App() {
  if (!window.location.pathname.startsWith('/admin')) return <ChatApp />
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[100dvh] place-items-center bg-bg text-[14px] text-muted">
          Loading admin…
        </div>
      }
    >
      <AdminApp />
    </Suspense>
  )
}
