import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Content, Sep, Topbar } from '@/components/layout/AppShell'
import { useConfirm, useToast } from '@/components/ui/overlay'
import { Button, Card, CardHeader, Hint, Input, Label, PageHead } from '@/components/ui/ui'
import { useMonitors, useProjectActions } from '@/hooks/queries'
import { useProject } from '@/hooks/useProject'

export default function ProjectSettings() {
  const { project, projects } = useProject()
  const { data: monitors = [] } = useMonitors(project?.id)
  const { update, remove } = useProjectActions()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const toast = useToast()
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    setName(project?.name ?? '')
    setDescription(project?.description ?? '')
  }, [project])

  if (!project) return null
  const dirty = name.trim() !== project.name || (description.trim() || null) !== (project.description || null)

  return (
    <>
      <Topbar crumbs={<><span>{project.name}</span><Sep /><b>Project settings</b></>} />
      <Content className="max-w-3xl">
        <PageHead title="Project settings" desc="Name, description and lifecycle of this project." />
        <Card>
          <CardHeader title="General" />
          <form
            className="flex flex-col gap-4 p-4"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim()) return
              await update.mutateAsync({ id: project.id, name: name.trim(), description: description.trim() || null })
              toast('Project saved')
            }}
          >
            <div>
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div>
              <Label htmlFor="desc">Description</Label>
              <Input id="desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder="Optional" />
            </div>
            {update.error && <Hint tone="down">{update.error.message}</Hint>}
            <div>
              <Button type="submit" variant="primary" disabled={!dirty || !name.trim()} loading={update.isPending}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>
        <Card className="border-down/25">
          <CardHeader title="Delete project" />
          <div className="flex items-center gap-4 p-4">
            <p className="text-muted">
              Deletes <span className="text-fg">{project.name}</span> with its {monitors.length} monitor{monitors.length === 1 ? '' : 's'}, their history and alert channels.
              {projects.length === 1 && ' This is your only project.'}
            </p>
            <Button
              variant="danger"
              icon={Trash2}
              className="ml-auto flex-none"
              loading={remove.isPending}
              onClick={async () => {
                if (await confirm({ title: `Delete ${project.name}?`, desc: 'This permanently deletes the project, every monitor in it and all of their checks, incidents, logs and alert channels.', action: 'Delete project' })) {
                  await remove.mutateAsync(project.id)
                  toast('Project deleted')
                }
              }}
            >
              Delete project
            </Button>
          </div>
        </Card>
      </Content>
      {dialog}
    </>
  )
}
