import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { DEFAULT_CARDS, useSettings } from '../lib/settings'
import { speed } from '../lib/units'

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { settings, update } = useSettings()
  const g = settings.gust
  const field = (key: keyof typeof g, label: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="range"
          min={10}
          max={120}
          step={5}
          value={g[key]}
          onChange={(e) => update({ gust: { ...g, [key]: Number(e.target.value) } })}
          className="w-28 accent-sky-500"
        />
        <span className="w-16 text-right tabular-nums">{speed(g[key], settings.units)}</span>
      </span>
    </label>
  )

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="glass w-full max-w-md space-y-5 p-5 text-slate-800 dark:text-slate-100"
            initial={{ y: 30 }}
            animate={{ y: 0 }}
            exit={{ y: 30 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('settings.title')}
          >
            <h2 className="text-lg font-semibold">{t('settings.title')}</h2>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('settings.gusts')}</h3>
              <p className="text-xs opacity-70">{t('settings.gustsHelp')}</p>
              {field('breezy', t('settings.breezy'))}
              {field('strong', t('settings.strong'))}
              {field('dangerous', t('settings.dangerous'))}
            </section>
            <section>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold">{t('settings.dryWindow')}</span>
                <select
                  value={settings.dryWindowMin}
                  onChange={(e) => update({ dryWindowMin: Number(e.target.value) })}
                  className="rounded-lg bg-white/70 px-2 py-1 dark:bg-white/10"
                >
                  {[15, 30, 45, 60, 90, 120].map((n) => (
                    <option key={n} value={n}>
                      {t('settings.minutes', { n })}
                    </option>
                  ))}
                </select>
              </label>
            </section>
            <section>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold">{t('settings.lens')}</span>
                <select
                  value={settings.lens}
                  onChange={(e) => update({ lens: e.target.value as typeof settings.lens })}
                  className="rounded-lg bg-white/70 px-2 py-1 dark:bg-white/10"
                >
                  <option value="hover">{t('settings.lensHover')}</option>
                  <option value="press">{t('settings.lensPress')}</option>
                  <option value="off">{t('settings.lensOff')}</option>
                </select>
              </label>
              <p className="mt-1 text-xs opacity-70">{t('settings.lensHelp')}</p>
            </section>
            <div className="flex justify-between">
              <button onClick={() => update({ cardOrder: DEFAULT_CARDS })} className="chip bg-white/50 dark:bg-white/10">
                {t('settings.resetLayout')}
              </button>
              <button onClick={onClose} className="chip bg-sky-500 px-4 text-white">
                {t('settings.done')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
