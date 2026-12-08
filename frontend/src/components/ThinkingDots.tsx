import { motion, useReducedMotion } from 'motion/react'

export function ThinkingDots() {
  const reduce = useReducedMotion()
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {[0, 1, 2].map(i => (
        <motion.span
          key={i}
          animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2, ease: 'easeInOut' }}
          className="h-1.5 w-1.5 rounded-full bg-accent"
        />
      ))}
    </span>
  )
}
