import { Background } from './components/Background'
import { useGlassLight } from './components/LiquidGlass'
import { Dashboard, type CardDef } from './components/Dashboard'
import { Header } from './components/Header'
import { LiquidLens } from './components/LiquidLens'
import { CalendarCard } from './widgets/calendar/CalendarCard'
import { ClocksCard } from './widgets/clocks/ClocksCard'
import { TrainCard } from './widgets/trains/TrainCard'
import { TrashCard } from './widgets/trash/TrashCard'
import { YenCard } from './widgets/yen/YenCard'
import { WarningsBanner } from './widgets/weather/WarningsBanner'
import { WeatherPanel } from './widgets/weather/WeatherPanel'

const CARDS: CardDef[] = [
  { id: 'weather', size: 'full', Component: WeatherPanel },
  { id: 'clocks', size: 'full', Component: ClocksCard },
  { id: 'calendar', size: 'wide', Component: CalendarCard },
  { id: 'trash', size: 'normal', Component: TrashCard },
  { id: 'trains', size: 'normal', Component: TrainCard },
  { id: 'yen', size: 'normal', Component: YenCard },
]

export default function App() {
  useGlassLight()
  return (
    <>
      <Background />
      <main className="mx-auto max-w-7xl px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-10 sm:px-6">
        <Header />
        <WarningsBanner />
        <Dashboard cards={CARDS} />
      </main>
      <LiquidLens />
    </>
  )
}
