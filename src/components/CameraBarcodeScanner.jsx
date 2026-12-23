import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { CameraOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

// The labels are printed as Code 128; the others cover the makers' own barcodes on the packs.
const HINTS = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.CODE_39]],
  [DecodeHintType.TRY_HARDER, true],
])

function cameraError(err) {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'The camera only works when the app is opened over https (or on localhost).'
  }
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot use the camera.'
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was refused. Allow the camera for this site in the browser settings and try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.'
    case 'NotReadableError':
      return 'The camera is being used by another app. Close it and try again.'
    default:
      return 'Could not start the camera.'
  }
}

/**
 * Live camera view that reads one barcode and hands it to onDetected. Uses the back camera on phones.
 * The camera is switched off as soon as a code is read or the component goes away.
 */
export default function CameraBarcodeScanner({ onDetected, onCancel }) {
  const videoRef = useRef(null)
  const controlsRef = useRef(null)
  const doneRef = useRef(false)
  const [status, setStatus] = useState('starting') // starting | scanning | error
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    doneRef.current = false
    setStatus('starting')
    setError('')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error')
      setError(cameraError())
      return undefined
    }
    const reader = new BrowserMultiFormatReader(HINTS, { delayBetweenScanAttempts: 150 })
    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
        videoRef.current,
        (result, _err, controls) => {
          if (!result || doneRef.current) return
          doneRef.current = true
          controls.stop()
          if (navigator.vibrate) navigator.vibrate(80)
          onDetected(result.getText().trim())
        }
      )
      .then((controls) => {
        if (cancelled) { controls.stop(); return }
        controlsRef.current = controls
        setStatus('scanning')
      })
      .catch((err) => {
        if (cancelled) return
        setStatus('error')
        setError(cameraError(err))
      })
    return () => {
      cancelled = true
      controlsRef.current?.stop()
      controlsRef.current = null
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        {status === 'scanning' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div className="relative h-1/3 w-4/5 rounded-md border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
              <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-rose-500" />
            </div>
          </div>
        )}
        {status === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white">
            <Loader2 className="h-5 w-5 animate-spin" /> Starting camera…
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white">
            <CameraOff className="h-8 w-8 opacity-80" />
            <p role="alert">{error}</p>
          </div>
        )}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {status === 'scanning' ? 'Hold the barcode sticker inside the box. It is read by itself.' : '\u00a0'}
      </p>
      <div className="flex justify-center gap-2">
        {status === 'error' && <Button type="button" variant="outline" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
        <Button type="button" variant="outline" onClick={onCancel}>Type the code instead</Button>
      </div>
    </div>
  )
}
