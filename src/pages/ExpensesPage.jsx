import { useState, useEffect } from 'react'
import AdvanceApprovals from '@/components/expenses/AdvanceApprovals'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { expenseService } from '@/services/expense.service'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { Badge } from '@/components/ui/badge'
import { formatDateStored, formatCurrency } from '@/lib/utils'
import { addDays, istTodayStr, rangeFor } from '@/components/reports/reportRange'
import {
  Plus,
  Wallet,
  Pencil,
  Trash2,
  Filter,
  X,
  Tag,
} from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { useSessionState } from '@/hooks/useSessionState'
import ExpenseCategoryModal from '@/components/modals/ExpenseCategoryModal'
import { SelectField } from '@/components/ui/select-field'
import { confirmAction } from '@/lib/dialogs'
import CategoryFilter from '@/components/expenses/CategoryFilter'
import { useCan } from '@/lib/permissions'
import Can from '@/components/auth/Can'
import { upsertInLists, removeFromLists } from '@/lib/cacheSync'

const PAYMENT_MODES = [
  { value: '', label: 'All Modes' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'online', label: 'Online' },
  { value: 'other', label: 'Other' },
]

const PAYMENT_MODE_LABELS = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  online: 'Online',
  other: 'Other',
}

const asFilter = ({ from, to }) => ({ start_date: from, end_date: to })

// India calendar days (never the browser's midnight converted to UTC, which lands on the day before).
const DATE_PRESETS = [
  { label: 'Today', getValue: () => asFilter(rangeFor('today')) },
  { label: 'This Week', getValue: () => {
    const today = istTodayStr()
    const sunday = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay())
    return { start_date: sunday, end_date: today }
  }},
  { label: 'This Month', getValue: () => asFilter(rangeFor('month')) },
  { label: 'Last Month', getValue: () => asFilter(rangeFor('last-month')) },
]

function ExpensesPage() {
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const can = useCan()
  const canCreateCategory = can('expenses.categories')
  const canDeleteExpense = can('expenses.manage')

  const navigate = useNavigate()
  const fit = useFitRows()
  const { pageSize } = fit

  // Tab state
  const [activeTab, setActiveTab] = useSessionState('expenses.tab', 'expenses')

  // Filter state
  const [search, setSearch] = useSessionState('expenses.search', '')
  const [page, setPage] = useSessionState('expenses.page', 1)
  const [categoryExclude, setCategoryExclude] = useSessionState('expenses.categoryExclude', []) // categories that are unticked in the filter (hidden)
  const [paymentMode, setPaymentMode] = useSessionState('expenses.paymentMode', '')
  const [startDate, setStartDate] = useSessionState('expenses.startDate', '')
  const [endDate, setEndDate] = useSessionState('expenses.endDate', '')
  const [branchFilter, setBranchFilter] = useSessionState('expenses.branchFilter', '')
  const [showFilters, setShowFilters] = useSessionState('expenses.showFilters', false)

  // Modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState(null)

  // Fetch branches (owner only, for filter dropdown)
  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })
  const branches = branchesData?.data || []

  // Fetch categories (for filter dropdown + categories tab)
  const { data: categoriesData } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: expenseService.getCategories,
  })
  const allCategories = categoriesData?.data || []

  // Build query params for expenses
  const searchD = useDebounced(search.trim())
  const queryParams = {
    page,
    limit: pageSize,
    search: searchD || undefined,
    exclude_categories: categoryExclude.length ? categoryExclude.join(',') : undefined,
    payment_mode: paymentMode || undefined,
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    branch_id: branchFilter || undefined,
  }

  // Fetch expenses
  const { data: expensesData, isLoading: expensesLoading, isFetching: expensesFetching, error: expensesError } = useQuery({
    queryKey: ['expenses', queryParams],
    queryFn: () => expenseService.getExpenses(queryParams),
    enabled: pageSize != null && activeTab === 'expenses', // wait for the first measurement: one request, not two
    placeholderData: (prev) => prev,
  })
  const expenses = expensesData?.data || []
  const pagination = expensesData?.pagination || { page: 1, total_pages: 1, total: 0 }

  // Fetch summary (owner only)
  const summaryParams = {
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    branch_id: branchFilter || undefined,
  }
  const { data: summaryData } = useQuery({
    queryKey: ['expense-summary', summaryParams],
    queryFn: () => expenseService.getSummary(summaryParams),
    enabled: isOwner,
  })
  const summary = summaryData?.data || null

  // Delete expense mutation
  const deleteExpenseMutation = useMutation({
    mutationFn: (id) => expenseService.deleteExpense(id),
    onSuccess: () => {
      toast.success('Expense deleted')
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['expense-summary'] })
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to delete expense')
    },
  })

  // Toggle category active/inactive
  const toggleCategoryMutation = useMutation({
    mutationFn: ({ id, is_active }) => expenseService.updateCategory(id, { is_active }),
    onSuccess: (res) => {
      toast.success('Category status updated')
      upsertInLists(queryClient, ['expense-categories'], res.data)
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to update category')
    },
  })

  // Delete category mutation
  const deleteCategoryMutation = useMutation({
    mutationFn: (id) => expenseService.deleteCategory(id),
    onSuccess: (_res, id) => {
      toast.success('Category deleted')
      removeFromLists(queryClient, ['expense-categories'], id)
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to delete category')
    },
  })

  useEffect(() => { setPage(1) }, [pageSize]) // eslint-disable-line react-hooks/exhaustive-deps
  const categoriesPaged = usePaged(allCategories, pageSize ?? 20)

  const hasActiveFilters = startDate || endDate || paymentMode || branchFilter || categoryExclude.length > 0

  const clearFilters = () => {
    setStartDate('')
    setEndDate('')
    setPaymentMode('')
    setBranchFilter('')
    setCategoryExclude([])
    setSearch('')
    setPage(1)
  }

  const applyDatePreset = (preset) => {
    const { start_date, end_date } = preset.getValue()
    setStartDate(start_date)
    setEndDate(end_date)
    setPage(1)
  }

  const handleAddExpense = () => navigate('/expenses/new')

  const handleEditExpense = (expense) => navigate(`/expenses/${expense.id}/edit`)

  const handleAddCategory = () => {
    setSelectedCategory(null)
    setCategoryModalOpen(true)
  }

  const handleEditCategory = (category) => {
    setSelectedCategory(category)
    setCategoryModalOpen(true)
  }


  const askDeleteExpense = async (expense) => {
    if (await confirmAction('Delete this expense?')) deleteExpenseMutation.mutate(expense.id)
  }
  const askDeleteCategory = async (cat) => {
    if (await confirmAction(`Delete category "${cat.name}"?`)) deleteCategoryMutation.mutate(cat.id)
  }
  const canDeleteCategory = (cat) => can('expenses.categories_delete') && (cat.expense_count ?? 0) === 0
  const toggleCategory = (cat) => toggleCategoryMutation.mutate({ id: cat.id, is_active: !cat.is_active })

  const tabs = (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="tablist" aria-label="View">
      {[['expenses', 'Expenses', Wallet], ['categories', 'Categories', Tag]].map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={activeTab === key}
          onClick={() => setActiveTab(key)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${activeTab === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon className="h-4 w-4" />{label}
        </button>
      ))}
    </div>
  )
  const modals = (
    <ExpenseCategoryModal open={categoryModalOpen} onOpenChange={setCategoryModalOpen} category={selectedCategory} />
  )
  const addKey = 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground'

  if (activeTab === 'categories') {
    return (
      <DataList
        key="categories"
        fit={fit}
        title="Expenses"
        subtitle="Expense categories."
        headerActions={canCreateCategory ? (
          <Button size="sm" onClick={handleAddCategory}>
            <Plus className="mr-1.5 h-4 w-4" />Add category<Kbd className={addKey}>a</Kbd>
          </Button>
        ) : null}
        tabs={tabs}
        columns={[
          { header: 'Name', className: 'font-medium', cell: (c) => c.name },
          { header: 'Description', className: 'text-gray-500', cell: (c) => c.description || '—' },
          {
            header: 'Status', wrap: true, actions: true,
            cell: (c) => canCreateCategory ? (
              <button type="button" onClick={() => toggleCategory(c)} disabled={toggleCategoryMutation.isPending} aria-label={`${c.is_active ? 'Deactivate' : 'Activate'} ${c.name}`}>
                <Badge variant={c.is_active ? 'success' : 'secondary'} className="cursor-pointer">{c.is_active ? 'Active' : 'Inactive'}</Badge>
              </button>
            ) : (
              <Badge variant={c.is_active ? 'success' : 'secondary'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>
            ),
          },
          { header: 'Expenses', className: 'text-right tabular-nums', cell: (c) => c.expense_count ?? 0 },
          {
            header: 'Actions', className: 'text-right', actions: true, wrap: true,
            cell: (c) => (
              <>
                {canCreateCategory && <Button variant="ghost" size="sm" aria-label={`Edit ${c.name}`} onClick={() => handleEditCategory(c)}><Pencil className="h-4 w-4" /></Button>}
                {canDeleteCategory(c) && <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" aria-label={`Delete ${c.name}`} onClick={() => askDeleteCategory(c)} disabled={deleteCategoryMutation.isPending}><Trash2 className="h-4 w-4" /></Button>}
              </>
            ),
          },
        ]}
        rows={categoriesPaged.pageItems}
        rowKey={(c) => c.id}
        isLoading={!categoriesData}
        emptyTitle="No categories yet"
        paging={{ page: categoriesPaged.page, totalPages: categoriesPaged.totalPages, total: categoriesPaged.total, setPage: categoriesPaged.setPage }}
        onOpen={canCreateCategory ? handleEditCategory : undefined}
        actions={{
          ...(canCreateCategory ? { e: { run: handleEditCategory, label: 'edit' }, t: { run: toggleCategory, label: 'active / inactive' } } : {}),
          x: { run: (c) => { if (canDeleteCategory(c)) askDeleteCategory(c) }, label: 'delete' },
        }}
        global={canCreateCategory ? { a: { run: handleAddCategory, label: 'add category' }, n: { run: handleAddCategory } } : {}}
        noun="categories"
      >
        {modals}
      </DataList>
    )
  }

  const filterControls = (
    <>
      <Button size="sm" variant={showFilters ? 'default' : 'outline'} onClick={() => setShowFilters(!showFilters)}>
        <Filter className="mr-1.5 h-4 w-4" />Filters
        {hasActiveFilters && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400" />}
      </Button>
      {showFilters && (
        <div className="flex w-full flex-wrap items-end gap-3 border-t pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_PRESETS.map((preset) => (
              <Button key={preset.label} variant="outline" size="sm" className="h-8 text-xs" onClick={() => applyDatePreset(preset)}>{preset.label}</Button>
            ))}
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">From</Label>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">To</Label>
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Category</Label>
            <CategoryFilter categories={allCategories} excluded={categoryExclude} onChange={(next) => { setCategoryExclude(next); setPage(1) }} />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Payment mode</Label>
            <SelectField className="h-9 min-w-[130px] rounded-md border px-3 text-sm" value={paymentMode} onChange={(e) => { setPaymentMode(e.target.value); setPage(1) }}>
              {PAYMENT_MODES.map((m) => (<option key={m.value} value={m.value}>{m.label}</option>))}
            </SelectField>
          </div>
          {isOwner && (
            <div>
              <Label className="mb-1 block text-xs text-gray-500">Branch</Label>
              <SelectField className="h-9 min-w-[150px] rounded-md border px-3 text-sm" value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}>
                <option value="">All Branches</option>
                {branches.map((b) => (<option key={b.branch_id} value={b.branch_id}>{b.name}</option>))}
              </SelectField>
            </div>
          )}
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9"><X className="mr-1 h-4 w-4" />Clear</Button>
          )}
        </div>
      )}
    </>
  )

  return (
    <>
      <AdvanceApprovals />
    <DataList
      key="expenses"
      fit={fit}
      title="Expenses"
      subtitle="Track and manage salon expenses."
      headerActions={
        <Can permission="expenses.manage">
          <Button size="sm" onClick={handleAddExpense}>
            <Plus className="mr-1.5 h-4 w-4" />Add expense<Kbd className={addKey}>a</Kbd>
          </Button>
        </Can>
      }
      tabs={tabs}
      summary={isOwner && summary ? (
        <span className="flex gap-4 text-sm">
          <span><b className="tabular-nums">{formatCurrency(summary.total_amount || 0)}</b> <span className="text-muted-foreground">total</span></span>
          <span><b className="tabular-nums">{summary.total_count || 0}</b> <span className="text-muted-foreground">expenses</span></span>
        </span>
      ) : null}
      search={{ value: search, onChange: (v) => { setSearch(v); setPage(1) }, placeholder: 'Search expenses...' }}
      filters={filterControls}
      columns={[
        {
          header: 'Date', className: 'whitespace-nowrap',
          cell: (x) => (<>{formatDateStored(x.expense_date)}{x.expense_time && <span className="ml-1 text-xs text-muted-foreground">{x.expense_time}</span>}</>),
        },
        {
          header: 'Category', wrap: true,
          cell: (x) => (<><Badge variant="outline">{x.category_name}</Badge>{x.other_category_text && <span className="ml-1 text-xs text-gray-500">({x.other_category_text})</span>}</>),
        },
        { header: 'Description', className: 'max-w-[220px]', cell: (x) => x.description || x.vendor_name || '—' },
        { header: 'Amount', className: 'text-right font-bold tabular-nums', cell: (x) => formatCurrency(x.amount) },
        {
          header: 'Mode', wrap: true,
          cell: (x) => (x.payment_splits ? (
            <div className="space-y-0.5">
              {x.payment_splits.map((p, i) => (
                <div key={i} className="whitespace-nowrap">
                  <Badge variant="secondary">{PAYMENT_MODE_LABELS[p.mode] || p.mode}</Badge>
                  <span className="ml-1 text-xs tabular-nums text-gray-600">{formatCurrency(p.amount)}{p.upi_account_name || p.other_text ? ` (${p.upi_account_name || p.other_text})` : ''}</span>
                </div>
              ))}
            </div>
          ) : (
            <>
              <Badge variant="secondary">{PAYMENT_MODE_LABELS[x.payment_mode] || x.payment_mode}</Badge>
              {x.upi_account_name && <span className="ml-1 text-xs text-gray-500">({x.upi_account_name})</span>}
              {x.other_payment_mode_text && <span className="ml-1 text-xs text-gray-500">({x.other_payment_mode_text})</span>}
            </>
          )),
        },
        ...(isOwner ? [{ header: 'Branch', cell: (x) => x.branch_name }] : []),
        { header: 'Created by', className: 'max-w-[120px]', cell: (x) => x.created_by_name },
        {
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (x) => (
            <>
              <Button variant="ghost" size="sm" aria-label="Edit expense" onClick={() => handleEditExpense(x)}><Pencil className="h-4 w-4" /></Button>
              {canDeleteExpense && <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" aria-label="Delete expense" onClick={() => askDeleteExpense(x)} disabled={deleteExpenseMutation.isPending}><Trash2 className="h-4 w-4" /></Button>}
            </>
          ),
        },
      ]}
      rows={expenses}
      rowKey={(x) => x.id}
      isLoading={expensesLoading}
      isFetching={expensesFetching}
      error={expensesError}
      errorText="Could not load expenses. Try again."
      emptyTitle="No expenses yet"
      emptyHint="Press a to add your first expense."
      filtered={!!searchD || !!hasActiveFilters}
      onClearFilters={clearFilters}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={handleEditExpense}
      actions={{
        e: { run: handleEditExpense, label: 'edit' },
        ...(canDeleteExpense ? { x: { run: askDeleteExpense, label: 'delete' } } : {}),
      }}
      global={{ a: { run: handleAddExpense, label: 'add expense' }, n: { run: handleAddExpense } }}
      noun="expenses"
    >
      {modals}
    </DataList>
    </>
  )
}

export default ExpensesPage
