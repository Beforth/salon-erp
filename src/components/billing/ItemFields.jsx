// The pieces both "add to bill" pop-ups are built from, so they look and line up the same.
import { Plus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'

export const addPopupCls = 'flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg sm:p-0'

export const linkCls = 'inline-flex items-center whitespace-nowrap gap-1 text-xs font-medium text-primary hover:underline'

export const fieldGridCls = 'grid grid-cols-4 gap-2'

export function NumberField({ label, labelCls = '', ...props }) {
  return (
    <label className="min-w-0 space-y-1">
      <span className={`block truncate text-xs text-muted-foreground ${labelCls}`}>{label}</span>
      <Input type="number" min="0" className="h-9" {...props} />
    </label>
  )
}

/**
 * One dropdown per employee on the line. `actions` sit beside "Add staff".
 * `inline` drops the heading and puts the buttons next to the dropdowns, for lists of services.
 */
export function StaffRows({ employees, ids, onPick, onAdd, onRemove, actions, inline = false }) {
  const rows = ids.length ? ids : ['']
  const pickers = rows.map((id, slot) => (
    <div key={slot} className="flex items-center gap-1">
      <SearchableSelect
        className="min-w-0 flex-1"
        options={employees
          .filter((e) => e.employee_id === id || !rows.includes(e.employee_id))
          .map((e) => ({ value: e.employee_id, label: e.full_name }))}
        value={id || ''}
        onChange={(value) => onPick(slot, value)}
        placeholder={inline ? 'Select staff (optional)' : '-- None --'}
      />
      {rows.length > 1 && ( // one row is cleared from inside the dropdown
        <button type="button" className="grid h-9 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600" aria-label="Remove employee" onClick={() => onRemove(slot)}>
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  ))

  if (inline) {
    return (
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">{pickers}</div>
        {actions}
        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-md border text-muted-foreground hover:bg-secondary hover:text-foreground" title="Add staff" aria-label="Add staff" onClick={onAdd}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">Staff</span>
        <div className="flex items-center gap-3">
          {actions}
          <button type="button" className={linkCls} onClick={onAdd}><Plus className="h-3 w-3" />Add staff</button>
        </div>
      </div>
      {pickers}
    </div>
  )
}
