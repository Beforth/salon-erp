import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, Smartphone, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useCan } from '@/lib/permissions'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { formatCurrency } from '@/lib/utils'
import { upiAccountService } from '@/services/upiAccount.service'
import { branchService } from '@/services/branch.service'
import UpiAccountModal from '@/components/modals/UpiAccountModal'
import { confirmAction } from '@/lib/dialogs'
import Can from '@/components/auth/Can'
import { useSessionState } from '@/hooks/useSessionState'
import { removeFromLists } from '@/lib/cacheSync'

export default function UpiAccountsPage() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()
  const can = useCan()
  const canManage = can('upi.manage')
  const canDelete = can('upi.delete')
  const fit = useFitRows()
  const [tab, setTab] = useSessionState('upi.tab', 'accounts')

  const [modalOpen, setModalOpen] = useState(false)
  const [editAccount, setEditAccount] = useState(null)
  const [collectionDate, setCollectionDate] = useState(new Date().toISOString().split('T')[0])
  const [collectionBranch, setCollectionBranch] = useSessionState('upi.branch', user?.branchId || '')

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches(),
  })
  const branches = branchesData?.data || []

  const { data: accountsData, isLoading: accountsLoading, isFetching: accountsFetching, error: accountsError } = useQuery({
    queryKey: ['upi-accounts', user?.branchId],
    queryFn: () => upiAccountService.getAccounts({ branch_id: user?.branchId }),
  })
  const accounts = accountsData?.data || []

  const { data: collectionData, isLoading: collectionLoading, isFetching: collectionFetching, error: collectionError } = useQuery({
    queryKey: ['upi-daily-collection', { date: collectionDate, branch: collectionBranch }],
    queryFn: () => upiAccountService.getDailyCollection({
      date: collectionDate,
      branch_id: collectionBranch || undefined,
    }),
  })
  const collection = collectionData?.data || collectionData || {}
  const collectionAccounts = collection.accounts || []

  const deleteMutation = useMutation({
    mutationFn: (id) => upiAccountService.deleteAccount(id),
    onSuccess: (_res, id) => {
      toast.success('Account deleted')
      removeFromLists(queryClient, ['upi-accounts'], id, { idField: 'account_id' })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed'),
  })

  const handleDelete = async (acc) => {
    if (await confirmAction(`Delete UPI account "${acc.name}"?`)) {
      deleteMutation.mutate(acc.account_id)
    }
  }

  const accountsPaged = usePaged(accounts, fit.pageSize ?? 20)
  const collectionPaged = usePaged(collectionAccounts, fit.pageSize ?? 20)

  const openAdd = () => { setEditAccount(null); setModalOpen(true) }
  const openEdit = (acc) => { setEditAccount(acc); setModalOpen(true) }
  const switchTab = () => setTab(tab === 'accounts' ? 'collection' : 'accounts')

  const tabs = (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="tablist" aria-label="View">
      {[['accounts', 'Accounts', Smartphone], ['collection', 'Daily collection', Wallet]].map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={tab === key}
          onClick={() => setTab(key)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon className="h-4 w-4" />{label}
        </button>
      ))}
    </div>
  )
  const modal = (
    <UpiAccountModal
      open={modalOpen}
      onOpenChange={(open) => { setModalOpen(open); if (!open) setEditAccount(null) }}
      editAccount={editAccount}
    />
  )
  const tabKey = { t: { run: switchTab, label: tab === 'accounts' ? 'daily collection' : 'accounts' } }

  if (tab === 'collection') {
    return (
      <DataList
        key="collection"
        fit={fit}
        title="UPI Accounts"
        subtitle="Daily collection per UPI account."
        tabs={tabs}
        summary={collectionAccounts.length > 0 ? (
          <span className="text-sm"><b className="tabular-nums">{formatCurrency(collection.grand_total || 0)}</b> <span className="text-muted-foreground">grand total</span></span>
        ) : null}
        filters={
          <>
            <div className="flex items-center gap-2">
              <Label className="text-xs text-gray-500">Date</Label>
              <Input type="date" value={collectionDate} onChange={(e) => setCollectionDate(e.target.value)} className="h-9 w-[150px]" />
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs text-gray-500">Branch</Label>
              <SearchableSelect
                options={[{ value: 'all', label: 'All Branches' }, ...branches.map((b) => ({ value: b.branch_id, label: b.name }))]}
                value={collectionBranch}
                onChange={(val) => setCollectionBranch(val === 'all' ? '' : val)}
                placeholder="All branches"
                triggerClassName="w-[160px]"
              />
            </div>
          </>
        }
        columns={[
          { header: 'Account', className: 'font-medium', cell: (acc) => acc.account_name },
          { header: 'Transactions', className: 'text-right tabular-nums', cell: (acc) => acc.transaction_count },
          { header: 'Total amount', className: 'text-right font-semibold tabular-nums', cell: (acc) => formatCurrency(acc.total_amount) },
        ]}
        rows={collectionPaged.pageItems}
        rowKey={(acc) => acc.account_id || 'unassigned'}
        isLoading={collectionLoading}
        isFetching={collectionFetching}
        error={collectionError}
        errorText="Could not load the collection report. Try again."
        emptyTitle="No UPI transactions for this date"
        paging={{ page: collectionPaged.page, totalPages: collectionPaged.totalPages, total: collectionPaged.total, setPage: collectionPaged.setPage }}
        global={tabKey}
        legendExtra={[]}
        noun="accounts"
      >
        {modal}
      </DataList>
    )
  }

  return (
    <DataList
      key="accounts"
      fit={fit}
      title="UPI Accounts"
      subtitle="Manage UPI sound box accounts and view daily collections."
      headerActions={
        <Can permission="upi.manage">
          <Button size="sm" onClick={openAdd}>
            <Plus className="mr-1.5 h-4 w-4" />Add account<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
          </Button>
        </Can>
      }
      tabs={tabs}
      columns={[
        { header: 'Name', className: 'font-medium', cell: (acc) => (<><Smartphone className="mr-2 inline h-4 w-4 text-gray-400" />{acc.name}</>) },
        { header: 'Branch', className: 'text-gray-600', cell: (acc) => acc.branch_name || '—' },
        {
          header: 'Status', wrap: true,
          cell: (acc) => <Badge variant={acc.is_active ? 'default' : 'secondary'}>{acc.is_active ? 'Active' : 'Inactive'}</Badge>,
        },
        ...(canManage || canDelete ? [{
          header: '', className: 'w-[90px]', actions: true, wrap: true,
          cell: (acc) => (
            <div className="flex gap-1">
              {canManage && <Button size="sm" variant="ghost" aria-label={`Edit ${acc.name}`} onClick={() => openEdit(acc)}><Pencil className="h-3.5 w-3.5" /></Button>}
              {canDelete && <Button size="sm" variant="ghost" className="text-red-600" aria-label={`Delete ${acc.name}`} onClick={() => handleDelete(acc)}><Trash2 className="h-3.5 w-3.5" /></Button>}
            </div>
          ),
        }] : []),
      ]}
      rows={accountsPaged.pageItems}
      rowKey={(acc) => acc.account_id}
      isLoading={accountsLoading}
      isFetching={accountsFetching}
      error={accountsError}
      errorText="Could not load UPI accounts. Try again."
      emptyTitle="No UPI accounts configured"
      emptyHint={canManage ? 'Press a to add the first account.' : undefined}
      paging={{ page: accountsPaged.page, totalPages: accountsPaged.totalPages, total: accountsPaged.total, setPage: accountsPaged.setPage }}
      onOpen={canManage ? openEdit : undefined}
      actions={{
        ...(canManage ? { e: { run: openEdit, label: 'edit' } } : {}),
        ...(canDelete ? { x: { run: handleDelete, label: 'delete' } } : {}),
      }}
      global={{ ...(canManage ? { a: { run: openAdd, label: 'add account' } } : {}), ...tabKey }}
      noun="accounts"
    >
      {modal}
    </DataList>
  )
}
