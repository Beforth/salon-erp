import { useEffect, useState } from 'react'
import ConfirmDialog from '@/components/modals/ConfirmDialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// In-app replacements for window.confirm / window.prompt: same call shape, but they await a dialog.
//   if (await confirmAction('Delete this?')) ...
//   const reason = await promptAction({ title: 'Reason' })   // string, or null when cancelled
let show = null

const DESTRUCTIVE = /delete|remove|revoke|retire|deactivate|release|reset|discard|cancel|recompute/i

export function confirmAction(input) {
  const opts = typeof input === 'string' ? { description: input } : input || {}
  return new Promise((resolve) => {
    if (!show) return resolve(false)
    show({ kind: 'confirm', opts, resolve })
  })
}

export function promptAction(input) {
  const opts = typeof input === 'string' ? { title: input } : input || {}
  return new Promise((resolve) => {
    if (!show) return resolve(null)
    show({ kind: 'prompt', opts, resolve })
  })
}

/** Mount once near the app root. */
export function DialogHost() {
  const [req, setReq] = useState(null)
  const [text, setText] = useState('')

  useEffect(() => {
    show = (r) => { setText(''); setReq(r) }
    return () => { show = null }
  }, [])

  const finish = (value) => {
    req?.resolve(value)
    setReq(null)
  }

  if (!req) return null
  const { kind, opts } = req

  if (kind === 'confirm') {
    const text = opts.description || ''
    return (
      <ConfirmDialog
        open
        onOpenChange={(o) => { if (!o) finish(false) }}
        title={opts.title || 'Are you sure?'}
        description={text}
        confirmLabel={opts.confirmLabel || 'Confirm'}
        variant={opts.variant || (DESTRUCTIVE.test(text) ? 'destructive' : 'default')}
        autoFocusConfirm
        onConfirm={() => finish(true)}
      />
    )
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) finish(null) }}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader><DialogTitle>{opts.title || 'Enter a value'}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); finish(text.trim()) }} className="space-y-4">
          <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={opts.placeholder || ''} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => finish(null)}>Cancel</Button>
            <Button type="submit">{opts.confirmLabel || 'OK'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
