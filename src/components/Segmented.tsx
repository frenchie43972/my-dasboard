import { motion } from 'framer-motion'
import { useId } from 'react'

interface Option<T extends string> {
  value: T
  label: string
}

/** Segmented control whose selection pill glides between options like a drop of liquid. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  role = 'group',
}: {
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  role?: 'group' | 'tablist'
}) {
  const id = useId()
  return (
    <div className="seg" role={role} aria-label={label}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role={role === 'tablist' ? 'tab' : undefined}
            aria-pressed={active}
            aria-selected={role === 'tablist' ? active : undefined}
            onClick={() => onChange(o.value)}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="seg-thumb"
                transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
              />
            )}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
