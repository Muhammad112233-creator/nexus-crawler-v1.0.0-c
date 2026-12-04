import { CircleDashed } from 'lucide-react'
import { NAV_ITEMS } from '@/app/navigation'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface PlannedFeaturesProps {
  stage: number
  features: readonly string[]
}

/** Lists what a page will do once its build stage lands. Shows no fake data or controls. */
export function PlannedFeatures({ stage, features }: PlannedFeaturesProps) {
  return (
    <Card variant="glass">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Arriving in Stage {stage}</CardTitle>
          <CardDescription>This page is routed and ready; its features are built in that stage.</CardDescription>
        </div>
        <Badge variant="accent">Stage {stage}</Badge>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-3 text-sm sm:grid-cols-2">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 text-muted-foreground">
              <CircleDashed className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

interface PlannedPageProps {
  navId: string
  features: readonly string[]
}

export function PlannedPage({ navId, features }: PlannedPageProps) {
  const item = NAV_ITEMS.find((candidate) => candidate.id === navId)
  if (!item) throw new Error(`Unknown navigation id: ${navId}`)
  return (
    <PageContainer>
      <PageHeader title={item.label} description={item.description} />
      <PlannedFeatures stage={item.stage} features={features} />
    </PageContainer>
  )
}
