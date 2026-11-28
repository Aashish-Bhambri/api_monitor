import { useState } from 'react'
import { useProjectActions } from '@/hooks/queries'
import { useProject } from '@/hooks/useProject'
import { Button, Hint, Input, Label } from '@/components/ui/ui'
import { Modal, useToast } from '@/components/ui/overlay'

export function CreateProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const { create } = useProjectActions()
  const { select } = useProject()
  const toast = useToast()

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!name.trim()) return
    const p = await create.mutateAsync({ name: name.trim(), description: description.trim() || undefined })
    select(p.id)
    toast(`Project “${p.name}” created`)
    setName('')
    setDescription('')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New project"
      desc="Projects group monitors and their alert channels."
      width={480}
      footer={
        <>
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => submit()} loading={create.isPending} disabled={!name.trim()}>
            Create project
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="pname">Name</Label>
          <Input id="pname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Payments Platform" maxLength={80} />
        </div>
        <div>
          <Label htmlFor="pdesc">Description</Label>
          <Input id="pdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" maxLength={200} />
        </div>
        {create.error && <Hint tone="down">{create.error.message}</Hint>}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
