// ─────────────────────────────────────────────────────────────────────────────
// src/components/TrackingWidget.jsx – Live MySQL Order Tracker (No mock data)
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Search, Truck, Droplets, Flame, CheckCircle2, ArrowRight, X, AlertCircle } from 'lucide-react'
import { fetchTrackOrder } from '../api/services'

const TIMELINE_STEPS = [
  { label: 'Created', icon: Truck },
  { label: 'Pending / Accepted', icon: Droplets },
  { label: 'Ready', icon: Flame },
  { label: 'Delivered', icon: CheckCircle2 },
]

function resolveStage(status) {
  const s = String(status || '').toLowerCase()
  if (s.includes('deliver')) return 4
  if (s.includes('ready')) return 3
  if (s.includes('pending') || s.includes('accept')) return 2
  return 1
}

export default function TrackingWidget({ autoFocus = true, initialOrderCode = '' }) {
  const [orderId, setOrderId] = useState(initialOrderCode)
  const [result, setResult]   = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (initialOrderCode) {
      setOrderId(initialOrderCode)
      executeTrack(initialOrderCode)
    } else if (autoFocus) {
      const timer = setTimeout(() => inputRef.current?.focus(), 120)
      return () => clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderCode, autoFocus])

  async function executeTrack(targetId) {
    const rawId = (targetId ?? orderId).trim()
    if (!rawId) {
      inputRef.current?.focus()
      return
    }
    const id = rawId.replace(/^(hw-?|#)/i, '') || rawId
    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const data = await fetchTrackOrder(id)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Unable to look up order in database.')
    } finally {
      setLoading(false)
    }
  }

  function handleReset() {
    setOrderId('')
    setResult(null)
    setError(null)
    inputRef.current?.focus()
  }

  const currentStage = resolveStage(result?.status)
  const cycleText = result?.plan_name
    ? (result.wash_cycles === null
      ? `${result.plan_name}`
      : `Used ${result.cycles_used ?? 0} / ${result.wash_cycles}`)
    : 'Direct / Counter'

  return (
    <div className="w-full max-w-lg" role="region" aria-label="Order tracking">
      <div className="flex items-center gap-2 mb-3">
        <Search className="w-3.5 h-3.5 text-[#FF7A1A]" />
        <span className="font-mono text-[0.65rem] uppercase tracking-wider text-[#DCD2C4]">
          Live Garment Tracking
        </span>
      </div>

      {/* Input + Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          executeTrack()
        }}
        role="search"
        className="space-y-3"
      >
        {/* Input row */}
        <div className="relative flex items-center rounded-2xl overflow-hidden bg-[#0A0A0C] border border-[#F4F1EA]/20 focus-within:border-[#FF7A1A] shadow-xl transition-all">
          <label htmlFor="track-input" className="sr-only">Order Code or ID</label>
          <Search className="w-4 h-4 text-[#A89F91]/60 ml-4 flex-shrink-0" />
          <input
            ref={inputRef}
            id="track-input"
            type="text"
            placeholder="Enter 6-digit Order Code or Order ID..."
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            className="flex-1 bg-transparent px-3 py-3.5 text-xs sm:text-sm text-[#F4F1EA] placeholder:text-[#A89F91]/50 outline-none font-body"
            aria-label="Order Code or ID"
            autoComplete="off"
          />
          {orderId && (
            <button
              type="button"
              onClick={handleReset}
              className="px-3 text-[#A89F91] hover:text-[#F4F1EA] transition-colors"
              aria-label="Clear input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Full-width Track button */}
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl font-display text-sm font-bold bg-[#FF7A1A] text-black hover:bg-[#ff8c38] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(255,122,26,0.35)] cursor-pointer"
          aria-label="Track this order"
        >
          {loading ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="animate-spin" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
              </svg>
              <span>Tracking...</span>
            </>
          ) : (
            <>
              <span>Track Order →</span>
            </>
          )}
        </button>
      </form>

      {/* Tracking Result Card */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="mt-4 rounded-2xl bg-[#0C0C0E]/95 border border-[#F4F1EA]/15 p-5 shadow-2xl backdrop-blur-xl"
            role="status"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#F4F1EA]/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#FF7A1A]">
                    Order #{result.order_code || result.order_id}
                  </span>
                  {result.bag_id && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]">
                      {result.bag_id}
                    </span>
                  )}
                </div>
                <p className="font-display font-semibold text-sm text-[#F4F1EA] mt-1">
                  {result.status}
                </p>
              </div>

              {result.pickup_date && (
                <div className="text-right">
                  <span className="text-[10px] uppercase font-mono text-[#A89F91] block">Scheduled</span>
                  <p className="font-mono text-xs text-[#DCD2C4]">
                    {new Date(result.pickup_date).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 my-3 p-2.5 rounded-xl bg-black/50 border border-[#F4F1EA]/5 text-[11px]">
              <div>
                <span className="text-[#A89F91] text-[9px] font-mono uppercase block">Total Items</span>
                <span className="font-mono font-bold text-[#F4F1EA]">{result.total_count ?? 0}</span>
              </div>
              <div>
                <span className="text-[#A89F91] text-[9px] font-mono uppercase block">Delivery</span>
                <span className="font-medium text-[#FF7A1A] truncate block">{result.delivery_type || 'Counter'}</span>
              </div>
              <div>
                <span className="text-[#A89F91] text-[9px] font-mono uppercase block">Subscription</span>
                <span className="font-mono text-[#22C55E] truncate block">{cycleText}</span>
              </div>
            </div>

            {/* 4-Stage Visual Progress Timeline */}
            <div className="mt-4 pt-1">
              <div className="relative flex items-center justify-between">
                <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 h-[2px] bg-[#1E1E24] -z-0">
                  <div
                    className="h-full bg-gradient-to-r from-[#FF7A1A] to-[#F4F1EA] transition-all duration-700"
                    style={{ width: `${((currentStage - 1) / 3) * 100}%` }}
                  />
                </div>

                {TIMELINE_STEPS.map((step, idx) => {
                  const stepNum = idx + 1
                  const isCompleted = stepNum < currentStage
                  const isCurrent = stepNum === currentStage
                  const StepIcon = step.icon

                  return (
                    <div key={idx} className="relative z-10 flex flex-col items-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                          isCurrent
                            ? 'bg-[#FF7A1A] text-black shadow-[0_0_12px_#FF7A1A]'
                            : isCompleted
                              ? 'bg-[#F4F1EA] text-black'
                              : 'bg-[#141418] text-[#A89F91] border border-[#F4F1EA]/15'
                        }`}
                      >
                        <StepIcon className="w-3.5 h-3.5" />
                      </div>
                      <span className={`text-[10px] font-mono mt-2 tracking-tight ${
                        isCurrent ? 'text-[#FF7A1A] font-bold' : isCompleted ? 'text-[#F4F1EA]' : 'text-[#A89F91]'
                      }`}>
                        {step.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {result.note && (
              <div className="mt-3.5 pt-2.5 border-t border-[#F4F1EA]/5 text-[11px] text-[#DCD2C4]/70 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF7A1A]" />
                <span className="font-mono text-[#DCD2C4]">{result.note}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Real Error Alert */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </motion.div>
      )}
    </div>
  )
}
