import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'
import './lib/i18n'
import { RefreshProvider } from './lib/refresh'
import { SettingsProvider } from './lib/settings'
import { WeatherProvider } from './widgets/weather/WeatherContext'

registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <RefreshProvider>
        <WeatherProvider>
          <App />
        </WeatherProvider>
      </RefreshProvider>
    </SettingsProvider>
  </StrictMode>,
)
