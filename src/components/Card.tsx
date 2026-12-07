import { motion } from 'framer-motion'
import { GripVertical, RotateCw } from 'lucide-react'
import { createContext, useContext, useRef, type ReactNode } from 'react'
import { WaterSurface } from './WaterSurface'
import { useTranslation } from 'react-i18next'
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'

export interface DragHandleProps {
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
  setActivatorNodeRef: (el: HTMLElement | null) => void
}

interface Props {
  title: string
  icon?: ReactNode
  actions?: ReactNode
  handle?: DragHandleProps
  children: ReactNode
  className?: string
}

/** True inside a panel that groups several cards: they draw as inner sections, without drag handles. */
export const NestedCard = createContext(false)

export function Card({ title, icon, actions, handle, children, className = '' }: Props) {
  const { t } = useTranslation()
  const nested = useContext(NestedCard)
  if (nested) handle = undefined
  const ref = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  return (
    <motion.section
      ref={ref}
      initial={{ opacity: 0, y: nested ? 0 : 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={nested ? undefined : { y: -2, scale: 1.004 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      className={`${nested ? 'glass-inset p-3 sm:p-4' : 'glass p-4 sm:p-5'} flex h-full flex-col ${className}`}
    >
      {!nested && <WaterSurface host={ref} content={contentRef} />}
      <div ref={contentRef} className="flex min-h-0 flex-1 flex-col">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        {icon && <span className="text-sky-600 dark:text-sky-300">{icon}</span>}
        <h2 className="flex-1 truncate text-sm font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-300">
          {title}
        </h2>
        {actions && <div className="order-last w-full sm:order-none sm:w-auto">{actions}</div>}
        {handle && (
          <button
            ref={handle.setActivatorNodeRef}
            {...handle.attributes}
            {...handle.listeners}
            className="cursor-grab touch-none rounded-lg p-1 text-slate-500 hover:bg-white/40 active:cursor-grabbing dark:text-slate-400 dark:hover:bg-white/10"
            aria-label={t('app.dragHint')}
            title={t('app.dragHint')}
          >
            <GripVertical size={18} />
          </button>
        )}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
      </div>
    </motion.section>
  )
}

/** Shown inside a card when its source fails and there is no saved data. */
export function Unavailable({ onRetry, detail }: { onRetry?: () => void; detail?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-slate-600 dark:text-slate-400">
      <p>{t('app.unavailable')}</p>
      {detail && <p className="text-xs opacity-70">{detail}</p>}
      {onRetry && (
        <button onClick={onRetry} className="chip bg-white/50 dark:bg-white/10">
          <RotateCw size={12} /> {t('app.retry')}
        </button>
      )}
    </div>
  )
}

export function Skeleton({ className = 'h-32' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-white/40 dark:bg-white/5 ${className}`} />
}
