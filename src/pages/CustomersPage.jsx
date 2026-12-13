import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { customerService } from '@/services/customer.service'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import CustomerModal from '@/components/modals/CustomerModal'
import { formatDate, formatCurrency } from '@/lib/utils'
import { Plus, Users, Pencil, Star } from 'lucide-react'
import Can from '@/components/auth/Can'
import GoogleReviewsPanel from '@/components/customers/GoogleReviewsPanel'
import { useUrlState } from '@/hooks/useUrlState'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { useCan } from '@/lib/permissions'

const VIEWS = [
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'reviews', label: 'Google reviews', icon: Star },
]

function CustomersPage() {
  const navigate = useNavigate()
  const [view, setView] = useUrlState('view', 'customers')
  const can = useCan()
  const canOpen = can('customers.edit') // who may open or change a customer
  const canCreate = can('customers.create')
  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText.trim())
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const fit = useFitRows()
  const { pageSize } = fit

  useEffect(() => { setPage(1) }, [search, pageSize])

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['customers', { page, search, limit: pageSize }],
    queryFn: () => customerService.getCustomers({ page, limit: pageSize, search }),
    enabled: pageSize != null && view === 'customers', // wait for the first measurement: one request, not two
    placeholderData: (prev) => prev,
  })
  const customers = data?.data || []
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 }

  const handleAdd = () => { setEditingCustomer(null); setModalOpen(true) }
  const handleEdit = (customer) => { setEditingCustomer(customer); setModalOpen(true) }

  const tabs = (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="tablist" aria-label="View">
      {VIEWS.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={view === key}
          onClick={() => setView(key)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${view === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon className="h-4 w-4" />{label}
        </button>
      ))}
    </div>
  )

  const modal = <CustomerModal open={modalOpen} onOpenChange={setModalOpen} customer={editingCustomer} />

  if (view === 'reviews') {
    return (
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-sm text-gray-500">Google reviews from customers.</p>
        </div>
        {tabs}
        <GoogleReviewsPanel />
        {modal}
      </div>
    )
  }

  return (
    <DataList
      fit={fit}
      title="Customers"
      subtitle="Find, open and edit customers."
      headerActions={
        <Can permission="customers.create">
          <Button size="sm" onClick={handleAdd}>
            <Plus className="mr-1.5 h-4 w-4" />Add customer<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
          </Button>
        </Can>
      }
      tabs={tabs}
      search={{ value: searchText, onChange: setSearchText, placeholder: 'Search by name, phone or customer ID...' }}
      columns={[
        { header: 'ID', className: 'font-mono text-[13px]', cell: (c) => c.customer_code || '-' },
        { header: 'Name', className: 'font-medium', cell: (c) => c.customer_name },
        { header: 'Phone', cell: (c) => c.phone_masked || '-' },
        { header: 'Gender', className: 'capitalize', cell: (c) => c.gender || '-' },
        { header: 'Visits', className: 'text-right tabular-nums', cell: (c) => c.total_visits },
        { header: 'Total spent', className: 'text-right tabular-nums', cell: (c) => formatCurrency(c.total_spent) },
        { header: 'Last visit', cell: (c) => (c.last_visit_date ? formatDate(c.last_visit_date) : 'Never') },
        ...(canOpen ? [{
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (c) => (
            <Button variant="ghost" size="sm" aria-label={`Edit ${c.customer_name}`} onClick={() => handleEdit(c)}>
              <Pencil className="h-4 w-4" />
            </Button>
          ),
        }] : []),
      ]}
      rows={customers}
      rowKey={(c) => c.customer_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load customers. Try again."
      emptyTitle="No customers yet"
      emptyHint={canCreate ? 'Press a to add the first customer.' : undefined}
      filtered={!!search}
      onClearFilters={() => setSearchText('')}
      paging={{ page, totalPages: pagination.totalPages, total: pagination.total, setPage }}
      onOpen={canOpen ? (c) => navigate(`/customers/${c.customer_id}`) : undefined}
      actions={canOpen ? { e: { run: handleEdit, label: 'edit' } } : {}}
      global={canCreate ? { a: { run: handleAdd, label: 'add customer' } } : {}}
      noun="customers"
      summary={<span className="text-sm"><b className="tabular-nums">{pagination.total}</b> <span className="text-muted-foreground">customers</span></span>}
    >
      {modal}
    </DataList>
  )
}

export default CustomersPage
