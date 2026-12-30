import { useState, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { useNavigate, useParams } from 'react-router-dom'
import { expenseService } from '@/services/expense.service'
import { branchService } from '@/services/branch.service'
import { upiAccountService } from '@/services/upiAccount.service'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

const PAYMENT_MODES = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'online', label: 'Online' },
  { value: 'other', label: 'Other' },
]

// Today in India, whatever the device clock zone
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

const initialFormData = {
  branch_id: '',
  category_id: '',
  amount: '',
  expense_date: today(),
  expense_time: '',
  payment_mode: '',
  upi_account_id: '',
  employee_id: '',
  is_paid: true,
  for_employee: false,
  vendor_name: '',
  description: '',
  notes: '',
  other_category_text: '',
  other_payment_mode_text: '',
  splits: null, // paid in parts: [{ mode, amount, upi_account_id, other_text }]
}

const blankPart = (mode, amount = '') => ({ mode, amount, upi_account_id: '', other_text: '' })
const money = (n) => Math.round(n * 100) / 100

function FormSection({ title, hint, children }) {
  return (
    <section className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="grid content-start items-start gap-x-4 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  )
}

function Field({ label, htmlFor, children }) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

/** Add / edit an expense as a full page: /expenses/new and /expenses/:id/edit */
function ExpenseFormPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { id } = useParams()
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const isEditing = !!id
  const goBack = () => navigate('/expenses')

  const { data: expenseData, isLoading: expenseLoading, error: expenseError } = useQuery({
    queryKey: ['expense', id],
    queryFn: () => expenseService.getExpenseById(id),
    enabled: isEditing,
    gcTime: 0, // always start the form from the saved record
  })
  const expense = isEditing ? expenseData?.data || null : null

  const [formData, setFormData] = useState(initialFormData)

  // Fetch categories
  const { data: categoriesData } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: expenseService.getCategories,
  })
  const categories = (categoriesData?.data || []).filter((c) => c.is_active)

  // Fetch branches (owner only)
  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })
  const branches = branchesData?.data || []

  // Fetch UPI accounts when payment mode is UPI
  const splits = formData.splits
  const isUpi = !splits && formData.payment_mode === 'upi'
  const { data: upiAccountsData } = useQuery({
    queryKey: ['upi-accounts-active'],
    queryFn: () => upiAccountService.getAccounts({ is_active: true }),
    enabled: isUpi || !!splits?.some((p) => p.mode === 'upi'),
  })
  const upiAccounts = upiAccountsData?.data || []

  // Detect Staff Advance category
  const selectedCategory = categories.find((c) => c.id === formData.category_id)
  const categoryName = selectedCategory?.name?.trim().toLowerCase() || ''
  // Category tick "Add employee"; name check kept so older Staff categories still work
  const isStaffRelated = !!selectedCategory?.requires_employee || categoryName.startsWith('staff advance') || categoryName.startsWith('staff salary')
  const isOtherCategory = ['other', 'others'].includes(selectedCategory?.name?.toLowerCase())
  // Advances and salary are money already handed over; any other staff expense can be owed and paid with payroll.
  // Any other category can also be tied to an employee (e.g. something they bought for the salon).
  const hasEmployee = isStaffRelated || formData.for_employee
  const owedToEmployee = hasEmployee && !categoryName.startsWith('staff advance') && !categoryName.startsWith('staff salary')
  const isOtherPaymentMode = !formData.splits && formData.payment_mode === 'other'

  // Fetch employees when Staff Advance selected
  const branchIdForEmployees = formData.branch_id || user?.branchId
  const { data: employeesData, isLoading: employeesLoading } = useQuery({
    queryKey: ['branch-employees', branchIdForEmployees],
    queryFn: () => branchService.getBranchEmployees(branchIdForEmployees),
    enabled: hasEmployee && !!branchIdForEmployees,
  })
  const employees = employeesData?.data || []

  useEffect(() => {
    if (expense) {
      setFormData({
        branch_id: expense.branch_id || '',
        category_id: expense.category_id || '',
        amount: expense.amount?.toString() || '',
        expense_date: expense.expense_date
          ? new Date(expense.expense_date).toISOString().split('T')[0]
          : today(),
        expense_time: expense.expense_time || '',
        payment_mode: expense.payment_mode || '',
        upi_account_id: expense.upi_account_id || '',
        employee_id: expense.employee_id || '',
        is_paid: expense.is_paid !== false,
        for_employee: !!expense.employee_id,
        vendor_name: expense.vendor_name || '',
        description: expense.description || '',
        notes: expense.notes || '',
        other_category_text: expense.other_category_text || '',
        other_payment_mode_text: expense.other_payment_mode_text || '',
        splits: expense.payment_splits?.map((p) => ({ mode: p.mode, amount: String(p.amount), upi_account_id: p.upi_account_id || '', other_text: p.other_text || '' })) || null,
      })
    } else {
      setFormData({
        ...initialFormData,
        branch_id: isOwner ? '' : (user?.branchId || ''),
        expense_date: today(),
      })
    }
    // keyed on the record id, so a background refetch never overwrites what is being typed
  }, [expense?.id, isOwner, user?.branchId])

  // Clear UPI account when payment mode changes away from UPI
  useEffect(() => {
    if (!isUpi && formData.upi_account_id) {
      setFormData((prev) => ({ ...prev, upi_account_id: '' }))
    }
  }, [isUpi])

  // Clear employee when category changes away from Staff Advance
  useEffect(() => {
    if (selectedCategory && !hasEmployee && formData.employee_id) {
      setFormData((prev) => ({ ...prev, employee_id: '' }))
    }
  }, [hasEmployee, selectedCategory?.id])

  // Clear other category text when category changes away from "Other"
  useEffect(() => {
    if (selectedCategory && !isOtherCategory && formData.other_category_text) {
      setFormData((prev) => ({ ...prev, other_category_text: '' }))
    }
  }, [isOtherCategory, selectedCategory?.id])

  // Clear other payment mode text when mode changes away from "other"
  useEffect(() => {
    if (!isOtherPaymentMode && formData.other_payment_mode_text) {
      setFormData((prev) => ({ ...prev, other_payment_mode_text: '' }))
    }
  }, [isOtherPaymentMode])

  const createMutation = useMutation({
    mutationFn: expenseService.createExpense,
    onSuccess: () => {
      toast.success('Expense created successfully')
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['expense-summary'] })
      goBack()
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to create expense')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => expenseService.updateExpense(id, data),
    onSuccess: () => {
      toast.success('Expense updated successfully')
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['expense-summary'] })
      goBack()
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to update expense')
    },
  })

  const isLoading = createMutation.isPending || updateMutation.isPending

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  // Splitting starts as half and half, cash and UPI.
  const toggleSplit = (on) => setFormData((prev) => {
    if (!on) return { ...prev, splits: null }
    const total = parseFloat(prev.amount) || 0
    const half = total ? String(money(total / 2)) : ''
    const rest = total ? String(money(total - money(total / 2))) : ''
    return { ...prev, payment_mode: '', upi_account_id: '', splits: [blankPart('cash', half), blankPart('upi', rest)] }
  })
  const setPart = (index, change) => setFormData((prev) => ({ ...prev, splits: prev.splits.map((p, i) => (i === index ? { ...p, ...change } : p)) }))
  const remaining = money((parseFloat(formData.amount) || 0) - (splits || []).reduce((n, p) => n + (parseFloat(p.amount) || 0), 0))

  const handleSubmit = (e) => {
    e.preventDefault()

    const branchId = formData.branch_id || user?.branchId
    if (!branchId) {
      toast.error('Branch is required')
      return
    }
    if (!formData.category_id) {
      toast.error('Category is required')
      return
    }
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      toast.error('Amount must be greater than 0')
      return
    }
    if (!formData.expense_date) {
      toast.error('Expense date is required')
      return
    }
    if (!splits && !formData.payment_mode) {
      toast.error('Payment mode is required')
      return
    }
    if (hasEmployee && !isEditing && !formData.employee_id) {
      toast.error('Select the employee this is for')
      return
    }
    if (splits) {
      if (splits.some((p) => !(parseFloat(p.amount) > 0))) return toast.error('Enter an amount for every part of the payment')
      if (splits.some((p) => p.mode === 'upi' && !p.upi_account_id)) return toast.error('UPI account is required for UPI payments')
      if (remaining !== 0) return toast.error('The parts must add up to the amount')
    }
    if (!splits && formData.payment_mode === 'upi' && !formData.upi_account_id) {
      toast.error('UPI account is required for UPI payments')
      return
    }

    const data = {
      branch_id: branchId,
      category_id: formData.category_id,
      amount: parseFloat(formData.amount),
      expense_date: formData.expense_date,
      expense_time: formData.expense_time || null,
      ...(splits
        ? { payment_splits: splits.map((p) => ({ mode: p.mode, amount: parseFloat(p.amount), upi_account_id: p.mode === 'upi' ? p.upi_account_id : null, other_text: p.mode === 'other' ? p.other_text.trim() || null : null })) }
        : { payment_mode: formData.payment_mode }),
      upi_account_id: splits ? null : formData.upi_account_id || null,
      employee_id: hasEmployee ? formData.employee_id || null : null,
      ...(owedToEmployee ? { is_paid: formData.is_paid } : {}),
      vendor_name: formData.vendor_name.trim() || null,
      description: formData.description.trim() || null,
      notes: formData.notes.trim() || null,
      other_category_text: formData.other_category_text.trim() || null,
      other_payment_mode_text: formData.other_payment_mode_text.trim() || null,
    }

    if (isEditing) {
      updateMutation.mutate({ id: expense.id, data })
    } else {
      createMutation.mutate(data)
    }
  }

  if (isEditing && expenseLoading) {
    return <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
  }
  if (isEditing && expenseError) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-destructive">{expenseError.response?.data?.error?.message || 'Could not load this expense'}</p>
        <Button variant="outline" onClick={goBack}>Back to expenses</Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-[calc(100vh-7rem)] w-full flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="icon" aria-label="Back to expenses" onClick={goBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isEditing ? 'Edit Expense' : 'Add New Expense'}</h1>
          <p className="text-sm text-gray-500">Fields marked * are required</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
        <Card className="flex flex-1 flex-col">
          <CardContent className="flex-1 divide-y p-0">
            <FormSection title="Expense details" hint="What it was, how much and when">
              {/* Branch (owner selects, others auto-filled) */}
              <Field label={isOwner ? 'Branch *' : 'Branch'}>
                {isOwner ? (
                  <SearchableSelect
                    options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
                    value={formData.branch_id}
                    onChange={(value) => handleChange('branch_id', value)}
                    placeholder="Select branch..."
                  />
                ) : (
                  <Input value={user?.branchName || 'Your Branch'} disabled />
                )}
              </Field>
              <Field label="Category *">
                <SearchableSelect
                  options={categories.map(c => ({ value: c.id, label: c.name }))}
                  value={formData.category_id}
                  onChange={(value) => handleChange('category_id', value)}
                  placeholder="Select category..."
                />
              </Field>
              <Field label="Amount *" htmlFor="exp-amount">
                <Input id="exp-amount" type="number" min="0" step="0.01" value={formData.amount} onChange={(e) => handleChange('amount', e.target.value)} placeholder="0" />
              </Field>
              <Field label="Expense Date *" htmlFor="exp-date">
                <Input id="exp-date" type="date" value={formData.expense_date} onChange={(e) => handleChange('expense_date', e.target.value)} />
              </Field>
              <Field label="Time" htmlFor="exp-time">
                <Input id="exp-time" type="time" value={formData.expense_time} onChange={(e) => handleChange('expense_time', e.target.value)} />
              </Field>
              {isOtherCategory && (
                <Field label="Specify Category *" htmlFor="exp-other-cat">
                  <Input id="exp-other-cat" value={formData.other_category_text} onChange={(e) => handleChange('other_category_text', e.target.value)} placeholder="Enter the category name" maxLength={200} />
                </Field>
              )}
            </FormSection>

            <FormSection title="Payment" hint="How it was paid">
              <label className="col-span-full flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={!!splits} onChange={(e) => toggleSplit(e.target.checked)} />
                <span className="font-medium">Split payment</span>
                <span className="text-xs text-muted-foreground">Paid partly one way, partly another</span>
              </label>
              {splits && (
                <div className="col-span-full space-y-2">
                  {splits.map((part, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <div className="w-36">
                        <SearchableSelect options={PAYMENT_MODES} value={part.mode} onChange={(value) => setPart(i, { mode: value })} placeholder="Mode..." />
                      </div>
                      <Input type="number" min="0" step="0.01" aria-label={`Amount of part ${i + 1}`} className="w-32" placeholder="₹" value={part.amount} onChange={(e) => setPart(i, { amount: e.target.value })} />
                      {part.mode === 'upi' && (
                        <div className="w-56">
                          <SearchableSelect options={upiAccounts.map(acc => ({ value: acc.account_id, label: acc.name }))} value={part.upi_account_id} onChange={(value) => setPart(i, { upi_account_id: value })} placeholder="UPI account..." />
                        </div>
                      )}
                      {part.mode === 'other' && <Input aria-label="Payment mode name" className="w-56" placeholder="Which mode?" maxLength={200} value={part.other_text} onChange={(e) => setPart(i, { other_text: e.target.value })} />}
                      {splits.length > 2 && <Button type="button" size="sm" variant="ghost" onClick={() => setFormData((prev) => ({ ...prev, splits: prev.splits.filter((_, n) => n !== i) }))}>Remove</Button>}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-3">
                    {splits.length < 5 && <Button type="button" size="sm" variant="outline" onClick={() => setFormData((prev) => ({ ...prev, splits: [...prev.splits, blankPart('card', remaining > 0 ? String(remaining) : '')] }))}>Add another part</Button>}
                    <span className={`text-sm ${remaining === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {remaining === 0 ? 'Parts match the amount' : remaining > 0 ? `₹${remaining} still to split` : `₹${-remaining} more than the amount`}
                    </span>
                  </div>
                </div>
              )}
              {!splits && (
                <Field label="Payment Mode *">
                  <SearchableSelect
                    options={PAYMENT_MODES}
                    value={formData.payment_mode}
                    onChange={(value) => handleChange('payment_mode', value)}
                    placeholder="Select mode..."
                  />
                </Field>
              )}
              {isOtherPaymentMode && (
                <Field label="Specify Payment Mode *" htmlFor="exp-other-mode">
                  <Input id="exp-other-mode" value={formData.other_payment_mode_text} onChange={(e) => handleChange('other_payment_mode_text', e.target.value)} placeholder="Enter the payment mode" maxLength={200} />
                </Field>
              )}
              {isUpi && (
                <Field label="UPI Account *">
                  <SearchableSelect
                    options={upiAccounts.map(acc => ({ value: acc.account_id, label: acc.name }))}
                    value={formData.upi_account_id}
                    onChange={(value) => handleChange('upi_account_id', value)}
                    placeholder="Select UPI account..."
                  />
                </Field>
              )}
            </FormSection>

            <FormSection title="Employee" hint="Link this expense to a staff member">
              {!selectedCategory && <p className="col-span-full text-sm text-muted-foreground">Choose a category to link this expense to an employee.</p>}
              {!isStaffRelated && selectedCategory && (
                <label className="col-span-full flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={formData.for_employee} onChange={(e) => handleChange('for_employee', e.target.checked)} />
                  <span>
                    <span className="font-medium">This is for an employee</span>
                    <span className="block text-xs text-muted-foreground">For example something an employee paid for, which you owe them back.</span>
                  </span>
                </label>
              )}
              {/* Employee (Staff Advance / Staff Salary, or any category marked "for an employee") */}
              {hasEmployee && (
                <Field label="Employee *">
                  <SearchableSelect
                    options={employees.map(emp => ({
                      value: emp.employee_id,
                      label: emp.employee_code ? `${emp.full_name} (${emp.employee_code})` : emp.full_name,
                    }))}
                    value={formData.employee_id}
                    onChange={(value) => handleChange('employee_id', value)}
                    placeholder={
                      !branchIdForEmployees
                        ? 'Select a branch first...'
                        : employeesLoading
                          ? 'Loading employees...'
                          : 'Select employee...'
                    }
                    disabled={!branchIdForEmployees}
                  />
                  {branchIdForEmployees && !employeesLoading && employees.length === 0 && (
                    <p className="text-xs text-muted-foreground">No active employees found for this branch.</p>
                  )}
                </Field>
              )}
              {owedToEmployee && (
                <label className="flex items-start gap-2 rounded-md border p-3 text-sm sm:col-span-2">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={formData.is_paid} onChange={(e) => handleChange('is_paid', e.target.checked)} />
                  <span>
                    <span className="font-medium">Already paid to the employee</span>
                    <span className="block text-xs text-muted-foreground">Leave it unticked if you still owe this amount. It will then be added to their pay in the next payroll cycle.</span>
                  </span>
                </label>
              )}
            </FormSection>

            <FormSection title="Additional information" hint="Optional">
              <Field label="Vendor Name" htmlFor="exp-vendor">
                <Input id="exp-vendor" value={formData.vendor_name} onChange={(e) => handleChange('vendor_name', e.target.value)} placeholder="Vendor or supplier name" />
              </Field>
              <Field label="Description" htmlFor="exp-desc">
                <Input id="exp-desc" value={formData.description} onChange={(e) => handleChange('description', e.target.value)} placeholder="What is this expense for?" />
              </Field>
              <Field label="Notes" htmlFor="exp-notes">
                <Input id="exp-notes" value={formData.notes} onChange={(e) => handleChange('notes', e.target.value)} placeholder="Additional notes" />
              </Field>
            </FormSection>
          </CardContent>

          <div className="flex justify-end gap-2 border-t bg-secondary/30 px-4 py-3 sm:px-6">
            <Button type="button" variant="outline" onClick={goBack} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isEditing ? 'Update Expense' : 'Create Expense'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  )
}

export default ExpenseFormPage
