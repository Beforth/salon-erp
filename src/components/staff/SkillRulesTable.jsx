import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'

const DEFAULT_AMOUNT = '500'

/** One row per chosen skill: the owner ticks when this employee is given it. */
export default function SkillRulesTable({ skills, rules, onChange, onRemove }) {
  if (!rules.length) return null
  const nameOf = (id) => skills.find((s) => s.id === id)?.name || 'Skill'
  const set = (id, change) => onChange(rules.map((r) => (r.skill_id === id ? { ...r, ...change } : r)))

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">Skill</th>
              <th className="px-3 py-2 font-medium">Only bills of this amount and above</th>
              <th className="px-3 py-2 font-medium">Anytime</th>
              <th className="px-3 py-2 font-medium">Packages</th>
              <th className="px-3 py-2 font-medium">If no one else is there</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rules.map((rule) => {
              const name = nameOf(rule.skill_id)
              const hasAmount = rule.min_bill_amount !== null
              return (
                <tr key={rule.skill_id}>
                  <td className="px-3 py-2 font-medium">{name}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={`${name}: only from an amount`}
                        checked={hasAmount}
                        onChange={(e) => set(rule.skill_id, { min_bill_amount: e.target.checked ? DEFAULT_AMOUNT : null })}
                      />
                      {hasAmount && (
                        <>
                          <span className="text-gray-500">₹</span>
                          <Input
                            type="number"
                            min="0"
                            aria-label={`${name}: amount`}
                            className="h-8 w-28"
                            value={rule.min_bill_amount}
                            onChange={(e) => set(rule.skill_id, { min_bill_amount: e.target.value })}
                          />
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`${name}: anytime`} checked={rule.anytime} onChange={(e) => set(rule.skill_id, { anytime: e.target.checked })} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`${name}: packages`} checked={rule.packages} onChange={(e) => set(rule.skill_id, { packages: e.target.checked })} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`${name}: if no one else is there`} checked={rule.if_no_one} onChange={(e) => set(rule.skill_id, { if_no_one: e.target.checked })} />
                  </td>
                  <td className="px-2 py-2">
                    <button type="button" aria-label={`Remove ${name}`} className="text-gray-400 hover:text-red-600" onClick={() => onRemove(rule.skill_id)}>
                      <X className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">
        The amount is compared with the whole bill. Packages: also takes it when the bill has a package. A skill with nothing ticked works like Anytime.
      </p>
    </div>
  )
}
