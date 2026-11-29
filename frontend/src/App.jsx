// ─────────────────────────────────────────────────────────────────────────────
// src/App.jsx – Root component wired cleanly to live Express + MySQL APIs
// ─────────────────────────────────────────────────────────────────────────────
import { useMemo } from 'react'
import { useAPI } from './hooks/useAPI'
import { fetchServices, fetchStats } from './api/services'
import HeroFactory from './sections/HeroFactory'

export default function App() {
  const fetchServicesMemo = useMemo(() => fetchServices, [])
  const fetchStatsMemo    = useMemo(() => fetchStats, [])

  const { data: services } = useAPI(fetchServicesMemo, [])
  const { data: stats, refetch: refetchStats } = useAPI(fetchStatsMemo, null)

  return (
    <div className="relative min-h-screen bg-hero text-hero-foreground">
      <HeroFactory services={services} stats={stats} onRefreshStats={refetchStats} />
    </div>
  )
}
