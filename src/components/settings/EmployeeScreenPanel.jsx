import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2, Save } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { settingsService } from '@/services/settings.service'
import { useEmployeeScreen } from '@/hooks/useEmployeeScreen'

const ROWS = [
  { key: 'show_today_times', label: "Today's check-in and check-out", help: 'Check in, check out, worked time and break for today. The punch button always stays.' },
  { key: 'show_shift_time', label: 'Shift start time', help: 'When the shift starts. The end time is never shown to employees.' },
  { key: 'show_attendance_history', label: 'Earlier attendance', help: 'Check-in and check-out of previous days.', days: 'attendance_days', daysLabel: 'days before today' },
  { key: 'show_work_history', label: 'Completed work', help: 'Services the employee has done.', days: 'work_days', daysLabel: 'days, including today' },
  { key: 'show_customer_name', label: 'Customer names in completed work', help: 'Turn off to list the services only.' },
  { key: 'show_hours_week', label: 'Hours this week', help: 'Chart of hours worked, Monday to Sunday.' },
  { key: 'show_month_summary', label: 'This month summary', help: 'Days present, hours, leave and absences for the month.' },
  { key: 'show_notices', label: 'Notices', help: 'Messages you post below.' },
  { key: 'show_leave', label: 'Leave', help: 'Apply for leave and follow its status.' },
  { key: 'show_upcoming_shifts', label: 'Upcoming shifts', help: 'Start times and days off for the next 7 days.' },
  { key: 'show_queue', label: 'My work and my place', help: 'Their own place in line and the token given to them. Other staff are never shown.' },
  { key: 'show_fines', label: 'Fines and late deductions', help: 'Amount, date and reason, for this month and last.' },
  { key: 'show_target', label: 'Monthly target', help: 'Star points against the goal.' },
  { key: 'count_paid_leave_in_payroll', label: 'Pay approved leave in payroll', help: 'Adds the hours of paid leave days to salary. This changes the amounts in pay cycles that are not paid yet.' },
]
const LEAVE_DAYS = [['paid_leave_30', '30-day month'], ['paid_leave_31', '31-day month'], ['paid_leave_feb', 'February']]

export default function EmployeeScreenPanel() {
  const queryClient = useQueryClient()
  const saved = useEmployeeScreen()
  const [changes, setChanges] = useState({})

  const save = useMutation({
    mutationFn: (data) => settingsService.updateEmployeeScreen(data),
    onSuccess: (res) => {
      queryClient.setQueryData(['employee-screen'], res)
      setChanges({})
      toast.success('Employee screen saved')
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed to save'),
  })

  if (!saved) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>

  const values = { ...saved, ...changes }
  const set = (key, value) => setChanges((c) => ({ ...c, [key]: value }))
  const badDays = ['attendance_days', 'work_days'].some((k) => !(Number.isInteger(Number(values[k])) && values[k] >= 1 && values[k] <= 31))
    || LEAVE_DAYS.some(([k]) => !(values[k] !== '' && Number.isInteger(Number(values[k])) && values[k] >= 0 && values[k] <= 31))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Employee screen</CardTitle>
        <CardDescription>Choose what employees see after they log in, and how far back they can look. Applies to all branches.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="divide-y">
          {ROWS.map(({ key, label, help, days, daysLabel }) => (
            <li key={key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" checked={values[key]} onChange={(e) => set(key, e.target.checked)} />
                <span>
                  <span className="block text-sm font-semibold text-foreground">{label}</span>
                  <span className="block text-xs text-muted-foreground">{help}</span>
                </span>
              </label>
              {days && (
                <div className="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
                  <Input type="number" min="1" max="31" aria-label={`${label}: number of days`} className="w-20" disabled={!values[key]} value={values[days]} onChange={(e) => set(days, e.target.value === '' ? '' : Number(e.target.value))} />
                  <span className="w-36 text-xs text-muted-foreground">{daysLabel}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
        <fieldset className="rounded-xl border p-3">
          <legend className="px-1 text-sm font-semibold text-foreground">Paid leave days per month</legend>
          <div className="flex flex-wrap gap-4">
            {LEAVE_DAYS.map(([key, label]) => (
              <label key={key} className="text-xs font-semibold text-muted-foreground">{label}
                <Input type="number" min="0" max="31" className="mt-1 w-24" value={values[key]} onChange={(e) => set(key, e.target.value === '' ? '' : Number(e.target.value))} />
              </label>
            ))}
          </div>
        </fieldset>
        {badDays && <p className="text-xs text-destructive">Days must be whole numbers: 1 to 31 for history, 0 to 31 for paid leave.</p>}
        <Button onClick={() => save.mutate(values)} disabled={!Object.keys(changes).length || badDays || save.isPending}>
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save
        </Button>
      </CardContent>
    </Card>
  )
}
