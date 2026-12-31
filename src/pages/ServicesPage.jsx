import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { serviceService } from '@/services/service.service'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { useCan } from '@/lib/permissions'
import CategoryModal from '@/components/modals/CategoryModal'
import { formatCurrency } from '@/lib/utils'
import { Plus, Star, Pencil, FolderPlus } from 'lucide-react'
import Can from '@/components/auth/Can'

const kbdOnPrimary = 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground'

function ServicesPage() {
  const navigate = useNavigate()
  const can = useCan()
  const canManage = can('services.manage')
  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText.trim())
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['services', { search }],
    queryFn: () => serviceService.getServices({
      search,
      is_active: 'true',
    }),
    placeholderData: (prev) => prev,
  })

  // One flat list sorted by category (Uncategorized last), then in the order the API returned.
  const services = useMemo(() => {
    const list = (data?.data || []).map((s, i) => ({ s, i, cat: s.category?.category_name || '' }))
    list.sort((a, b) => {
      if (!a.cat !== !b.cat) return a.cat ? -1 : 1
      return a.cat.localeCompare(b.cat) || a.i - b.i
    })
    return list.map((x) => x.s)
  }, [data])
  const paged = usePaged(services, fit.pageSize ?? 20) // the API returns every service; page them on screen

  const addService = () => navigate('/services/new')
  const editService = (s) => navigate(`/services/${s.service_id}/edit`)

  return (
    <DataList
      fit={fit}
      title="Services"
      subtitle="Manage your service catalog."
      headerActions={
        <>
          <Button size="sm" variant="outline" onClick={() => setCategoryModalOpen(true)}>
            <FolderPlus className="mr-1.5 h-4 w-4" />Manage categories<Kbd className="ml-2">c</Kbd>
          </Button>
          <Can permission="services.manage">
            <Button size="sm" onClick={addService}>
              <Plus className="mr-1.5 h-4 w-4" />Add service<Kbd className={kbdOnPrimary}>a</Kbd>
            </Button>
          </Can>
        </>
      }
      search={{ value: searchText, onChange: setSearchText, placeholder: 'Search services...' }}
      columns={[
        { header: 'Category', className: 'text-gray-600', cell: (s) => s.category?.category_name || 'Uncategorized' },
        { header: 'Code', className: 'font-mono tabular-nums', cell: (s) => s.code },
        { header: 'Service', className: 'font-medium', cell: (s) => s.service_name },
        { header: 'Price', className: 'font-bold tabular-nums', cell: (s) => formatCurrency(s.price) },
        { header: 'Duration', className: 'whitespace-nowrap', cell: (s) => (s.duration_minutes ? `${s.duration_minutes} min` : '-') },
        {
          header: 'Employee type', wrap: true,
          cell: (s) => (
            <Badge variant={s.is_multi_employee ? 'default' : 'outline'}>
              {s.is_multi_employee ? (s.employee_count ? `Multiple (${s.employee_count})` : 'Multiple') : 'Single'}
            </Badge>
          ),
        },
        {
          header: 'Star points', wrap: true,
          cell: (s) => (<div className="flex items-center"><Star className="mr-1 h-4 w-4 fill-yellow-500 text-yellow-500" />{s.star_points}</div>),
        },
        {
          header: 'Status', wrap: true,
          cell: (s) => (<Badge variant={s.is_active ? 'success' : 'secondary'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>),
        },
        ...(canManage ? [{
          header: '', className: 'w-[60px]', actions: true, wrap: true,
          cell: (s) => (<Button variant="ghost" size="sm" aria-label={`Edit ${s.service_name}`} onClick={() => editService(s)}><Pencil className="h-4 w-4" /></Button>),
        }] : []),
      ]}
      rows={paged.pageItems}
      rowKey={(s) => s.service_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Error loading services. Please try again."
      emptyTitle="No services found."
      emptyHint={canManage ? 'Press a to add the first service.' : undefined}
      filtered={!!search}
      onClearFilters={() => setSearchText('')}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={canManage ? editService : undefined}
      actions={canManage ? { e: { run: editService, label: 'edit' } } : {}}
      global={{
        c: { run: () => setCategoryModalOpen(true), label: 'categories' },
        ...(canManage ? { a: { run: addService, label: 'add service' } } : {}),
      }}
      noun="services"
    >
      <CategoryModal open={categoryModalOpen} onOpenChange={setCategoryModalOpen} />
    </DataList>
  )
}

export default ServicesPage
