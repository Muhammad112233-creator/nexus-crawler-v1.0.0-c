import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <PageContainer>
      <PageHeader title="Page not found" />
      <EmptyState
        icon={Compass}
        title="That address does not match a page"
        description="Check the link, or head back to the dashboard."
      >
        <Button asChild>
          <Link to="/">Go to dashboard</Link>
        </Button>
      </EmptyState>
    </PageContainer>
  )
}
