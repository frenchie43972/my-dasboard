import { CloudSun } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, NestedCard, Skeleton, type DragHandleProps } from '../../components/Card'
import { AccuracyCard } from './AccuracyCard'
import { ForecastCard } from './ForecastCard'
import { OutlookCard } from './OutlookCard'

// The map library is large: load it after the rest of the page.
const LazyRadar = lazy(() => import('./RadarCard').then((m) => ({ default: m.RadarCard })))

const NO_HANDLE = { attributes: {} as DragHandleProps['attributes'], listeners: undefined, setActivatorNodeRef: () => {} }

/** All weather in one panel that moves as a unit: outlook and forecast on top, radar and accuracy below. */
export function WeatherPanel({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  return (
    <Card title={t('cards.weather')} icon={<CloudSun size={18} />} handle={handle}>
      <NestedCard.Provider value={true}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <OutlookCard handle={NO_HANDLE} />
          <div className="min-w-0 md:col-span-2">
            <ForecastCard handle={NO_HANDLE} />
          </div>
          <div className="min-w-0 xl:col-span-2">
            <Suspense fallback={<Skeleton className="h-80" />}>
              <LazyRadar handle={NO_HANDLE} />
            </Suspense>
          </div>
          <div className="min-w-0 self-start">
            <AccuracyCard handle={NO_HANDLE} />
          </div>
        </div>
      </NestedCard.Provider>
    </Card>
  )
}
