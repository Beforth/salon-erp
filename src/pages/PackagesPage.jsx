import { useNavigate } from 'react-router-dom'
import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { serviceService } from '@/services/service.service'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useCan } from '@/lib/permissions'
import PackageCategoryModal from '@/components/modals/PackageCategoryModal'
import { formatCurrency } from '@/lib/utils'
import { Package, Plus, Pencil, Calendar, Tag, FolderPlus } from 'lucide-react'
import Can from '@/components/auth/Can'

function PackagesPage() {
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const navigate = useNavigate()
  const can = useCan()
  const canManage = can('packages.manage')
  const [search, setSearch] = useState('')
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['packages'],
    queryFn: () => serviceService.getPackages(),
  })

  const packages = data?.data || []

  // Filter by search, then keep packages of one category together (the old page grouped them by category)
  const filteredPackages = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q ? packages.filter((pkg) => pkg.package_name.toLowerCase().includes(q)) : packages
    const order = new Map()
    list.forEach((pkg) => {
      const key = pkg.category?.category_id || 'uncategorized'
      if (!order.has(key)) order.set(key, order.size)
    })
    return list
      .map((pkg, i) => ({ pkg, i, g: order.get(pkg.category?.category_id || 'uncategorized') }))
      .sort((a, b) => a.g - b.g || a.i - b.i)
      .map((x) => x.pkg)
  }, [packages, search])
  const paged = usePaged(filteredPackages, fit.pageSize ?? 20)

  const handleAddPackage = () => navigate('/packages/new')
  const handleEditPackage = (pkg) => navigate(`/packages/${pkg.package_id}/edit`)
  const openCategories = () => setCategoryModalOpen(true)
  const addKey = 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground'

  return (
    <DataList
      fit={fit}
      title="Packages"
      subtitle="Create and manage service packages."
      headerActions={
        <>
          <Button size="sm" variant="outline" onClick={openCategories}>
            <FolderPlus className="mr-1.5 h-4 w-4" />Manage categories<Kbd className="ml-2">m</Kbd>
          </Button>
          <Can permission="packages.manage">
            <Button size="sm" onClick={handleAddPackage}>
              <Plus className="mr-1.5 h-4 w-4" />Create package<Kbd className={addKey}>a</Kbd>
            </Button>
          </Can>
        </>
      }
      search={{ value: search, onChange: setSearch, placeholder: 'Search packages...' }}
      columns={[
        {
          header: 'Package',
          cell: (pkg) => (
            <span title={pkg.description || undefined}>
              <Package className="mr-2 inline h-4 w-4 text-primary" />
              <span className="font-medium">{pkg.package_name}</span>
              {pkg.description && <span className="ml-2 text-xs text-gray-500">{pkg.description}</span>}
            </span>
          ),
        },
        { header: 'Category', className: 'text-gray-600', cell: (pkg) => pkg.category?.name || 'Uncategorized' },
        {
          header: 'Services',
          cell: (pkg) => {
            const list = pkg.services || []
            const text = list.slice(0, 3).map((s) => `${s.service_name} × ${s.quantity}`).join(', ')
            const full = list.map((s) => `${s.service_name} × ${s.quantity}`).join(', ')
            return (
              <span title={full}>
                {text || '—'}
                {list.length > 3 && <Badge variant="secondary" className="ml-1.5 text-xs">+{list.length - 3} more</Badge>}
                {pkg.total_services > 0 && <span className="ml-2 text-xs text-gray-500">({pkg.total_services} total)</span>}
              </span>
            )
          },
        },
        { header: 'Individual price', className: 'text-right tabular-nums text-gray-500', cell: (pkg) => (pkg.individual_price > 0 ? formatCurrency(pkg.individual_price) : '—') },
        { header: 'Package price', className: 'text-right font-bold tabular-nums text-primary', cell: (pkg) => (pkg.package_price != null ? formatCurrency(pkg.package_price) : '—') },
        {
          header: 'Savings', wrap: true,
          cell: (pkg) => (pkg.savings > 0 ? (
            <Badge variant="success" className="bg-green-100 text-green-700"><Tag className="mr-1 h-3 w-3" />Save {formatCurrency(pkg.savings)}</Badge>
          ) : '-'),
        },
        {
          header: 'Validity', className: 'whitespace-nowrap text-gray-600',
          cell: (pkg) => (<><Calendar className="mr-1 inline h-3 w-3" />{pkg.validity_days} days</>),
        },
        {
          header: 'Status', wrap: true,
          cell: (pkg) => <Badge variant={pkg.is_active ? 'success' : 'secondary'}>{pkg.is_active ? 'Active' : 'Inactive'}</Badge>,
        },
        ...(canManage ? [{
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (pkg) => (
            <Button variant="ghost" size="sm" aria-label={`Edit ${pkg.package_name}`} onClick={() => handleEditPackage(pkg)}><Pencil className="h-4 w-4" /></Button>
          ),
        }] : []),
      ]}
      rows={paged.pageItems}
      rowKey={(pkg) => pkg.package_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Error loading packages. Please try again."
      emptyTitle="No packages found."
      emptyHint={canManage ? 'Press a to create your first package.' : undefined}
      filtered={!!search.trim()}
      onClearFilters={() => setSearch('')}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={canManage ? handleEditPackage : undefined}
      actions={canManage ? { e: { run: handleEditPackage, label: 'edit' } } : {}}
      global={{
        m: { run: openCategories, label: 'manage categories' },
        ...(canManage ? { a: { run: handleAddPackage, label: 'create package' } } : {}),
      }}
      noun="packages"
    >
      <PackageCategoryModal open={categoryModalOpen} onOpenChange={setCategoryModalOpen} />
    </DataList>
  )
}

export default PackagesPage
