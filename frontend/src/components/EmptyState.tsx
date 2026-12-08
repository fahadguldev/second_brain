import { motion, useReducedMotion } from 'motion/react'

const starterQuestions = [
  'Job karni chahiye ya MS computer science?',
  'Python ML ya JavaScript web development?',
  'Does a university degree really matter for software engineers?',
  'What are the most common AWS production mistakes to avoid?',
]

const EASE = [0.16, 1, 0.3, 1] as const

export function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  const reduce = useReducedMotion()

  return (
    <div className="flex min-h-full flex-col justify-center pb-10 pt-6 sm:pt-12">
      <motion.h1
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}
        className="max-w-[14ch] text-balance font-display text-[2.6rem] font-semibold leading-[0.98] tracking-[-0.035em] text-ink sm:text-[3.75rem]"
      >
        What do you want to ask Fahad?
      </motion.h1>

      <motion.p
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.3 }}
        className="mt-5 max-w-[46ch] font-serif text-[16.5px] leading-[1.65] text-muted"
      >
        Career moves, tech stacks, cloud and studies. Answers come from his
        videos and notes, in his own words. Write in English, Urdu or
        Hinglish.
      </motion.p>

      <div className="mt-10">
        <p className="pb-1 text-[13px] font-medium text-faint">
          Questions people often start with
        </p>
        <ul>
          {starterQuestions.map((question, i) => (
            <motion.li
              key={question}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.45 + i * 0.07 }}
            >
              <button
                type="button"
                onClick={() => onPick(question)}
                className="group flex min-h-[44px] w-full items-end border-b border-line pb-2 pt-3 text-left font-serif text-[17px] leading-snug text-ink/85 transition-colors hover:border-accent hover:text-accent focus-visible:border-accent focus-visible:text-accent focus-visible:outline-none"
              >
                {question}
              </button>
            </motion.li>
          ))}
        </ul>
        {/* The page keeps going: a few blank rules that fade out. */}
        <div
          aria-hidden="true"
          className="ruled h-[132px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />
      </div>
    </div>
  )
}
