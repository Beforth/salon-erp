import { useCallback } from 'react'
import { useSelector } from 'react-redux'

/** Owner and developer always hold every permission. */
export const isSuperRole = (role) => role === 'owner' || role === 'developer'

/** True when the user holds at least one of the given permission keys. */
export function can(user, ...keys) {
  if (!user) return false
  if (isSuperRole(user.role)) return true
  return keys.some((k) => user.permissions?.includes(k))
}

/** `const can = useCan(); can('bills.create')` */
export function useCan() {
  const user = useSelector((state) => state.auth.user)
  return useCallback((...keys) => can(user, ...keys), [user])
}

/** Payroll amounts (salary, incentives, fines, advances, net pay) are for the owner and developer only. */
export function useCanSeePayrollMoney() {
  const user = useSelector((state) => state.auth.user)
  return isSuperRole(user?.role)
}

/** Savings pot balances and targets are for the owner and developer only. */
export function useCanSeeSavingsMoney() {
  const user = useSelector((state) => state.auth.user)
  return isSuperRole(user?.role)
}

// First match wins, so list the more specific paths first. Paths not listed
// (dashboards, profile, onboarding) are open to every signed-in user.
const ROUTE_RULES = [
  [/^\/customers/, 'customers.view'],
  [/^\/bills\/new/, 'bills.create'],
  [/^\/bills\/[^/]+\/edit/, 'bills.revise'],
  [/^\/bills/, 'bills.view'],
  [/^\/employee-status/, 'employee_status.view'],
  [/^\/tokens/, 'tokens.view'],
  [/^\/services\/(new|[^/]+\/edit)/, 'services.manage'],
  [/^\/services/, 'services.view'],
  [/^\/packages\/(new|[^/]+\/edit)/, 'packages.manage'],
  [/^\/packages/, 'packages.view'],
  [/^\/skills/, 'skills.view'],
  [/^\/skus/, 'skus.view'],
  [/^\/products\/(new|[^/]+\/edit)/, 'products.manage'],
  [/^\/products/, 'products.view'],
  [/^\/warehouses\/new/, 'branches.manage'],
  [/^\/warehouses/, 'warehouses.view'],
  [/^\/inventory\/transfers/, 'transfers.view'],
  [/^\/inventory/, 'inventory.view'],
  [/^\/suppliers/, 'suppliers.view'],
  [/^\/purchase-batches\/new/, 'purchases.manage'],
  [/^\/purchase-batches/, 'purchases.view'],
  [/^\/barcode-print/, 'barcodes.print'],
  [/^\/maintenance/, 'maintenance.view'],
  [/^\/reports/, 'reports.page'],
  [/^\/data-transfer/, 'data_transfer.manage'],
  [/^\/savings-pots/, 'savings.view'],
  [/^\/counter-withdrawals/, 'counter.create', 'cash.view'],
  [/^\/(cash-reconciliation|bank-deposits)/, 'cash.view'],
  [/^\/expenses\/(new|[^/]+\/edit)/, 'expenses.manage'],
  [/^\/expenses/, 'expenses.view'],
  [/^\/upi-accounts/, 'upi.view'],
  [/^\/staff-performance/, 'staff_performance.view'],
  [/^\/staff\/(new|[^/]+\/edit)/, 'staff.manage'],
  [/^\/staff/, 'staff.view'],
  [/^\/shifts\/(new|[^/]+\/edit)$/, 'shifts.manage'],
  [/^\/shifts/, 'shifts.view'],
  [/^\/attendance/, 'attendance.view'],
  [/^\/my-attendance/, 'attendance.self'],
  [/^\/payroll/, 'payroll.manage'],
  [/^\/fines/, 'fines.view', 'fines.manage', 'fines.types'],
  [/^\/branches/, 'branches.manage'],
  [/^\/jobs/, 'jobs.view'],
  [/^\/machines/, 'machines.view'],
  [/^\/docs/, 'docs.view'],
  [/^\/settings\/roles/, null], // owner and developer only
  [/^\/settings/, 'settings.page'],
]

export function canAccessPath(user, path) {
  const rule = ROUTE_RULES.find(([pattern]) => pattern.test(path))
  if (!rule) return true
  const [, ...keys] = rule
  if (keys[0] === null) return isSuperRole(user?.role)
  return can(user, ...keys)
}
