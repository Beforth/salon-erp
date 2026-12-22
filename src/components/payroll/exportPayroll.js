import { formatCurrency } from '@/lib/utils'
import { clockHours } from '@/lib/attendanceGrid'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-')
const money = (v) => (v ? formatCurrency(v) : '-')
const hrs = (v) => (v == null ? '-' : clockHours(v))
const asDays = (h, perDay) => (h == null || !perDay ? '' : ` (≈ ${Math.round(Number(h) / Number(perDay))} days)`)

/** The calculation of one person, same figures and order as "Amount to give" on their page. */
function personPage(e) {
  const hourly = e.pay_basis === 'hours'
  const base = e.base_salary || 0
  const perDay = e.counted_days ? base / e.counted_days : null
  const otRate = hourly ? e.hourly_rate * (1 + e.overtime_extra_percent / 100) : null
  const steps = [
    ['Base salary', 'From the staff record', formatCurrency(base)],
    ['Per day charge', `Base salary ÷ ${e.counted_days} salary days`, perDay == null ? '-' : formatCurrency(perDay)],
    ['Per hour charge', `Per day ÷ ${e.default_working_hours ?? '-'} hours a day`, hourly ? formatCurrency(e.hourly_rate) : '-'],
    ['Worked hours', `${hrs(e.actual_hours)} actual − ${hrs(e.fine_hours)} late and short hours`, hourly ? hrs(e.worked_hours) + asDays(e.worked_hours, e.default_working_hours) : '-'],
    ['Normal hours', `${hrs(e.worked_hours)} worked − ${hrs(e.overtime_hours)} overtime paid`, hourly ? hrs(e.pay_hours) + asDays(e.pay_hours, e.default_working_hours) : '-'],
    ['Salary for hours', 'Per hour × normal hours', hourly ? formatCurrency(e.salary_payable - e.overtime_pay) : '-'],
    ['Overtime paid', hourly ? `${hrs(e.overtime_hours)} h × ${formatCurrency(otRate)} (per hour + ${e.overtime_extra_percent}%)` : '-', hourly ? formatCurrency(e.overtime_pay) : '-'],
    ['Required hours', `${e.default_working_hours ?? '-'} hours a day × ${e.counted_days} days`, hourly ? hrs(e.expected_hours) : '-'],
  ]
  const line = (label, value, sign) => `<tr class="${sign === '-' ? 'neg' : ''}"><td>${esc(label)}</td><td class="r">${sign ? `${sign} ` : ''}${formatCurrency(value || 0)}</td></tr>`
  const lines = [
    line('Salary for hours', e.salary_payable - e.overtime_pay),
    e.overtime_pay > 0 ? line('Overtime pay', e.overtime_pay, '+') : '',
    line('Incentive', e.incentive_amount, '+'),
    line('Punctuality reward', e.punctuality_amount, '+'),
    ...(e.bonuses || []).map((b) => [
      line(`Bonus: ${b.name} · incentive`, b.incentive_bonus, '+'),
      b.attendance_bonus > 0 ? line(`Bonus: ${b.name} · full attendance`, b.attendance_bonus, '+') : '',
      ...(b.hours_bonus > 0 ? [line(`Bonus: ${b.name} · hours (${hrs(b.hours_used)} h × ${formatCurrency(b.hours_rate)})`, b.hours_bonus, '+')] : []),
      ...(b.extra_items || []).filter((i) => i.amount > 0).map((i) => line(`Bonus: ${b.name} · ${i.label}`, i.amount, '+')),
      b.cut_amount > 0 ? line(`Bonus cut: ${b.name} · ${b.cut_percent}%`, b.cut_amount, '-') : '',
    ].join('')),
    line('Unpaid expenses owed', e.expenses_due, '+'),
    line('Late fine', e.late_amount, '-'),
    e.short_amount > 0 ? line('Shift completion fine', e.short_amount, '-') : '',
    ...(e.fines || []).map((f) => line(`Fine: ${f.type} (${f.date})`, f.amount, '-')),
    line('Advances deducted', e.advance_deduction, '-'),
  ].join('')
  return `<section class="page person">
    <h2>${esc(e.name)} <small>${esc([e.employee_code, e.role].filter(Boolean).join(' · '))}</small></h2>
    <p class="meta">Present ${e.present} · Half day ${e.half_day} · Leave ${e.leave} · Absent ${e.absent} · Late ${e.late}</p>
    <table class="calc"><thead><tr><th>Step</th><th>How it is worked out</th><th class="r">Figure</th></tr></thead><tbody>
      ${steps.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td class="r">${esc(c)}</td></tr>`).join('')}
    </tbody></table>
    <table class="calc total"><tbody>${lines}<tr class="net"><td>Net to give</td><td class="r">${formatCurrency(e.net_pay || 0)}</td></tr></tbody></table>
  </section>`
}

function html({ cycle: c, totals: t }, employees, showMoney) {
  const cols = [
    ['Employee', (e) => `<b>${esc(e.name)}</b><small>${esc(e.employee_code || '')}</small>`, null, false],
    ['Base', (e) => money(e.base_salary), null, true],
    ['P', (e) => e.present, null, false], ['Half', (e) => e.half_day, null, false], ['Leave', (e) => e.leave, null, false],
    ['Abs', (e) => e.absent, null, false], ['Late', (e) => e.late, null, false],
    ['Hours', (e) => hrs(e.total_hours), null, false],
    ['Pay hrs', (e) => (e.pay_hours != null ? `${hrs(e.pay_hours)} / ${hrs(e.expected_hours)}` : '-'), null, false],
    ['OT', (e) => (e.overtime_hours > 0 ? hrs(e.overtime_hours) : '-'), null, false],
    ['Incentive', (e) => money(e.incentive_amount), 'incentive_amount', true],
    ['Punctuality', (e) => money(e.punctuality_amount), 'punctuality_amount', true],
    ['Bonus', (e) => money(e.bonus_amount), 'bonus_amount', true],
    ['Expenses', (e) => money(e.expenses_due), 'expenses_due', true],
    ['Late fine', (e) => money(e.late_amount), 'late_amount', true],
    ['Fines', (e) => money(e.fine_amount), 'fine_amount', true],
    ['Advance', (e) => money(e.advance_deduction), 'advance_deduction', true],
    ['Net to give', (e) => `<b>${money(e.net_pay)}</b>`, 'net_pay', true],
  ].filter((col) => showMoney || !col[3])
  const sum = (key) => employees.reduce((n, e) => n + (Number(e[key]) || 0), 0)
  const head = cols.map(([h], i) => `<th class="${i ? 'r' : ''}">${h}</th>`).join('')
  const rows = employees.map((e) => `<tr>${cols.map(([, f], i) => `<td class="${i ? 'r' : ''}">${f(e)}</td>`).join('')}</tr>`).join('')
  const foot = `<tr class="sum">${cols.map(([h, , key], i) => `<td class="${i ? 'r' : ''}">${i === 0 ? `Total (${employees.length})` : key ? money(sum(key)) : ''}</td>`).join('')}</tr>`
  const people = showMoney ? employees.map(personPage).join('') : ''
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${esc(c.name)} payroll</title><style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 9pt; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  h1 { font-size: 14pt; margin: 0 0 2mm; } h2 { font-size: 13pt; margin: 0 0 2mm; border-bottom: 1.5px solid #111; padding-bottom: 2mm; }
  h1 small, h2 small { font-weight: normal; font-size: 9pt; color: #444; margin-left: 8px; }
  .meta { color: #333; margin: 0 0 4mm; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 0.5px solid #999; padding: 1.6mm 1.5mm; text-align: left; vertical-align: top; }
  thead th { border-bottom: 1.5px solid #111; border-top: 1.5px solid #111; font-size: 8pt; }
  td small { display: block; color: #666; font-size: 7pt; }
  .r { text-align: right; white-space: nowrap; }
  .sum td { border-top: 1.5px solid #111; font-weight: bold; }
  .calc { margin-bottom: 5mm; } .calc td:nth-child(2) { color: #444; }
  .total { width: 60%; margin-left: auto; } .neg td.r { color: #b00; }
  .net td { border-top: 1.5px solid #111; font-weight: bold; font-size: 11pt; }
  tr { break-inside: avoid; }
  </style></head><body>
  <section class="page"><h1>${esc(c.name)} <small>${esc(c.status)}</small></h1>
  <p class="meta">${fmt(c.period_start)} to ${fmt(c.period_end)} · ${c.days} days · ${c.counted_days} counted for required hours · ${esc(c.branch || 'All branches')}${c.pay_date ? ` · Pay date ${fmt(c.pay_date)}` : ''}${t && showMoney ? ` · Net to give ${formatCurrency(t.net_pay ?? sum('net_pay'))}` : ''}</p>
  <table><thead><tr>${head}</tr></thead><tbody>${rows}${foot}</tbody></table></section>
  ${people}
  <script>window.onload=function(){window.print()}</script></body></html>`
}

function bonusHtml({ cycle: c }, employees, showMoney) {
  const sum = (key) => employees.reduce((n, e) => n + (Number(e[key]) || 0), 0)
  const cut = !!c.must_from
  const cols = [
    ['Employee', (e) => `<b>${esc(e.name)}</b><small>${esc(e.employee_code || '')}</small>`],
    ['Days worked', (e) => e.days_worked],
    ['Best days', (e) => `${e.top_days} of ${e.days_in_cycle}`],
    ...(showMoney ? [
      ['Incentive (best days)', (e) => money(e.incentive_bonus), 'incentive_bonus'],
      ['Full months', (e) => e.attendance_months || '-'],
      ['Attendance bonus', (e) => money(e.attendance_bonus), 'attendance_bonus'],
      ...(cut ? [['Hours bonus', (e) => (e.hours_bonus ? `${money(e.hours_bonus)}<small>${hrs(e.hours_used)} h × ${formatCurrency(e.hours_rate)}</small>` : '-'), 'hours_bonus']] : []),
      ['Extra', (e) => money(e.extra_bonus), 'extra_bonus'],
      ...(cut ? [['Cut', (e) => (e.cut_percent > 0 ? `${e.cut_percent}% · -${formatCurrency(e.cut_amount)}` : '-'), 'cut_amount']] : []),
      ['Total bonus', (e) => `<b>${money(e.bonus_amount)}</b>`, 'bonus_amount'],
    ] : []),
  ]
  const head = cols.map(([h], i) => `<th class="${i ? 'r' : ''}">${h}</th>`).join('')
  const rows = employees.map((e) => `<tr>${cols.map(([, f], i) => `<td class="${i ? 'r' : ''}">${f(e)}</td>`).join('')}</tr>`).join('')
  const foot = `<tr class="sum">${cols.map(([, , key], i) => `<td class="${i ? 'r' : ''}">${i === 0 ? `Total (${employees.length})` : key ? money(sum(key)) : ''}</td>`).join('')}</tr>`
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${esc(c.name)} bonus</title><style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 9pt; }
  h1 { font-size: 14pt; margin: 0 0 2mm; } h1 small { font-weight: normal; font-size: 9pt; color: #444; margin-left: 8px; }
  .meta { color: #333; margin: 0 0 4mm; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 0.5px solid #999; padding: 1.6mm 1.5mm; text-align: left; vertical-align: top; }
  thead th { border-bottom: 1.5px solid #111; border-top: 1.5px solid #111; font-size: 8pt; }
  td small { display: block; color: #666; font-size: 7pt; }
  .r { text-align: right; white-space: nowrap; } tr { break-inside: avoid; }
  .sum td { border-top: 1.5px solid #111; font-weight: bold; }
  </style></head><body><h1>${esc(c.name)} <small>Bonus · ${esc(c.status)}</small></h1>
  <p class="meta">${fmt(c.period_start)} to ${fmt(c.period_end)} · ${c.days} days · ${esc(c.branch || 'All branches')}${c.parent_name ? ` · Added to ${esc(c.parent_name)}` : ''}${cut ? ` · Compulsory days ${fmt(c.must_from)} to ${fmt(c.must_to)}` : ''}</p>
  <table><thead><tr>${head}</tr></thead><tbody>${rows}${foot}</tbody></table>
  <script>window.onload=function(){window.print()}</script></body></html>`
}

/** Opens the print dialog with the whole cycle laid out; choose "Save as PDF" as the printer. */
export function printCycle(data, employees, showMoney) {
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write((data.cycle.kind === 'bonus' ? bonusHtml : html)(data, employees, showMoney))
  w.document.close()
  return true
}
