import { useState, useEffect, useMemo, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, Search, X, Check, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { tokenService } from '@/services/token.service'
import { myScreenService } from '@/services/myScreen.service'
import { isCodeEntry, servicesForCodes } from '@/lib/serviceCodes'
import { useDeleteToRemove } from '@/hooks/useDeleteToRemove'
import { customerService } from '@/services/customer.service'
import { serviceService } from '@/services/service.service'
import { fuzzyMatch, fuzzyScore } from '@/lib/utils'
import { printTokenSlip } from '@/components/TokenSlip'
import TokenQrCode from '@/components/TokenQrCode'
import TokenAssignmentList from '@/components/tokens/TokenAssignmentList'
import TokenStaffPicker from '@/components/tokens/TokenStaffPicker'
import { chosenFor, needsFor } from '@/lib/tokenStaff'
import { PhoneSafeInput } from '@/components/ui/phone-safe-input'
import { can } from '@/lib/permissions'

// `selfOnly`: an employee making a token for themselves. No choosing staff, no cancelling.
function CreateTokenModal({ open, onOpenChange, branchId, groupWith: groupWithProp = null, selfOnly = false }) {
  const { data: ownCatalog } = useQuery({ queryKey: ['my-token-catalog'], queryFn: myScreenService.getTokenCatalog, enabled: open && selfOnly })
  const [groupWith, setGroupWith] = useState(null) // an earlier token of the family this one joins
  const { data: categoriesData } = useQuery({
    queryKey: ['token-categories'],
    queryFn: () => tokenService.getCategories(),
    enabled: open && !selfOnly,
  })
  const categories = (selfOnly ? ownCatalog?.data?.categories : categoriesData?.data) || []
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const hidePhones = !can(user, 'customers.full_phone')
  const effectiveBranchId = branchId || user?.branchId || null

  // Customer state — mirrors BillCreatePage pattern
  const [customerSearch, setCustomerSearch] = useState('')
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [newCustomerMode, setNewCustomerMode] = useState(false)
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerPhone, setNewCustomerPhone] = useState('')

  // Items state — combined services + packages
  const [itemSearch, setItemSearch] = useState('')
  const [itemKindFilter, setItemKindFilter] = useState('all')
  const [showItemDropdown, setShowItemDropdown] = useState(false)
  const [selectedItems, setSelectedItems] = useState([])  // [{ kind, id, name }]

  const [notes, setNotes] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [picks, setPicks] = useState({}) // staff rows changed by hand: { [slot]: { ids, reasons } }
  const [choices, setChoices] = useState({}) // either/or parts of packages: { [group_id]: { package_id, group_id, service_id } }
  const [createdToken, setCreatedToken] = useState(null)

  const customerBoxRef = useRef(null)
  const itemBoxRef = useRef(null)

  // Close dropdowns when clicking outside their containers
  useEffect(() => {
    if (!open) return
    const handler = (e) => {
      if (customerBoxRef.current && !customerBoxRef.current.contains(e.target)) {
        setShowCustomerDropdown(false)
      }
      if (itemBoxRef.current && !itemBoxRef.current.contains(e.target)) {
        setShowItemDropdown(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  // Reset on open
  useEffect(() => {
    if (open) {
      setCustomerSearch('')
      setShowCustomerDropdown(false)
      setSelectedCustomer(null)
      setNewCustomerMode(false)
      setNewCustomerName('')
      setNewCustomerPhone('')
      setItemSearch('')
      setItemKindFilter('all')
      setShowItemDropdown(false)
      setSelectedItems([])
      setNotes('')
      setCategoryId('')
      setPicks({})
      setChoices({})
      setCreatedToken(null)
      setGroupWith(groupWithProp)
    }
  }, [open])

  // Customer search query (debounced via the queryKey + min length 2)
  const { data: customersData, isLoading: customersLoading } = useQuery({
    queryKey: ['customers', customerSearch, selfOnly],
    queryFn: () => (selfOnly ? myScreenService.findTokenCustomers(customerSearch) : customerService.getCustomers({ search: customerSearch, limit: 10 })),
    enabled: open && customerSearch.length >= (selfOnly ? 3 : 2),
  })
  const customers = customersData?.data || []

  // Services + packages
  const { data: servicesData } = useQuery({
    queryKey: ['services', 'active'],
    queryFn: () => serviceService.getServices({ is_active: 'true' }),
    enabled: open && !selfOnly,
  })
  const { data: packagesData } = useQuery({
    queryKey: ['packages', 'active'],
    queryFn: () => serviceService.getPackages({ is_active: 'true' }),
    enabled: open && !selfOnly,
  })

  const itemOptions = useMemo(() => {
    const services = ((selfOnly ? ownCatalog?.data?.services : servicesData?.data) || []).map((s) => ({
      kind: 'service',
      code: s.code,
      id: s.service_id,
      name: s.service_name,
      price: s.price,
      category: s.category?.name,
    }))
    const packages = ((selfOnly ? ownCatalog?.data?.packages : packagesData?.data) || []).map((p) => {
      const standaloneCount = (p.services || []).reduce((sum, s) => sum + (s.quantity || 1), 0)
      const groupCount = (p.service_groups || []).length
      const serviceCount = standaloneCount + groupCount
      return {
        kind: 'package',
        id: p.package_id,
        name: p.package_name,
        price: p.package_price ?? p.individual_price ?? 0,
        serviceCount,
        savings: p.savings,
      }
    })
    return [...services, ...packages]
  }, [servicesData, packagesData, ownCatalog, selfOnly])

  const filteredItems = useMemo(() => {
    const q = (itemSearch || '').trim()
    const selectedKey = (it) => `${it.kind}:${it.id}`
    const selectedSet = new Set(selectedItems.map(selectedKey))
    // A service can be added again; a package only once.
    let pool = itemOptions.filter((o) => o.kind === 'service' || !selectedSet.has(selectedKey(o)))
    if (itemKindFilter === 'service') pool = pool.filter((o) => o.kind === 'service')
    if (itemKindFilter === 'package') pool = pool.filter((o) => o.kind === 'package')
    if (!q) return pool.slice(0, 25)
    if (isCodeEntry(q)) return servicesForCodes(q, pool.filter((o) => o.kind === 'service')).found.filter((o, i, all) => all.indexOf(o) === i)
    return pool
      .filter((o) => fuzzyMatch(o.name || '', q))
      .sort((a, b) => fuzzyScore(b.name || '', q) - fuzzyScore(a.name || '', q))
      .slice(0, 25)
  }, [itemOptions, itemSearch, selectedItems, itemKindFilter])

  const serviceIds = selectedItems.filter((i) => i.kind === 'service').map((i) => i.id)
  const packageIds = selectedItems.filter((i) => i.kind === 'package').map((i) => i.id)
  const packageChoices = Object.values(choices).filter((c) => packageIds.includes(c.package_id))
  const { data: staffData, refetch: refetchStaff, isPlaceholderData: staffStale } = useQuery({
    queryKey: ['token-staff', effectiveBranchId, serviceIds, packageIds, packageChoices],
    queryFn: () => tokenService.suggestStaff({ branch_id: effectiveBranchId, service_ids: serviceIds, package_ids: packageIds, package_choices: packageChoices }),
    placeholderData: (previous) => previous,
    enabled: open && !selfOnly && !createdToken && !!effectiveBranchId && selectedItems.length > 0,
    refetchInterval: 15000,
  })
  const staffRows = selectedItems.length > 0 ? staffData?.data || [] : []
  // Rows are numbered by position, so a change of items starts the picks again.
  const itemsKey = selectedItems.map((i) => `${i.kind}:${i.id}`).join()
  useEffect(() => { setPicks({}) }, [itemsKey])

  const handleSelectCustomer = (customer) => {
    setSelectedCustomer(customer)
    setCustomerSearch(customer.customer_name)
    setShowCustomerDropdown(false)
    setNewCustomerMode(false)
  }

  const handleStartNewCustomer = () => {
    setSelectedCustomer(null)
    setNewCustomerMode(true)
    setShowCustomerDropdown(false)
    // Pre-fill name from search if it doesn't look like a phone
    const looksLikePhone = /^\d{6,}$/.test(customerSearch.replace(/\s+/g, ''))
    if (looksLikePhone) {
      setNewCustomerPhone(customerSearch.replace(/\s+/g, ''))
      setNewCustomerName('')
    } else {
      setNewCustomerName(customerSearch)
      setNewCustomerPhone('')
    }
  }

  const addItem = (item) => {
    setSelectedItems((prev) => [...prev, item])
    setItemSearch('')
    setShowItemDropdown(false)
  }
  const removeItem = (index) => {
    setSelectedItems((prev) => prev.filter((_, i) => i !== index))
  }
  const searchRef = useRef(null)
  useDeleteToRemove({
    enabled: open && !createdToken,
    searchRef,
    items: selectedItems,
    codeOf: (item) => (item.kind === 'service' ? item.code : undefined),
    onRemove: (index) => { removeItem(index); setShowItemDropdown(false) },
  })

  // "1 2 1 3" and Enter adds all of them.
  const addByCodes = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (!isCodeEntry(itemSearch)) return
    const { found, unknown } = servicesForCodes(itemSearch, itemOptions.filter((o) => o.kind === 'service'))
    if (unknown.length) return toast.error(`No service with code ${unknown.join(', ')}`)
    setSelectedItems((prev) => [...prev, ...found])
    setItemSearch('')
    setShowItemDropdown(false)
  }

  const createMutation = useMutation({
    mutationFn: selfOnly ? myScreenService.createOwnToken : tokenService.createToken,
    onSuccess: (res) => {
      const token = res?.data
      toast.success(`Token ${token?.token_number} created`)
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
      queryClient.invalidateQueries({ queryKey: ['my-assigned-work'] })
      if (token) {
        setCreatedToken(token)
        printTokenSlip(token).catch(() => {})
      }
    },
    onError: (err) => {
      // The queue may have moved since the staff were shown.
      if (err.response?.status === 409) setPicks({})
      refetchStaff()
      toast.error(err.response?.data?.error?.message || 'Failed to create token')
    },
  })

  // Same family, next person: keep the dialog open on a blank form tied to the token just made.
  const addFamilyMember = () => {
    setGroupWith(createdToken)
    setCustomerSearch(''); setShowCustomerDropdown(false); setSelectedCustomer(null)
    setNewCustomerMode(false); setNewCustomerName(''); setNewCustomerPhone('')
    setItemSearch(''); setItemKindFilter('all'); setShowItemDropdown(false); setSelectedItems([])
    setNotes(''); setCategoryId(''); setPicks({}); setChoices({})
    setCreatedToken(null)
  }

  const handleClose = (nextOpen) => {
    if (!nextOpen) setCreatedToken(null)
    onOpenChange(nextOpen)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!effectiveBranchId) {
      toast.error('No branch selected')
      return
    }

    let customerPayload
    if (selectedCustomer) {
      customerPayload = { customer_id: selectedCustomer.customer_id }
    } else if (newCustomerMode) {
      const name = newCustomerName.trim()
      const phone = newCustomerPhone.trim()
      if (!name) {
        toast.error('Customer name is required')
        return
      }
      customerPayload = phone
        ? { phone, customer_name: name }
        : { customer_name: name }
    } else {
      toast.error('Please select a customer (or click "Add New")')
      return
    }

    const assignments = []
    for (const row of staffRows) {
      const ids = chosenFor(row, picks)
      const overrides = []
      const removals = Object.entries(picks[row.slot]?.removals || {})
        .filter(([id]) => !ids.includes(id))
        .map(([employee_id, reason]) => ({ employee_id, ...reason }))
      for (const need of needsFor(row, ids, picks[row.slot]?.removals)) {
        const reason = picks[row.slot]?.reasons?.[need.chosen]
        if (!reason) {
          toast.error(`Give a reason for the employee on ${row.service_name}`)
          return
        }
        overrides.push({ employee_id: need.chosen, ...reason })
      }
      assignments.push({ service_id: row.service_id, package_id: row.package_id, employee_ids: ids, overrides, removals })
    }

    createMutation.mutate({
      branch_id: effectiveBranchId,
      customer: customerPayload,
      service_ids: serviceIds.length > 0 ? serviceIds : undefined,
      package_ids: packageIds.length > 0 ? packageIds : undefined,
      assignments: assignments.length > 0 ? assignments : undefined,
      package_choices: packageChoices.length > 0 ? packageChoices : undefined,
      notes: notes.trim() || undefined,
      category_id: categoryId || undefined,
      group_with: groupWith?.id || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      {/* A panel from the right, half the screen wide, with its buttons always in view. */}
      <DialogContent className="left-auto right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-y-0 border-r-0 p-0 duration-300 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:w-1/2 sm:min-w-[480px] sm:max-w-[760px] sm:p-0">
        {createdToken ? (
          <>
            <DialogHeader className="border-b px-4 py-3 sm:px-6">
              <DialogTitle>Token created</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              <div className="text-center">
                <p className="text-sm text-gray-500 mb-1">Token number</p>
                <p className="text-3xl font-bold tracking-wide text-primary">{createdToken.token_number}</p>
                <p className="text-sm text-gray-700 mt-2">{createdToken.customer_name_snap}</p>
                {createdToken.customer_phone_snap && (
                  <p className="text-xs text-gray-500">{createdToken.customer_phone_snap}</p>
                )}
              </div>
              {(createdToken.services_requested?.length ?? 0) > 0 && (
                <div className="rounded-md border bg-gray-50 p-3 text-sm space-y-1">
                  <p className="text-xs font-medium text-gray-600 mb-2">Requested items</p>
                  {createdToken.services_requested.map((it, i) => (
                    <div key={`${it.kind || 'service'}-${it.package_id || it.service_id || i}`} className="flex items-center gap-2">
                      <span className={it.kind === 'package' ? 'text-violet-700 text-xs font-medium' : 'text-primary text-xs font-medium'}>
                        {it.kind === 'package' ? 'Package' : 'Service'}
                      </span>
                      <span className="text-gray-800">{it.name || it.service_name}</span>
                    </div>
                  ))}
                </div>
              )}
              {!selfOnly && <TokenAssignmentList assignments={createdToken.assignments} />}
              <div className="flex flex-col items-center gap-2">
                <TokenQrCode token={createdToken} size={180} />
                <p className="text-xs text-gray-500 text-center max-w-xs">
                  Scan this QR at billing to load the customer, services, and packages automatically.
                </p>
              </div>
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2 text-center">
                Testing mode — token billing is still being refined. If something does not load correctly, staff can add items manually. Sorry for any inconvenience.
              </p>
            </div>
            <DialogFooter className="gap-2 border-t px-4 py-3 sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => printTokenSlip(createdToken)}
              >
                Print slip
              </Button>
              {!selfOnly && (
                <Button type="button" variant="outline" onClick={addFamilyMember}>
                  Add family member
                </Button>
              )}
              <Button type="button" onClick={() => handleClose(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
        <DialogHeader className="border-b px-4 py-3 sm:px-6">
          <DialogTitle>{groupWith ? 'New token for the family' : 'New Token'}</DialogTitle>
        </DialogHeader>
        {groupWith && (
          <p className="mx-4 mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 sm:mx-6">
            Coming with <b>{groupWith.customer_name_snap}</b> ({groupWith.token_number}). Their tokens are linked, so billing shows who is still waiting.
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Customer search (billing-style) */}
          <div className="space-y-2">
            <Label>Customer *</Label>
            {!newCustomerMode ? (
              <div className="relative" ref={customerBoxRef}>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                  <PhoneSafeInput
                    hide={hidePhones}
                    placeholder="Customer name, phone or ID..."
                    className="pl-8 pr-8"
                    value={customerSearch}
                    onValueChange={(value) => {
                      setCustomerSearch(value)
                      setShowCustomerDropdown(true)
                      if (!value) setSelectedCustomer(null)
                    }}
                    onFocus={() => setShowCustomerDropdown(true)}
                  />
                  {selectedCustomer && (
                    <Check className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-green-500" />
                  )}
                </div>
                {showCustomerDropdown && customerSearch.length >= 2 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-60 overflow-auto">
                    {customersLoading ? (
                      <div className="p-3 text-center text-gray-500 text-sm">
                        <Loader2 className="h-3.5 w-3.5 animate-spin inline mr-1" />
                        Searching...
                      </div>
                    ) : customers.length === 0 ? (
                      <div className="p-3 text-center">
                        <p className="text-gray-500 text-xs mb-2">No customers found</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={handleStartNewCustomer}
                        >
                          <UserPlus className="h-3.5 w-3.5 mr-1" />
                          Add New
                        </Button>
                      </div>
                    ) : (
                      <>
                        {customers.map((customer) => (
                          <div
                            key={customer.customer_id}
                            className="px-3 py-2 hover:bg-gray-50 cursor-pointer border-b last:border-b-0"
                            onClick={() => handleSelectCustomer(customer)}
                          >
                            <div className="font-medium text-sm">{customer.customer_name}</div>
                            <div className="text-xs text-gray-500">
                              {customer.phone || customer.phone_masked || '—'}
                              {customer.customer_code ? ` · ${customer.customer_code}` : ''}
                            </div>
                          </div>
                        ))}
                        <div
                          className="px-3 py-2 hover:bg-gray-50 cursor-pointer border-t flex items-center gap-1.5 text-primary text-sm"
                          onClick={handleStartNewCustomer}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Add new customer
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 rounded-md border p-3 bg-gray-50">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-600 font-medium">New customer</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs"
                    onClick={() => { setNewCustomerMode(false); setNewCustomerName(''); setNewCustomerPhone('') }}
                  >
                    Cancel
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label htmlFor="new_phone" className="text-xs">Phone</Label>
                    <PhoneSafeInput
                      hide={hidePhones}
                      id="new_phone"
                      value={newCustomerPhone}
                      onValueChange={setNewCustomerPhone}
                      placeholder="98765 43210"
                    />
                  </div>
                  <div>
                    <Label htmlFor="new_name" className="text-xs">Name *</Label>
                    <Input
                      id="new_name"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder="Walk-in"
                      autoFocus
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  If a customer with this phone already exists, we'll reuse it instead of creating a duplicate.
                </p>
              </div>
            )}
          </div>

          {/* Services + Packages search */}
          <div className="space-y-2">
            <Label>Services &amp; packages (optional)</Label>

            <Tabs value={itemKindFilter} onValueChange={setItemKindFilter}>
              <TabsList className="grid w-full grid-cols-3 h-8">
                <TabsTrigger value="all" className="text-xs">All</TabsTrigger>
                <TabsTrigger value="service" className="text-xs">Services</TabsTrigger>
                <TabsTrigger value="package" className="text-xs">Packages</TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Selected chips */}
            {selectedItems.length > 0 && (
              <div className="flex flex-wrap gap-2 p-2 rounded-md border bg-gray-50">
                {selectedItems.map((it, index) => (
                  <span
                    key={`${it.kind}:${it.id}:${index}`}
                    className={
                      it.kind === 'package'
                        ? 'inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs font-medium bg-violet-100 text-violet-800'
                        : 'inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs font-medium bg-primary/15 text-primary'
                    }
                  >
                    {it.kind === 'package' ? '📦 ' : ''}
                    {it.code != null && <span className="rounded bg-white/70 px-1 font-mono font-semibold">{it.code}</span>}
                    {it.name}
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      className="rounded-full p-0.5 hover:bg-black/10"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Search */}
            <div className="relative" ref={itemBoxRef}>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <Input
                  ref={searchRef}
                  placeholder={
                    itemKindFilter === 'package'
                      ? 'Search packages...'
                      : itemKindFilter === 'service'
                        ? 'Search services...'
                        : 'Search services or packages...'
                  }
                  className="pl-8"
                  value={itemSearch}
                  onChange={(e) => { setItemSearch(e.target.value); setShowItemDropdown(true) }}
                  onKeyDown={addByCodes}
                  onFocus={() => setShowItemDropdown(true)}
                />
              </div>
              {showItemDropdown && (
                <div className="absolute z-50 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-60 overflow-auto">
                  {filteredItems.length === 0 ? (
                    <div className="p-3 text-center text-sm text-gray-500">No matches</div>
                  ) : (
                    filteredItems.map((it) => (
                      <div
                        key={`${it.kind}:${it.id}`}
                        className="px-3 py-2 hover:bg-gray-50 cursor-pointer border-b last:border-b-0 flex items-center justify-between gap-2"
                        onClick={() => addItem(it)}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {it.kind === 'package' && '📦 '}
                            {it.code != null && <span className="mr-1.5 font-mono text-xs text-muted-foreground">{it.code}</span>}
                            {it.name}
                          </div>
                          {it.kind === 'service' && it.category && (
                            <div className="text-xs text-gray-500">{it.category}</div>
                          )}
                          {it.kind === 'package' && (
                            <div className="text-xs text-gray-500">
                              {it.serviceCount > 0 ? `${it.serviceCount} service${it.serviceCount === 1 ? '' : 's'}` : 'Package'}
                              {it.savings > 0 ? ` · save ₹${Number(it.savings).toFixed(0)}` : ''}
                            </div>
                          )}
                        </div>
                        <span className="text-xs text-gray-500 shrink-0">
                          ₹{Number(it.price || 0).toFixed(0)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
            <p className="text-xs text-gray-400">
              Type service codes such as 1 2 1 3 and press Enter, or search by name. Delete removes the last one added; hold Delete and type a code to remove that service.
            </p>
          </div>

          {selfOnly && <p className="rounded-md border bg-accent px-3 py-2 text-sm">This token is for you: every service on it will be assigned to you.</p>}

          {staffRows.length > 0 && (
            <div className="space-y-2">
              <Label>Staff (next in the queue)</Label>
              <TokenStaffPicker
                branchId={effectiveBranchId}
                rows={staffRows}
                picks={picks}
                onChange={setPicks}
                onChoose={(row, serviceId) => {
                  // The rows can shift, so hand picks start again.
                  setPicks({})
                  setChoices((c) => ({ ...c, [row.group_id]: { package_id: row.package_id, group_id: row.group_id, service_id: serviceId } }))
                }}
              />
            </div>
          )}

          {/* Category: each one numbers on its own */}
          {categories.length > 0 && (
            <div className="space-y-2">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-2">
                {[{ id: '', name: 'No category' }, ...categories].map((c) => (
                  <button
                    key={c.id || 'none'}
                    type="button"
                    onClick={() => setCategoryId(c.id)}
                    className={categoryId === c.id
                      ? 'rounded-full bg-primary px-3 py-1 text-sm font-medium text-primary-foreground'
                      : 'rounded-full border bg-white px-3 py-1 text-sm text-gray-700 hover:border-primary hover:text-primary'}
                  >
                    {c.prefix ? <span className="mr-1 font-mono text-xs opacity-70">{c.prefix}</span> : null}{c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Input
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Prefers Reema"
              maxLength={500}
            />
          </div>

          </div>

          <DialogFooter className="gap-2 border-t px-4 py-3 sm:px-6">
            <Button type="button" variant="outline" onClick={() => handleClose(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending || (!selfOnly && staffStale && selectedItems.length > 0)}>
              {createMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create &amp; Print
            </Button>
          </DialogFooter>
        </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default CreateTokenModal
