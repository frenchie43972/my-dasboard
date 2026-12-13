import { AnimatePresence, motion } from 'framer-motion'
import { Check, Pencil, ShoppingCart, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { fmtTime } from '../../lib/format'
import { useSettings } from '../../lib/settings'
import type { Item } from './ops'
import { useShopping } from './useShopping'

/** Header button (with a count of things still to buy) that opens the shared shopping list. */
export function ShoppingButton() {
  const { t } = useTranslation()
  const list = useShopping()
  const [open, setOpen] = useState(false)
  const left = list.items.filter((i) => !i.done).length

  // Escape closes the panel (but only cancels an edit when one is open).
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement).dataset.editing) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        className="glass-pill icon-btn relative"
        onClick={() => {
          setOpen(true)
          void list.sync()
        }}
        aria-label={t('shopping.open')}
        title={t('shopping.open')}
      >
        <ShoppingCart size={17} />
        {left > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[1.1rem] rounded-full bg-sky-500 px-1 text-center text-[10px] leading-[1.1rem] font-bold text-white">
            {left}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              className="glass flex max-h-[85vh] w-full max-w-md flex-col gap-4 p-5 text-slate-800 dark:text-slate-100"
              initial={{ y: 30 }}
              animate={{ y: 0 }}
              exit={{ y: 30 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label={t('shopping.title')}
            >
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-sky-600 dark:text-sky-300" />
                <h2 className="flex-1 text-sm font-semibold tracking-wide uppercase">{t('shopping.title')}</h2>
                <button className="icon-btn rounded-lg hover:bg-white/30" onClick={() => setOpen(false)} aria-label={t('shopping.close')}>
                  <X size={18} />
                </button>
              </div>
              {list.status === 'off' ? (
                <p className="text-sm opacity-80">{t('shopping.notSetUp')}</p>
              ) : list.status === 'passcode' ? (
                <Passcode onSubmit={list.setPass} />
              ) : (
                <Body list={list} />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function Passcode({ onSubmit }: { onSubmit: (code: string) => void }) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (code.trim()) onSubmit(code.trim())
      }}
    >
      <p className="text-sm opacity-80">{t('shopping.passcodeHelp')}</p>
      <div className="flex gap-2">
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="glass-inset min-w-0 flex-1 px-3 py-2 outline-none"
          aria-label={t('shopping.passcode')}
          placeholder={t('shopping.passcode')}
        />
        <button className="chip bg-sky-500 px-4 text-white">{t('shopping.unlock')}</button>
      </div>
    </form>
  )
}

function Body({ list }: { list: ReturnType<typeof useShopping> }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const [text, setText] = useState('')
  const ticked = list.items.filter((i) => i.done).length

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    list.add(v)
    setText('')
  }

  const status =
    list.status === 'syncing'
      ? t('shopping.syncing')
      : list.status === 'offline'
        ? t('shopping.offline', { n: list.waiting })
        : list.status === 'locked'
          ? t('shopping.locked')
          : list.status === 'full'
            ? t('shopping.full')
            : list.synced
              ? t('shopping.synced', { time: fmtTime(list.synced, settings.place.timezone, settings.lang) })
              : ''

  return (
    <>
      <form className="flex gap-2" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          className="glass-inset min-w-0 flex-1 px-3 py-2 outline-none"
          placeholder={t('shopping.addPlaceholder')}
          aria-label={t('shopping.addPlaceholder')}
        />
        <button className="chip bg-sky-500 px-4 text-white disabled:opacity-50" disabled={!text.trim()}>
          {t('shopping.add')}
        </button>
      </form>
      <ul className="-mx-1 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1">
        {list.items.length === 0 && <li className="py-6 text-center text-sm opacity-70">{t('shopping.empty')}</li>}
        <AnimatePresence initial={false}>
          {list.items.map((item) => (
            <Row key={item.id} item={item} list={list} />
          ))}
        </AnimatePresence>
      </ul>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="opacity-70" aria-live="polite">
          {status}
        </span>
        {ticked > 0 && (
          <button className="chip bg-white/50 dark:bg-white/10" onClick={list.clearDone}>
            {t('shopping.clearDone', { n: ticked })}
          </button>
        )}
      </div>
    </>
  )
}

function Row({ item, list }: { item: Item; list: ReturnType<typeof useShopping> }) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])

  const save = () => {
    const v = draft.trim()
    if (v && v !== item.text) list.edit(item.id, v)
    else setDraft(item.text)
    setEditing(false)
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 30 }}
      className="glass-inset flex items-center gap-2 px-2 py-1.5"
    >
      <button
        onClick={() => list.tick(item.id, !item.done)}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
          item.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-400 dark:border-slate-500'
        }`}
        aria-label={t(item.done ? 'shopping.untick' : 'shopping.tick', { item: item.text })}
        aria-pressed={item.done}
      >
        {item.done && <Check size={14} strokeWidth={3} />}
      </button>
      {editing ? (
        <input
          ref={input}
          data-editing="true"
          value={draft}
          maxLength={200}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') {
              setDraft(item.text)
              setEditing(false)
            }
          }}
          className="min-w-0 flex-1 rounded-md bg-white/60 px-2 py-1 outline-none dark:bg-black/20"
          aria-label={t('shopping.edit', { item: item.text })}
        />
      ) : (
        <button
          className={`min-w-0 flex-1 truncate py-1 text-left ${item.done ? 'line-through opacity-50' : ''}`}
          onClick={() => list.tick(item.id, !item.done)}
        >
          {item.text}
        </button>
      )}
      {!editing && (
        <button
          className="icon-btn rounded-lg opacity-60 hover:bg-white/30 hover:opacity-100"
          onClick={() => {
            setDraft(item.text)
            setEditing(true)
          }}
          aria-label={t('shopping.edit', { item: item.text })}
          title={t('shopping.edit', { item: item.text })}
        >
          <Pencil size={15} />
        </button>
      )}
      <button
        className="icon-btn rounded-lg opacity-60 hover:bg-white/30 hover:text-rose-600 hover:opacity-100"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => list.remove(item.id)}
        aria-label={t('shopping.delete', { item: item.text })}
        title={t('shopping.delete', { item: item.text })}
      >
        <Trash2 size={15} />
      </button>
    </motion.li>
  )
}
