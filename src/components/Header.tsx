import { Moon, RotateCw, Settings as Cog, Sun } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fmtDateLong, fmtTime } from '../lib/format'
import { useRefresh } from '../lib/refresh'
import { useSettings } from '../lib/settings'
import { useNow } from '../lib/useNow'
import { useWeather } from '../widgets/weather/WeatherContext'
import { ShoppingButton } from '../widgets/shopping/ShoppingList'
import { PlaceSearch } from './PlaceSearch'
import { Segmented } from './Segmented'
import { SettingsPanel } from './SettingsPanel'

export function Header() {
  const { t } = useTranslation()
  const { settings, update } = useSettings()
  const { refresh } = useRefresh()
  const { forecast } = useWeather()
  const [showSettings, setShowSettings] = useState(false)
  const now = useNow(15_000)
  const tz = forecast.data?.timezone ?? settings.place.timezone
  const loading = forecast.loading

  return (
    <header className="mb-4 flex flex-wrap items-center gap-3">
      <div className="mr-auto min-w-0">
        <p className="text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl">{fmtTime(now, tz, settings.lang)}</p>
        <p className="text-sm text-white/80">{fmtDateLong(now, tz, settings.lang)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PlaceSearch />
        <div className="glass-pill p-1">
          <Segmented
            label="units"
            value={settings.units}
            onChange={(units) => update({ units })}
            options={[
              { value: 'us', label: t('app.units.us') },
              { value: 'metric', label: t('app.units.metric') },
            ]}
          />
        </div>
        <div className="glass-pill p-1">
          <Segmented
            label="language"
            value={settings.lang}
            onChange={(lang) => update({ lang })}
            options={[
              { value: 'en', label: 'EN' },
              { value: 'ja', label: '日本語' },
            ]}
          />
        </div>
        <ShoppingButton />
        <button
          className="glass-pill icon-btn"
          onClick={() => update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          aria-label={t(`app.theme.${settings.theme === 'dark' ? 'light' : 'dark'}`)}
          title={t(`app.theme.${settings.theme === 'dark' ? 'light' : 'dark'}`)}
        >
          {settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <button className="glass-pill icon-btn" onClick={refresh} aria-label={t('app.refresh')} title={t('app.refresh')}>
          <RotateCw size={17} className={loading ? 'animate-spin' : ''} />
        </button>
        <button className="glass-pill icon-btn" onClick={() => setShowSettings(true)} aria-label={t('app.settings')} title={t('app.settings')}>
          <Cog size={17} />
        </button>
      </div>
      <SettingsPanel open={showSettings} onClose={() => setShowSettings(false)} />
    </header>
  )
}
