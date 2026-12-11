import { useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/**
 * Always-visible "get the latest version" button.
 * A new version is downloaded in the background but only shown after the page restarts; this does both in one click.
 */
export default function UpdateButton() {
  const registration = useRef(null)
  const [checking, setChecking] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, r) => { registration.current = r || null } })

  const run = async () => {
    if (needRefresh) return updateServiceWorker(true)
    setChecking(true)
    try {
      await registration.current?.update()
      // Give the new version a moment to be found and installed.
      await new Promise((r) => setTimeout(r, 1500))
      if (registration.current?.waiting || registration.current?.installing) return updateServiceWorker(true)
      toast.success('You are on the latest version')
    } catch {
      toast.error('Could not check for updates. Check your connection.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <Button
      variant={needRefresh ? 'default' : 'ghost'}
      onClick={run}
      disabled={checking}
      title={needRefresh ? 'A new version is ready. Click to update.' : 'Check for a new version'}
      className={needRefresh ? 'h-10 gap-2 rounded-lg px-3' : 'h-10 w-10 rounded-lg border bg-background p-0 text-muted-foreground hover:bg-secondary hover:text-foreground'}
    >
      <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
      {needRefresh && <span className="text-sm font-medium">Update</span>}
    </Button>
  )
}
