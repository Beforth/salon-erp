import { useQuery } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { settingsService } from '@/services/settings.service'
import { attendanceService } from '@/services/attendance.service'

/** The admin's choices for what employees see. `undefined` until loaded. */
export function useEmployeeScreen({ enabled = true } = {}) {
  const { data } = useQuery({
    queryKey: ['employee-screen'],
    queryFn: () => settingsService.getEmployeeScreen(),
    enabled,
  })
  return data?.data
}

/** True when the signed-in employee may not see this part (`key` from the Employee Screen settings). */
export function useHiddenForEmployee(key) {
  const isEmployee = useSelector((state) => state.auth.user?.role === 'employee')
  const screen = useEmployeeScreen({ enabled: isEmployee })
  return isEmployee && screen?.[key] === false
}

/** Recent days, week and month totals, already cut to the admin's limits by the server. */
export function useMyOverview() {
  // The key starts like the monthly query so a punch refreshes both.
  return useQuery({
    queryKey: ['attendance-monthly-self', 'overview'],
    queryFn: () => attendanceService.getMyOverview(),
    staleTime: 60_000,
  })
}
