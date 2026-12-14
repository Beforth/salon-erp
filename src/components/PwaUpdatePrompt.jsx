import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

// A new version is downloaded in the background but is only shown after the page restarts.
// Say so in the middle of the screen, so nobody keeps working on the old version without knowing.
export default function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  const [later, setLater] = useState(false)
  // Dev only: add ?previewUpdate=1 to any page address to see this pop-up without a real release.
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('previewUpdate')

  return (
    <Dialog open={(needRefresh || preview) && !later} onOpenChange={(o) => { if (!o) setLater(true) }}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader className="items-center sm:text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <RefreshCw className="h-6 w-6" />
          </div>
          <DialogTitle>A new version is available</DialogTitle>
          <DialogDescription>
            Update now to see the latest changes. The page will reload, so finish and save what you are doing first.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-center">
          <Button variant="outline" onClick={() => setLater(true)}>Later</Button>
          <Button onClick={() => (preview ? window.location.reload() : updateServiceWorker(true))}>Update now</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
