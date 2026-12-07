import { lazy, Suspense } from 'react'
import { Background } from './components/Background'
import { Dashboard, type CardDef } from './components/Dashboard'
import { Header } from './components/Header'
import { Card, Skeleton, type DragHandleProps } from './components/Card'
import { AccuracyCard } from './widgets/weather/AccuracyCard'
import { ForecastCard } from './widgets/weather/ForecastCard'
import { OutlookCard } from './widgets/weather/OutlookCard'
import { WarningsBanner } from './widgets/weather/WarningsBanner'

// The map library is large: load it after the rest of the page.
const LazyRadar = lazy(() => import('./widgets/weather/RadarCard').then((m) => ({ default: m.RadarCard })))
function RadarCard({ handle }: { handle: DragHandleProps }) {
  return (
    <Suspense fallback={<Card title="" handle={handle}><Skeleton className="h-80" /></Card>}>
      <LazyRadar handle={handle} />
    </Suspense>
  )
}

const CARDS: CardDef[] = [
  { id: 'weather-outlook', span: '', Component: OutlookCard },
  { id: 'weather-forecast', span: 'md:col-span-2', Component: ForecastCard },
  { id: 'weather-radar', span: '', Component: RadarCard },
  { id: 'weather-accuracy', span: '', Component: AccuracyCard },
]

export default function App() {
  return (
    <>
      <Background />
      <main className="mx-auto max-w-7xl px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-10 sm:px-6">
        <Header />
        <WarningsBanner />
        <Dashboard cards={CARDS} />
      </main>
    </>
  )
}
