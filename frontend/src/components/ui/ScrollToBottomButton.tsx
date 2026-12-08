import { ArrowDown } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'

interface ScrollToBottomButtonProps {
  visible: boolean
  onClick: () => void
}

export function ScrollToBottomButton({
  visible,
  onClick,
}: ScrollToBottomButtonProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={onClick}
          initial={{ opacity: 0, y: 12, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: 12, x: '-50%' }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          aria-label="Scroll to newest messages"
          title="Scroll to bottom"
          className="absolute bottom-[7.5rem] left-1/2 z-30 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink shadow-lift transition-colors hover:border-accent hover:text-accent"
        >
          <ArrowDown size={14} weight="bold" />
          <span>Latest answer</span>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
