import { useId, useMemo } from 'react'
import { useReducedMotion } from 'framer-motion'
import { TrendingUp } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/layout/empty-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { colors } from '@/design/tokens'
import { formatNumber } from '@/lib/format'
import { useMetricsStore } from '@/store/metrics-store'

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const formatClock = (time: number) => clock.format(time)

export function LeadDiscoveryChart() {
  const timeline = useMetricsStore((state) => state.leadTimeline)
  const reduceMotion = useReducedMotion()
  // Recharts references the gradient by url(#id); React's useId contains colons, which break that syntax.
  const gradientId = `lead-fill-${useId().replace(/:/g, '')}`

  const data = useMemo(() => timeline.map((point) => ({ time: point.time, leads: point.leads })), [timeline])
  const first = data[0]
  const last = data[data.length - 1]
  const hasData = data.length >= 2 && first !== undefined && last !== undefined

  return (
    <Card>
      <CardHeader>
        <CardTitle>Lead discovery</CardTitle>
        <CardDescription>Cumulative unique leads over the current crawl.</CardDescription>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <div
            role="img"
            aria-label={`Lead discovery chart. Unique leads grew from ${formatNumber(first.leads)} to ${formatNumber(
              last.leads,
            )} across ${formatNumber(data.length)} samples.`}
            className="h-64 w-full"
          >
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 256 }}>
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={colors.primary} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={colors.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={colors.border} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(value: number) => formatClock(value)}
                  stroke={colors.mutedForeground}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  minTickGap={48}
                />
                <YAxis
                  allowDecimals={false}
                  stroke={colors.mutedForeground}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={48}
                />
                <Tooltip
                  labelFormatter={(label) => formatClock(Number(label))}
                  contentStyle={{
                    background: colors.popover,
                    border: `1px solid ${colors.border}`,
                    borderRadius: 8,
                    color: colors.foreground,
                  }}
                  itemStyle={{ color: colors.primary }}
                  cursor={{ stroke: colors.accent, strokeOpacity: 0.5 }}
                />
                <Area
                  type="monotone"
                  dataKey="leads"
                  name="Unique leads"
                  stroke={colors.primary}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={!reduceMotion}
                  animationDuration={500}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon={TrendingUp}
            title="No lead data yet"
            description="The chart fills in as unique leads are found during a crawl."
            className="h-64"
          />
        )}
      </CardContent>
    </Card>
  )
}
