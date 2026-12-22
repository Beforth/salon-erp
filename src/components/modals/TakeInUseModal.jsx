import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { inventoryService } from '@/services/inventory.service'
import { productService } from '@/services/product.service'
import { branchService } from '@/services/branch.service'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Camera, Loader2, ScanLine } from 'lucide-react'
import { toast } from 'sonner'
import BarcodeImage from '@/components/BarcodeImage'
import { printOpenBottleLabel, DEFAULT_LABEL_SIZE } from '@/lib/barcodePrint'
import CameraBarcodeScanner from '@/components/CameraBarcodeScanner'

const emptyForm = { product_id: '', branch_id: '', notes: '', unit_barcode: '' }

function usageLabel(p) {
  const amt = p.consumption_amount ?? p.weight_value
  const unit = p.consumption_unit || p.weight_unit
  return amt ? ` · ${amt} ${unit}/pc` : ''
}

function branchStockLabel(available) {
  if (available == null) return ''
  const n = Number(available) || 0
  return n === 1 ? '1 pc' : `${n} pcs`
}

export default function TakeInUseModal({
  open,
  onOpenChange,
  defaultBranchId = '',
  defaultProductId = '',
  onTaken,
  startWithCamera = false,
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ ...emptyForm, branch_id: defaultBranchId })
  const [takenContainer, setTakenContainer] = useState(null)
  const [unitInfo, setUnitInfo] = useState(null) // looked-up piece barcode
  const [unitError, setUnitError] = useState('')
  // Camera flow: scanning shows the live camera; confirming asks "take this piece in use?" after a good scan.
  const [scanning, setScanning] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const scannedRef = useRef('')

  useEffect(() => {
    if (open) {
      setForm((prev) => ({
        ...prev,
        branch_id: defaultBranchId || prev.branch_id,
        product_id: defaultProductId || prev.product_id,
      }))
      if (startWithCamera) setScanning(true)
    }
  }, [open, defaultBranchId, defaultProductId, startWithCamera])

  const { data: branchesData } = useQuery({
    queryKey: ['branches-active'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: open,
  })

  const { data: usableProductsData, isLoading: loadingProducts } = useQuery({
    queryKey: ['products-usable-in-recipes', form.branch_id],
    queryFn: () => productService.getProducts({
      usable_in_recipes: 'true',
      is_active: 'true',
      branch_id: form.branch_id,
      limit: 500,
    }),
    enabled: open && !takenContainer && !!form.branch_id,
  })

  const branches = branchesData?.data || []
  const usableProducts = usableProductsData?.data || []

  const selectedProduct = useMemo(
    () => usableProducts.find((p) => p.product_id === form.product_id),
    [usableProducts, form.product_id]
  )

  const selectedAvailable = selectedProduct?.branch_available_stock ?? null
  const canTakeInUse = selectedAvailable != null && selectedAvailable > 0

  const takeInUseMutation = useMutation({
    mutationFn: inventoryService.openContainer,
    onSuccess: (res) => {
      const container = res?.data || res
      setTakenContainer(container)
      queryClient.invalidateQueries({ queryKey: ['open-containers'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['products-usable-in-recipes'] })
      onTaken?.(container)
      toast.success('Product taken in use — stick the label on the bottle')
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to take product in use')
    },
  })

  /** Looks up a piece barcode; true when the piece can be taken in use. */
  const lookupUnit = async (value = form.unit_barcode) => {
    const code = value.trim()
    setUnitInfo(null); setUnitError('')
    if (!code) return false
    try {
      const res = await inventoryService.getProductUnit(code)
      const u = res?.data || res
      if (u.status !== 'available') {
        setUnitError(u.status === 'wasted' ? 'This barcode was recorded as wastage and cannot be used' : 'This piece was already taken in use')
        return false
      }
      setUnitInfo(u)
      setForm((f) => ({ ...f, product_id: u.product_id, unit_barcode: u.barcode }))
      return true
    } catch (e) {
      setUnitError(e.response?.data?.error?.message || 'Barcode not found')
      return false
    }
  }

  const handleScanned = async (code) => {
    scannedRef.current = code
    setScanning(false)
    setForm((f) => ({ ...f, unit_barcode: code }))
    if (await lookupUnit(code)) setConfirming(true)
  }

  const scanAgain = () => {
    setConfirming(false)
    setUnitInfo(null); setUnitError('')
    setForm((f) => ({ ...f, unit_barcode: '', product_id: '' }))
    setScanning(true)
  }

  // A complete piece code (ends like -0007) is looked up by itself: no need to press Enter or leave the box.
  useEffect(() => {
    const code = form.unit_barcode.trim()
    // A camera scan is looked up straight away, so it is not looked up a second time here.
    if (code && code === scannedRef.current) return undefined
    if (!open || unitInfo || !/-\d{4,}$/.test(code)) return undefined
    const timer = setTimeout(() => lookupUnit(code), 300)
    return () => clearTimeout(timer)
  }, [open, form.unit_barcode]) // eslint-disable-line react-hooks/exhaustive-deps

  // The scanned piece's product has no "usage per piece", so it is not in the list of products that can be opened.
  const needsUsage = !!unitInfo && !!form.branch_id && !loadingProducts && form.product_id === unitInfo.product_id && !selectedProduct

  const takeInUse = () => {
    if (!form.product_id || !form.branch_id) {
      toast.error('Select product and branch')
      return
    }
    if (!canTakeInUse) {
      toast.error('No sealed stock at this branch for the selected product')
      return
    }
    takeInUseMutation.mutate({
      product_id: form.product_id,
      branch_id: form.branch_id,
      notes: form.notes || undefined,
      unit_barcode: unitInfo ? unitInfo.barcode : undefined,
    })
  }

  const handleClose = (nextOpen) => {
    if (!nextOpen) {
      setUnitInfo(null); setUnitError('')
      setScanning(false); setConfirming(false); scannedRef.current = ''
      setTakenContainer(null)
      setForm({ ...emptyForm, branch_id: defaultBranchId })
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        {takenContainer ? (
          <>
            <DialogHeader>
              <DialogTitle>Label for {takenContainer.product_name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <p className="text-sm text-gray-600">
                Stick this barcode on the bottle. Service recipes will deduct from this unit when you complete bills.
              </p>
              <div className="rounded-lg border bg-white p-4 flex flex-col items-center gap-2">
                <BarcodeImage value={takenContainer.barcode} className="w-full" />
                <p className="text-xs text-gray-500 font-mono">{takenContainer.barcode}</p>
                <p className="text-sm text-gray-600">
                  {takenContainer.remaining_volume} / {takenContainer.initial_volume} {takenContainer.volume_unit} available
                </p>
                {takenContainer.opened_at && (
                  <p className="text-xs text-gray-500">
                    In use since {new Date(takenContainer.opened_at).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                    })}
                  </p>
                )}
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  printOpenBottleLabel(takenContainer, DEFAULT_LABEL_SIZE).catch(() => {
                    toast.error('Failed to print label')
                  })
                }}
              >
                Print 50×25 label
              </Button>
              <Button type="button" onClick={() => handleClose(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : scanning ? (
          <>
            <DialogHeader>
              <DialogTitle>Scan the piece barcode</DialogTitle>
            </DialogHeader>
            <CameraBarcodeScanner onDetected={handleScanned} onCancel={() => setScanning(false)} />
          </>
        ) : confirming && unitInfo ? (
          <>
            <DialogHeader>
              <DialogTitle>Take this piece in use?</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-1">
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="text-lg font-semibold leading-tight">{unitInfo.product_name}</p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{unitInfo.barcode}</p>
                {selectedProduct && usageLabel(selectedProduct) && (
                  <p className="mt-1 text-sm text-muted-foreground">{usageLabel(selectedProduct).replace(' · ', '')}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Branch</Label>
                <SearchableSelect
                  options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
                  value={form.branch_id}
                  onChange={(v) => setForm({ ...form, branch_id: v, product_id: unitInfo.product_id })}
                  placeholder="Select branch"
                />
              </div>
              {!form.branch_id ? (
                <p className="text-sm text-amber-700">Select the branch where it will be used.</p>
              ) : loadingProducts ? (
                <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Checking stock…</div>
              ) : needsUsage ? (
                <p role="alert" className="text-sm text-amber-700">
                  {unitInfo.product_name} has no usage per piece set, so it cannot be taken in use yet. Edit the product and add the usage amount and unit (for example 250 g per piece).
                </p>
              ) : selectedProduct && (
                <div className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${canTakeInUse ? 'border-green-200 bg-green-50/60' : 'border-amber-200 bg-amber-50/60'}`}>
                  <span className="text-gray-700">Sealed stock at this branch</span>
                  <Badge variant={canTakeInUse ? 'secondary' : 'destructive'}>{branchStockLabel(selectedAvailable)}</Badge>
                </div>
              )}
              {form.branch_id && !loadingProducts && selectedProduct && !canTakeInUse && (
                <p className="text-xs text-amber-700">No sealed stock here. Transfer from warehouse or adjust stock at this branch.</p>
              )}
              <p className="text-xs text-muted-foreground">This removes 1 piece from the branch&apos;s stock and adds it to Products in use.</p>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={scanAgain}>
                <ScanLine className="mr-2 h-4 w-4" />Scan another
              </Button>
              <Button type="button" onClick={takeInUse} disabled={takeInUseMutation.isPending || !canTakeInUse}>
                {takeInUseMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Yes, take in use
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Take product in use</DialogTitle>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                takeInUse()
              }}
            >
              <p className="text-sm text-gray-500">
                Removes 1 piece from this branch&apos;s stock. Available pieces are shown per product below.
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>Scan or type piece barcode (optional)</Label>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setUnitInfo(null); setUnitError(''); setScanning(true) }}>
                    <Camera className="mr-1.5 h-4 w-4" />Scan with camera
                  </Button>
                </div>
                <Input
                  autoFocus
                  value={form.unit_barcode}
                  onChange={(e) => { scannedRef.current = ''; setForm({ ...form, unit_barcode: e.target.value }); setUnitInfo(null); setUnitError('') }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupUnit() } }}
                  onBlur={() => lookupUnit()}
                  // Check a pasted code at once; the box holds it only after the paste has happened.
                  onPaste={(e) => { const box = e.currentTarget; setTimeout(() => lookupUnit(box.value), 0) }}
                  placeholder="e.g. 8901234567890-0007"
                  className="font-mono"
                />
                {unitInfo && <p className="text-xs text-green-700">✓ {unitInfo.product_name} — this exact piece will be marked in use</p>}
                {unitError && <p className="text-xs text-rose-600">{unitError}</p>}
              </div>
              <div className="space-y-2">
                <Label>Branch</Label>
                <SearchableSelect
                  options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
                  value={form.branch_id}
                  onChange={(v) => setForm({ ...form, branch_id: v, product_id: unitInfo ? unitInfo.product_id : '' })}
                  placeholder="Select branch"
                />
              </div>
              <div className="space-y-2">
                <Label>Product</Label>
                {!form.branch_id ? (
                  <p className="text-sm text-gray-400 italic py-2">Select a branch first to see stock.</p>
                ) : loadingProducts ? (
                  <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading products…
                  </div>
                ) : (
                  <>
                    <SearchableSelect
                      options={[
                        ...usableProducts.map(p => {
                          const avail = p.branch_available_stock ?? 0
                          return { value: p.product_id, label: `${p.product_name}${usageLabel(p)} — ${branchStockLabel(avail)} at branch` }
                        }),
                        // Still show what was scanned.
                        ...(needsUsage ? [{ value: unitInfo.product_id, label: unitInfo.product_name }] : []),
                      ]}
                      value={form.product_id}
                      onChange={(v) => setForm({ ...form, product_id: v })}
                      placeholder="Select product"
                    />
                    {selectedProduct && (
                      <div className={`rounded-md border px-3 py-2 text-sm flex items-center justify-between gap-2 ${
                        canTakeInUse ? 'border-green-200 bg-green-50/60' : 'border-amber-200 bg-amber-50/60'
                      }`}>
                        <span className="text-gray-700">
                          <span className="font-medium">{selectedProduct.product_name}</span>
                          {' '}at this branch
                        </span>
                        <Badge variant={canTakeInUse ? 'secondary' : 'destructive'}>
                          {branchStockLabel(selectedAvailable)} available
                        </Badge>
                      </div>
                    )}
                    {needsUsage && (
                      <p role="alert" className="text-xs text-amber-700">
                        {unitInfo.product_name} has no usage per piece set, so it cannot be taken in use yet. Edit the product and add the usage amount and unit (for example 250 g per piece).
                      </p>
                    )}
                    {!canTakeInUse && selectedProduct && (
                      <p className="text-xs text-amber-700">
                        No sealed stock here. Transfer from warehouse or adjust stock at this branch.
                      </p>
                    )}
                  </>
                )}
                {form.branch_id && usableProducts.length === 0 && !loadingProducts && (
                  <p className="text-xs text-amber-600">
                    No products with usage per piece set. Edit a product and add usage amount + unit (e.g. 250 ml per piece).
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Notes (optional)</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="e.g. Backbar shelf A"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => handleClose(false)}>Cancel</Button>
                <Button
                  type="submit"
                  disabled={takeInUseMutation.isPending || !form.branch_id || !form.product_id || !canTakeInUse}
                >
                  {takeInUseMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Take in use
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
