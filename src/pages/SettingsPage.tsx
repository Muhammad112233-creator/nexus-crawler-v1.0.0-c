import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { DataControls } from '@/features/storage/data-controls'
import { useUiStore } from '@/store/ui-store'

export default function SettingsPage() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const setCollapsed = useUiStore((state) => state.setSidebarCollapsed)

  return (
    <PageContainer>
      <PageHeader title="Settings" description="Interface and local data controls. The New Crawl form remembers your last crawler settings." />

      <Card>
        <CardHeader>
          <CardTitle>Interface</CardTitle>
          <CardDescription>Saved in this browser with localStorage.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3">
            <Switch
              id="setting-collapse-sidebar"
              checked={collapsed}
              onCheckedChange={setCollapsed}
              aria-describedby="setting-collapse-sidebar-help"
            />
            <div className="space-y-1">
              <Label htmlFor="setting-collapse-sidebar">Collapse the sidebar</Label>
              <p id="setting-collapse-sidebar-help" className="text-xs text-muted-foreground">
                Shows only icons on wide screens. Phones always use the slide-out menu.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <DataControls />
    </PageContainer>
  )
}
