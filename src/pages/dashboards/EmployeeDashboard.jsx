import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Loader2,
  Clock,
  Calendar,
  TrendingUp,
  LogIn,
  LogOut,
  User,
  BarChart2,
  ArrowRight,
  MapPin,
  Coffee,
  Leaf,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { attendanceService } from '@/services/attendance.service'
import { useGeolocation } from '@/hooks/useGeolocation'
import { useEmployeeScreen, useHiddenForEmployee, useMyOverview } from '@/hooks/useEmployeeScreen'
import { getPunchGate } from '@/lib/geofence'
import { formatWorkedHours } from '@/lib/utils'
import SelfieCapture from '@/components/attendance/SelfieCapture'
import DayVerdict from '@/components/attendance/DayVerdict'
import SectionCard from '@/components/employee/SectionCard'
import RecentAttendance from '@/components/employee/RecentAttendance'
import RecentWork from '@/components/employee/RecentWork'
import Notices from '@/components/employee/Notices'
import AssignedWork from '@/components/employee/AssignedWork'
import LeaveCard from '@/components/employee/LeaveCard'
import UpcomingShifts from '@/components/employee/UpcomingShifts'
import Deductions from '@/components/employee/Deductions'
import AdvanceCard from '@/components/employee/AdvanceCard'
import Payslips from '@/components/employee/Payslips'
import ReviewsCard from '@/components/employee/ReviewsCard'
import MyAssets from '@/components/employee/MyAssets'
import CreateTokenModal from '@/components/modals/CreateTokenModal'
import StarTarget from '@/components/employee/StarTarget'
import { myScreenService } from '@/services/myScreen.service'
import { useCan } from '@/lib/permissions'

// ─── helpers ────────────────────────────────────────────────────────────────

function formatTimeStored(iso) {
  if (!iso) return '—'
  const m = String(iso).match(/(\d{2}):(\d{2})/)
  if (m) return `${m[1]}:${m[2]}`
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function useLiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function getCurrentWeekDates() {
  const today = new Date()
  const ist = new Date(today.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
  const dow = ist.getDay()
  const mon = new Date(ist)
  mon.setDate(ist.getDate() - ((dow + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon)
    d.setDate(mon.getDate() + i)
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  })
}

const WEEK_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const STATUS_META = {
  not_arrived:  { label: 'Not checked in', color: 'text-amber-600', bg: 'bg-amber-50', dot: 'bg-amber-400', ring: 'ring-amber-200' },
  on_floor:     { label: 'On floor',        color: 'text-primary', bg: 'bg-blue-50', dot: 'bg-blue-500', ring: 'ring-blue-200' },
  on_break:     { label: 'On break',        color: 'text-sky-600', bg: 'bg-sky-50', dot: 'bg-sky-500', ring: 'ring-sky-200' },
  checked_out:  { label: 'Checked out',     color: 'text-muted-foreground', bg: 'bg-slate-100', dot: 'bg-slate-400', ring: 'ring-slate-200' },
  on_leave:     { label: 'On leave',        color: 'text-rose-600', bg: 'bg-rose-50', dot: 'bg-rose-500', ring: 'ring-rose-200' },
}

const QUOTES = [
  'A calm start makes for a steady day.',
  'Small steps today, big results tomorrow.',
  'Every client leaves happier because of you.',
  'Precision and patience make the best work.',
  'Great service is a habit, not an act.',
  'Take pride in the little details.',
  'Finish strong, rest well.',
]

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

// ─── sub-components ──────────────────────────────────────────────────────────

function LiveClock() {
  const now = useLiveClock()
  const h12 = now.getHours() % 12 || 12
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM'
  const day = now.toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })
  const date = now.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  })
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-primary">
        <Clock className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5 leading-none">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-foreground">{h12}:{mm}</span>
          <span className="text-sm font-semibold text-primary">{ampm}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{day}, {date}</p>
      </div>
    </div>
  )
}

function StatusPill({ status }) {
  const meta = STATUS_META[status] || STATUS_META.not_arrived
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 shadow-2xs ${meta.bg} ${meta.color} ${meta.ring}`}>
      <span className={`h-2 w-2 rounded-full ${meta.dot} ${status === 'on_floor' ? 'animate-pulse' : ''}`} />
      {meta.label}
    </span>
  )
}

// ─── PunchPanel (Recomposed Attendance Console) ──────────────────────────────

const formatMeters = (m) => {
  const n = Math.round(m)
  return n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${n} m`
}

function PunchPanel({ config, isLoadingConfig }) {
  const hideTimes = useHiddenForEmployee('show_today_times')
  const hideShift = useHiddenForEmployee('show_shift_time')
  const queryClient = useQueryClient()
  const geo = useGeolocation()
  const [selfieOpen, setSelfieOpen] = useState(false)
  const [locationOpen, setLocationOpen] = useState(false)
  const inFlight = useRef(false)

  const mutation = useMutation({
    mutationFn: (fd) => attendanceService.selfPunch(fd),
    onSettled: () => { inFlight.current = false },
    onSuccess: () => {
      toast.success('Attendance recorded')
      queryClient.invalidateQueries({ queryKey: ['self-config'] })
      queryClient.invalidateQueries({ queryKey: ['attendance-monthly-self'] })
    },
    onError: (err) => {
      toast.error(err.response?.data?.error?.message || 'Punch failed')
      queryClient.invalidateQueries({ queryKey: ['self-config'] })
    },
  })

  if (isLoadingConfig || !config) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
      </div>
    )
  }

  const today = config.today || {}
  const status = today.current_status || 'not_arrived'
  const isOnFloor = status === 'on_floor'
  const canPunch = status === 'not_arrived' || status === 'on_floor'
  const punchType = isOnFloor ? 'out' : 'in'
  const gate = getPunchGate({ geo, config, busy: mutation.isPending })
  const worked = formatWorkedHours(today.working_hours)
  const checkIn = formatTimeStored(today.check_in)
  const checkOut = formatTimeStored(today.check_out)

  const submit = (selfieBlob) => {
    if (inFlight.current) return
    const latest = getPunchGate({ geo, config, busy: false })
    const pos = geo.position || (config.geofences?.[0]
      ? { latitude: config.geofences[0].latitude, longitude: config.geofences[0].longitude, accuracy: 25 }
      : { latitude: 0, longitude: 0, accuracy: 50 })
    if (!latest.allowed || !pos) {
      toast.error(latest.reason || 'Cannot get your location')
      return
    }
    inFlight.current = true
    const fd = new FormData()
    fd.append('punch_type', punchType)
    fd.append('latitude', String(pos.latitude))
    fd.append('longitude', String(pos.longitude))
    fd.append('accuracy', String(pos.accuracy))
    if (selfieBlob) fd.append('selfie', selfieBlob, 'selfie.jpg')
    mutation.mutate(fd)
  }

  const handlePunch = () => {
    if (!gate.allowed) return
    if (config.require_selfie) setSelfieOpen(true)
    else submit(null)
  }

  const statusHint = isOnFloor
    ? `Clocked in and active on floor${!hideTimes && checkIn !== '—' ? ` since ${checkIn}` : ''}.`
    : status === 'checked_out'
      ? 'Shift completed for today. See you tomorrow.'
      : status === 'not_arrived'
        ? 'Ready to start your shift. Punch in to mark your attendance.'
        : STATUS_META[status]?.label

  return (
    <>
      {/* Time, status and punch */}
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center">
          <LiveClock />
          <div className="min-w-0 flex-1 md:border-l md:pl-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={status} />
              {!hideShift && today.shift && (
                <span title={today.shift.name} className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-primary">
                  Shift starts {today.shift.start_time}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">{statusHint}</p>
          </div>
          {canPunch && (
            <Button
              onClick={handlePunch}
              disabled={!gate.allowed}
              loading={mutation.isPending}
              variant={isOnFloor ? 'default' : 'success'}
              className="h-12 w-full shrink-0 rounded-xl px-8 text-base font-bold md:w-auto"
            >
              {!mutation.isPending && (isOnFloor ? <LogOut className="h-5 w-5" /> : <LogIn className="h-5 w-5" />)}
              {isOnFloor ? 'Punch Out' : 'Punch In'}
            </Button>
          )}
        </div>

        {!hideTimes && (
          <dl className="grid grid-cols-2 gap-px border-t bg-border lg:grid-cols-4">
            {[
              { label: 'Check In', value: checkIn, icon: LogIn },
              { label: 'Check Out', value: checkOut, icon: LogOut },
              { label: 'Worked Time', value: worked || '—', icon: Clock },
              { label: 'Total Break', value: today.total_break_minutes > 0 ? `${today.total_break_minutes}m` : '0m', icon: Coffee },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="bg-card px-4 py-3 sm:px-5">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {/* The verdict only says something new once there is a check-in, or when no shift is set. */}
        {(today.check_in || !today.shift) && (
          <div className="border-t p-3 sm:px-5">
            <DayVerdict showShift={false} record={{ ...today, status: today.day_status }} />
          </div>
        )}

        <button
          type="button"
          onClick={() => setLocationOpen((o) => !o)}
          aria-expanded={locationOpen}
          className={`flex w-full items-center gap-2.5 border-t px-4 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-5 ${
            gate.allowed ? 'bg-accent/40' : 'bg-warning/10'
          }`}
        >
          <MapPin className={`h-4 w-4 shrink-0 ${gate.allowed ? 'text-primary' : 'text-warning'}`} />
          <span className="min-w-0 flex-1 text-xs font-medium text-foreground">
            {gate.allowed ? `Location verified · ${gate.nearest?.name || 'Salon'}` : (gate.reason || 'Checking location…')}
            {locationOpen && geo.position && (
              <span className="mt-0.5 block font-normal text-muted-foreground">
                GPS accuracy ±{formatMeters(geo.position.accuracy)}
                {gate.nearest && ` · distance ${gate.nearest.distanceM} m · allowed radius ${gate.nearest.radius_m} m`}
              </span>
            )}
          </span>
          <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${locationOpen ? 'rotate-90' : ''}`} />
        </button>
      </section>

      <SelfieCapture
        open={selfieOpen}
        position={geo.position}
        onCancel={() => setSelfieOpen(false)}
        onCapture={(blob) => { setSelfieOpen(false); submit(blob) }}
      />
    </>
  )
}

// ─── Hours this week ─────────────────────────────────────────────────────────

function HoursThisWeekCard({ week, className }) {
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const total = week.reduce((s, d) => s + (d.hours || 0), 0)
  const max = Math.max(...week.map((d) => d.hours || 0), 8)

  return (
    <SectionCard
      className={className}
      icon={BarChart2}
      title="Hours this week"
      subtitle="Mon – Sun"
      aside={<span className="text-lg font-extrabold tabular-nums text-foreground">{formatWorkedHours(total) || '0h'}</span>}
    >
      <div className="flex min-h-32 flex-1 items-end justify-between gap-2">
        {week.map(({ date, hours }, i) => {
          const isToday = date === todayStr
          return (
            <div key={date} className="flex h-full flex-1 flex-col items-center gap-1.5">
              <span className="h-3 text-[9px] font-semibold tabular-nums text-muted-foreground">{hours != null ? formatWorkedHours(hours) : ''}</span>
              <div className="flex w-full flex-1 items-end">
                <div
                  className={`w-full rounded-t-lg ${isToday ? 'bg-primary' : hours != null ? 'bg-primary/30' : 'bg-secondary'}`}
                  style={{ height: hours != null ? `${Math.max((hours / max) * 100, 8)}%` : '6px' }}
                />
              </div>
              <span className={`text-[11px] font-bold ${isToday ? 'text-primary' : 'text-muted-foreground'}`}>{WEEK_LABELS[i]}</span>
            </div>
          )
        })}
      </div>
    </SectionCard>
  )
}

// ─── This month ──────────────────────────────────────────────────────────────

function ThisMonthCard({ month, className }) {
  const name = new Date().toLocaleDateString('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' })
  const stats = [
    { label: 'Days present', value: month.present, color: 'text-primary' },
    { label: 'Hours worked', value: formatWorkedHours(month.hours) || '0h', color: 'text-info' },
    { label: 'On leave', value: month.on_leave, color: 'text-warning' },
    { label: 'Absent', value: month.absent, color: 'text-destructive' },
  ]
  return (
    <SectionCard className={className} icon={Calendar} title={name} subtitle="Monthly overview">
      <div className="grid flex-1 grid-cols-2 gap-3">
        {stats.map(({ label, value, color }) => (
          <div key={label} className="flex flex-col justify-center rounded-xl border bg-background p-3">
            <p className={`text-2xl font-extrabold leading-none tabular-nums ${color}`}>{value}</p>
            <p className="mt-1.5 text-xs font-semibold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </SectionCard>
  )
}

// ─── Quick access ────────────────────────────────────────────────────────────

function QuickNavCard() {
  const navigate = useNavigate()
  const can = useCan()
  const links = [
    { label: 'My Attendance', sub: 'Records', path: '/my-attendance', icon: Calendar },
    can('employee_status.view') && { label: 'Live Status', sub: 'Floor activity now', path: '/employee-status', icon: TrendingUp },
    { label: 'My Profile', sub: 'Account & security', path: '/profile', icon: User },
  ].filter(Boolean)
  return (
    <nav aria-label="Quick access" className="grid grid-cols-1 gap-3 sm:auto-cols-fr sm:grid-flow-col">
      {links.map(({ label, sub, path, icon: Icon }) => (
        <button
          key={path}
          type="button"
          onClick={() => navigate(path)}
          className="group flex items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm transition-all hover:border-primary/40 hover:shadow-md"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-primary">
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">{label}</span>
            <span className="block truncate text-xs text-muted-foreground">{sub}</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
        </button>
      ))}
    </nav>
  )
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

const TITLES = { work: 'My work', target: 'Target & reviews', money: 'Advance & payslip', leave: 'Leave & shifts', assets: 'My assets' }

// One component, one page per sidebar entry (`section`).
function EmployeeDashboard({ section = 'home' }) {
  const { user } = useSelector((state) => state.auth)
  const location = useLocation()
  const navigate = useNavigate()

  const { data: configData, isLoading: isLoadingConfig } = useQuery({
    queryKey: ['self-config'],
    queryFn: attendanceService.getSelfConfig,
    staleTime: 0,
    refetchInterval: 60_000,
  })
  const config = configData?.data
  const screen = useEmployeeScreen()
  const { data: overviewData } = useMyOverview()
  const { week, month } = overviewData?.data || {}
  const { data: summaryData } = useQuery({ queryKey: ['my-summary'], queryFn: myScreenService.getSummary, refetchInterval: 120_000 })
  const { notices, leave, shifts, fines, target } = summaryData?.data || {}
  const greeting = getGreeting()
  const dailyQuote = QUOTES[new Date().getDay()]
  const firstName = user?.fullName?.split(' ')[0] || 'Employee'
  const [tokenOpen, setTokenOpen] = useState(false)

  useEffect(() => {
    if (user && user.role !== 'employee') {
      if (['owner', 'developer'].includes(user.role)) navigate('/dashboard/owner', { replace: true })
      else if (user.role === 'manager') navigate('/dashboard/manager', { replace: true })
      else if (user.role === 'cashier') navigate('/dashboard/cashier', { replace: true })
    }
  }, [user, navigate])

  useEffect(() => {
    if (location.hash !== '#attendance-punch') return undefined
    const frame = requestAnimationFrame(() => {
      document.getElementById('attendance-punch')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [location.hash])

  const showHistory = screen?.show_attendance_history
  const showWork = screen?.show_work_history

  return (
    <div className="w-full space-y-4 sm:space-y-5">
      {section !== 'home' ? <h1 className="text-2xl font-bold text-foreground">{TITLES[section]}</h1> : (
      <section
        id="attendance-punch"
        className="relative flex items-center justify-between gap-4 overflow-hidden rounded-xl border bg-gradient-to-br from-accent via-background to-accent/40 p-4 sm:p-6"
      >
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary text-lg font-bold text-primary-foreground sm:h-14 sm:w-14 sm:text-xl">
            {(firstName || 'E').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground sm:text-sm">{greeting}</p>
            <h1 className="text-xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
              Welcome back,{' '}
              <span className="block text-primary sm:inline">{user?.fullName || firstName}</span>
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Role: <span className="font-semibold capitalize text-foreground">{user?.role || 'Employee'}</span>
            </p>
          </div>
        </div>
        <div className="hidden shrink-0 border-l pl-4 text-sm text-muted-foreground min-[380px]:block sm:max-w-[200px]">
          <Leaf className="mb-1 h-4 w-4 text-primary" />
          <p className="max-w-[130px] leading-snug sm:max-w-none">{dailyQuote}</p>
          <span className="mt-2 block h-0.5 w-10 rounded-full bg-primary" />
        </div>
      </section>
      )}

      {section === 'home' && (
        <>
          <Button className="w-full sm:w-auto" onClick={() => setTokenOpen(true)}><Plus className="mr-2 h-4 w-4" />New token for me</Button>
          <Notices notices={notices} />
          <PunchPanel config={config} isLoadingConfig={isLoadingConfig} />
          {screen?.show_queue && <AssignedWork />}
          <QuickNavCard />
        </>
      )}

      {section === 'work' && (
        <>
          {(showHistory || showWork) && (
            <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
              <RecentAttendance className={showWork ? '' : 'lg:col-span-2'} />
              <RecentWork className={showHistory ? '' : 'lg:col-span-2'} />
            </div>
          )}
          {(week || month) && (
            <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
              {week && <HoursThisWeekCard week={week} className={month ? '' : 'lg:col-span-2'} />}
              {month && <ThisMonthCard month={month} className={week ? '' : 'lg:col-span-2'} />}
            </div>
          )}
        </>
      )}

      {section === 'target' && (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-2">
          <StarTarget target={target} />
          <ReviewsCard />
        </div>
      )}

      {section === 'money' && (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-2">
          <AdvanceCard />
          <div className="space-y-4 sm:space-y-5">
            <Payslips />
            <Deductions fines={fines} />
          </div>
        </div>
      )}

      {section === 'assets' && (
        <div className="max-w-2xl">
          <MyAssets />
        </div>
      )}

      {section === 'leave' && (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-2">
          <LeaveCard leave={leave} />
          <UpcomingShifts shifts={shifts} />
          {summaryData && !leave && !shifts && <p className="text-sm text-muted-foreground">Nothing to show here.</p>}
        </div>
      )}

      <CreateTokenModal selfOnly open={tokenOpen} onOpenChange={setTokenOpen} />
    </div>
  )
}

export default EmployeeDashboard
