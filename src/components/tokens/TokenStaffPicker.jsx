import { useState } from 'react'
import { X } from 'lucide-react'
import { SelectField } from '@/components/ui/select-field'
import QueueOverrideDialog from '@/components/modals/QueueOverrideDialog'
import { chosenFor, filledIn, needsFor } from '@/lib/tokenStaff'

const selectCls = 'h-8 rounded-md border bg-white px-2 text-xs'
const label = (o) => `${o.full_name}${o.busy ? ' (busy)' : ''}`

/**
 * Who takes each service on a token. The next person in the queue is filled in; more can be added, for one
 * service or a whole package, and anyone picked over someone ahead of them needs a reason.
 * Taking off someone who was filled in also needs a reason.
 * `picks` holds only the rows that were changed: { [slot]: { ids, reasons, removals } }.
 * `onChoose(row, serviceId)` changes the service of an either/or part of a package.
 */
export default function TokenStaffPicker({ rows, picks, onChange, onChoose, branchId }) {
  const [asking, setAsking] = useState(null) // { changes: [{ row, ids }], needs: [{ slot, chosen }], name, suggested }

  const nameOf = (row, id) => row.options.find((o) => o.id === id)?.full_name || 'Employee'
  const reasonOf = (slot, id) => picks[slot]?.reasons?.[id]

  const apply = (changes, reason, needs = [], removed = []) => {
    const next = { ...picks }
    for (const { row, ids } of changes) {
      const reasons = { ...next[row.slot]?.reasons }
      for (const n of needs) if (n.slot === row.slot) reasons[n.chosen] = reason
      const removals = { ...next[row.slot]?.removals }
      for (const r of removed) if (r.slot === row.slot) removals[r.id] = reason
      next[row.slot] = { ids, reasons, removals }
    }
    onChange(next)
  }

  /** Who of these changes still needs a reason for being added. */
  const additions = (changes, chosen, removed) => {
    const needs = []
    let suggested = null
    for (const { row, ids } of changes) {
      const removals = { ...picks[row.slot]?.removals }
      for (const r of removed) if (r.slot === row.slot) removals[r.id] = true
      const need = needsFor(row, ids, removals).find((n) => n.chosen === chosen)
      if (!need || reasonOf(row.slot, chosen)) continue
      needs.push({ slot: row.slot, chosen })
      suggested = suggested || (need.suggested && nameOf(row, need.suggested))
    }
    if (!needs.length) return null
    return { changes, needs, suggested, name: nameOf(changes.find((c) => c.row.slot === needs[0].slot).row, chosen) }
  }

  /** Set the people on some rows, asking first why anyone filled in is taken off or jumped over. */
  const change = (changes, chosen) => {
    const removed = changes.flatMap(({ row, ids }) => filledIn(row)
      .filter((id) => chosenFor(row, picks).includes(id) && !ids.includes(id))
      .map((id) => ({ slot: row.slot, id, name: nameOf(row, id) })))
    if (removed.length) {
      setAsking({ changes, removed, chosen, needs: [], name: [...new Set(removed.map((r) => r.name))].join(', ') })
      return
    }
    const ask = additions(changes, chosen, [])
    if (ask) setAsking(ask)
    else apply(changes)
  }

  const confirm = ({ reason_id, note }) => {
    const reason = { reason_id, note }
    if (asking.removed) {
      apply(asking.changes, reason, [], asking.removed)
      // Someone added on another row in the same step may still need their own reason.
      setAsking(additions(asking.changes, asking.chosen, asking.removed))
      return
    }
    // Keep the removals made just before this question.
    const next = { ...picks }
    for (const { row, ids } of asking.changes) {
      const reasons = { ...next[row.slot]?.reasons }
      for (const n of asking.needs) if (n.slot === row.slot) reasons[n.chosen] = reason
      next[row.slot] = { ...next[row.slot], ids, reasons }
    }
    onChange(next)
    setAsking(null)
  }

  const renderRow = (row) => {
    const ids = chosenFor(row, picks)
    const needs = needsFor(row, ids, picks[row.slot]?.removals)
    const free = row.options.filter((o) => !ids.includes(o.id))
    return (
      <div key={row.slot} className="rounded-md border bg-white p-2">
        {onChoose && row.alternatives?.length > 1 ? (
          <SelectField aria-label="Choose the service" className={`${selectCls} w-full`} value={row.service_id} onChange={(e) => onChoose(row, e.target.value)}>
            {row.alternatives.map((a) => <option key={a.service_id} value={a.service_id}>{a.service_name}</option>)}
          </SelectField>
        ) : (
          <p className="text-xs font-medium text-gray-600">{row.service_name}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {ids.map((id) => {
            const need = needs.find((n) => n.chosen === id)
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1 text-xs font-medium text-primary">
                {nameOf(row, id)}
                {need && !reasonOf(row.slot, id) && (
                  <button type="button" className="underline text-amber-700" onClick={() => change([{ row, ids }], id)}>
                    give reason
                  </button>
                )}
                <button type="button" aria-label={`Remove ${nameOf(row, id)}`} className="rounded-full p-0.5 hover:bg-black/10" onClick={() => change([{ row, ids: ids.filter((x) => x !== id) }])}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            )
          })}
          {free.length > 0 && (
            <SelectField aria-label={`Add employee for ${row.service_name}`} className={`${selectCls} w-44`} value="" onChange={(e) => e.target.value && change([{ row, ids: [...ids, e.target.value] }], e.target.value)}>
              <option value="">{ids.length ? 'Add another…' : 'Choose employee…'}</option>
              {free.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
            </SelectField>
          )}
          {!ids.length && <span className="text-xs text-amber-700">{row.options.length ? 'Waiting' : 'Nobody checked in has this skill: waiting'}</span>}
        </div>
      </div>
    )
  }

  /** One choice for every service of a package the person has the skill for. */
  const renderPackage = (packageRows) => {
    const people = new Map(packageRows.flatMap((r) => r.options).map((o) => [o.id, o]))
    const whole = (id, keepOthers) => change(
      packageRows
        .filter((row) => row.options.some((o) => o.id === id))
        .map((row) => {
          const ids = chosenFor(row, picks)
          return { row, ids: keepOthers ? [...new Set([...ids, id])] : [id] }
        }),
      id,
    )
    const counted = (o) => {
      const n = packageRows.filter((r) => r.options.some((x) => x.id === o.id)).length
      return `${label(o)} · ${n} of ${packageRows.length}`
    }
    return (
      <div key={packageRows[0].package_id} className="space-y-2 rounded-md border border-violet-200 bg-violet-50/50 p-2">
        <p className="text-xs font-semibold text-violet-800">{packageRows[0].package_name}</p>
        {people.size > 0 && (
          <div className="flex flex-wrap gap-2">
            {[[false, 'Replace all with…'], [true, 'Add a person to all…']].map(([keep, text]) => (
              <SelectField key={text} aria-label={text} className={`${selectCls} w-52`} value="" onChange={(e) => e.target.value && whole(e.target.value, keep)}>
                <option value="">{text}</option>
                {[...people.values()].map((o) => <option key={o.id} value={o.id}>{counted(o)}</option>)}
              </SelectField>
            ))}
          </div>
        )}
        {packageRows.map(renderRow)}
      </div>
    )
  }

  const packages = [...new Set(rows.filter((r) => r.package_name).map((r) => r.package_id))]

  return (
    <div className="space-y-2">
      {rows.filter((r) => !r.package_name).map(renderRow)}
      {packages.map((id) => renderPackage(rows.filter((r) => r.package_id === id)))}
      <QueueOverrideDialog branchId={branchId}
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        suggestedName={asking?.suggested || null}
        chosenName={asking?.name || ''}
        removing={!!asking?.removed}
        onConfirm={confirm}
      />
    </div>
  )
}
