import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { branchService } from '@/services/branch.service'

export const DEFAULT_BILL_FORMAT = '{BRANCH}-{YYYY}-{SEQ:6}'

const PRESETS = [
  ['Yearly (current)', DEFAULT_BILL_FORMAT],
  ['Financial year', '{BRANCH}/{FY}/{SEQ:5}'],
  ['Monthly', '{BRANCH}-{YY}{MM}-{SEQ:4}'],
  ['Running number', '{BRANCH}-{SEQ:6}'],
]
const CODES = ['{BRANCH}', '{YYYY}', '{YY}', '{MM}', '{DD}', '{FY}']
const SEQ_AT_END = /\{SEQ(?::([1-9]|10))?\}$/
const TOKEN = /\{(BRANCH|YYYY|YY|MM|DD|FY)\}/g

// Mirrors salon-erp-be/src/utils/billNumber.js; the server validates on save.
function example(template, branchCode) {
  const seq = template.match(SEQ_AT_END)
  if (!seq || /[{}]/.test(template.replace(SEQ_AT_END, '').replace(TOKEN, ''))) return null
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-')
  const fy = Number(m) >= 4 ? Number(y) : Number(y) - 1
  const values = { BRANCH: branchCode, YYYY: y, YY: y.slice(2), MM: m, DD: d, FY: `${String(fy).slice(2)}-${String(fy + 1).slice(2)}` }
  return template.replace(SEQ_AT_END, '').replace(TOKEN, (_, k) => values[k]) + '1'.padStart(Number(seq[1] || 1), '0')
}

export default function BillNumberFormat({ value, onChange }) {
  const { data } = useQuery({ queryKey: ['branches', 'bill-format'], queryFn: () => branchService.getBranches() })
  const branches = data?.data || []
  const samples = (branches.length ? branches : [{ id: 'sample', name: 'Sample', code: 'SB001' }])
    .map((b) => ({ ...b, number: example(value, b.code) }))
  const valid = samples[0].number !== null
  const gstUnfriendly = valid && samples.some((s) => s.number.length > 16 || /[^A-Za-z0-9/-]/.test(s.number))

  // New codes go in front of {SEQ}, which has to stay last
  const insert = (code) => {
    const seq = value.match(SEQ_AT_END)?.[0] || ''
    onChange(value.slice(0, value.length - seq.length) + code + (seq || '{SEQ:6}'))
  }

  return (
    <div className="space-y-3">
      <Label htmlFor="bill_number_format">Bill Numbering</Label>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([label, format]) => (
          <Button key={format} type="button" size="sm" variant={value === format ? 'default' : 'outline'} onClick={() => onChange(format)}>
            {label}
          </Button>
        ))}
      </div>
      <Input id="bill_number_format" className="font-mono" value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        Add:
        {CODES.map((code) => (
          <button key={code} type="button" className="rounded border px-2 py-0.5 font-mono hover:bg-gray-100" onClick={() => insert(code)}>
            {code}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        Type your own text around the codes. {'{SEQ:6}'} is the 6-digit running number and must be last; put a “-” or “/” before it. The count restarts
        when the text before it changes (new year, month or financial year). Old bills keep their numbers.
      </p>
      {valid ? (
        <div className="rounded-md border bg-gray-50 p-3 text-sm">
          <p className="mb-1 text-gray-500">Sample (running number shown as 1; an ongoing series continues from its last bill):</p>
          {samples.map((s) => (
            <div key={s.id} className="flex justify-between gap-3">
              <span className="truncate text-gray-600">{s.name}</span>
              <span className="whitespace-pre font-mono">{s.number}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-red-600">Invalid format: end with {'{SEQ}'} or {'{SEQ:1}–{SEQ:10}'} and use only the codes above.</p>
      )}
      {gstUnfriendly && (
        <p className="text-xs text-amber-700">
          Note: GST invoices normally allow at most 16 characters, using only letters, digits, “-” and “/”. Check with your accountant.
        </p>
      )}
    </div>
  )
}
