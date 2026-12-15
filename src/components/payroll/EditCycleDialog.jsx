import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GenerateDialog } from '@/pages/PayrollPage'

/** "Edit cycle" button for a cycle's page. It opens the same form as Generate cycle, filled in with the saved cycle. */
export default function EditCycleDialog({ cycle, onSaved }) {
  const [open, setOpen] = useState(false)
  if (!cycle || cycle.status === 'paid') return null
  return (
    <>
      <Button size="sm" variant="outline" className="h-8" onClick={() => setOpen(true)}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit cycle</Button>
      <GenerateDialog open={open} editing={cycle} onClose={() => setOpen(false)} branches={[]} cycles={[]} onCreated={() => onSaved?.()} />
    </>
  )
}
