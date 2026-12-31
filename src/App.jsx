import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import LoginPage from './pages/LoginPage'
import DashboardLayout from './components/layout/DashboardLayout'
import { DialogHost } from '@/lib/dialogs'
import ProtectedRoute from './components/auth/ProtectedRoute'

const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const SetupPage = lazy(() => import('./pages/SetupPage'))
const LicensePage = lazy(() => import('./pages/LicensePage'))
const MyAttendancePage = lazy(() => import('./pages/MyAttendancePage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const OwnerDashboard = lazy(() => import('./pages/dashboards/OwnerDashboard'))
const RoleFormPage = lazy(() => import('./pages/RoleFormPage'))
const ShiftFormPage = lazy(() => import('./pages/ShiftFormPage'))
const ManagerDashboard = lazy(() => import('./pages/dashboards/ManagerDashboard'))
const CashierDashboard = lazy(() => import('./pages/dashboards/CashierDashboard'))
const EmployeeDashboard = lazy(() => import('./pages/dashboards/EmployeeDashboard'))
const CustomersPage = lazy(() => import('./pages/CustomersPage'))
const CustomerDetailPage = lazy(() => import('./pages/CustomerDetailPage'))
const BillsPage = lazy(() => import('./pages/BillsPage'))
const BillCreatePage = lazy(() => import('./pages/BillCreatePage'))
const BillDetailPage = lazy(() => import('./pages/BillDetailPage'))
const ServicesPage = lazy(() => import('./pages/ServicesPage'))
const ServiceFormPage = lazy(() => import('./pages/ServiceFormPage'))
const PackageFormPage = lazy(() => import('./pages/PackageFormPage'))
const PackagesPage = lazy(() => import('./pages/PackagesPage'))
const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const ProductFormPage = lazy(() => import('./pages/ProductFormPage'))
const InventoryPage = lazy(() => import('./pages/InventoryPage'))
const StockTransfersPage = lazy(() => import('./pages/StockTransfersPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const BranchesPage = lazy(() => import('./pages/BranchesPage'))
const BranchFormPage = lazy(() => import('./pages/BranchFormPage'))
const StaffPage = lazy(() => import('./pages/StaffPage'))
const StaffFormPage = lazy(() => import('./pages/StaffFormPage'))
const StaffPerformancePage = lazy(() => import('./pages/StaffPerformancePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const CashReconciliationPage = lazy(() => import('./pages/CashReconciliationPage'))
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'))
const ExpenseFormPage = lazy(() => import('./pages/ExpenseFormPage'))
const ChairManagementPage = lazy(() => import('./pages/ChairManagementPage'))
const SavingsPotsPage = lazy(() => import('./pages/SavingsPotsPage'))
const CounterWithdrawalsPage = lazy(() => import('./pages/CounterWithdrawalsPage'))
const UpiAccountsPage = lazy(() => import('./pages/UpiAccountsPage'))
const MaintenancePage = lazy(() => import('./pages/MaintenancePage'))
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'))
const PurchaseBatchesPage = lazy(() => import('./pages/PurchaseBatchesPage'))
const PurchaseBatchCreatePage = lazy(() => import('./pages/PurchaseBatchCreatePage'))
const PurchaseBatchDetailPage = lazy(() => import('./pages/PurchaseBatchDetailPage'))
const BankDepositsPage = lazy(() => import('./pages/BankDepositsPage'))
const EmployeeStatusPage = lazy(() => import('./pages/EmployeeStatusPage'))
const VersionHistoryPage = lazy(() => import('./pages/VersionHistoryPage'))
const JobsPage = lazy(() => import('./pages/JobsPage'))
const MachinesPage = lazy(() => import('./pages/MachinesPage'))
const ShiftPage = lazy(() => import('./pages/ShiftPage'))
const ShiftAssignmentsPage = lazy(() => import('./pages/ShiftAssignmentsPage'))
const AttendancePage = lazy(() => import('./pages/AttendancePage'))
const SkillsPage = lazy(() => import('./pages/SkillsPage'))
const TokensPage = lazy(() => import('./pages/TokensPage'))
const SkusPage = lazy(() => import('./pages/SkusPage'))
const BarcodePrintPage = lazy(() => import('./pages/BarcodePrintPage'))
const WarehousesPage = lazy(() => import('./pages/WarehousesPage'))
const WarehouseCreatePage = lazy(() => import('./pages/WarehouseCreatePage'))
const DocsPage = lazy(() => import('./pages/DocsPage'))
const DataTransferPage = lazy(() => import('./pages/DataTransferPage'))
const PayrollPage = lazy(() => import('./pages/PayrollPage'))
const FinesPage = lazy(() => import('./pages/FinesPage'))
const PayrollCycleDetailPage = lazy(() => import('./pages/PayrollCycleDetailPage'))
const EmployeePayrollView = lazy(() => import('./components/payroll/EmployeePayrollView'))

function App() {
  const { isAuthenticated, user } = useSelector((state) => state.auth)

  const getDashboardByRole = () => {
    if (!user) return '/dashboard/owner'
    switch (user.role) {
      case 'owner':
      case 'developer':
        return '/dashboard/owner'
      case 'manager':
        return '/dashboard/manager'
      case 'cashier':
        return '/dashboard/cashier'
      case 'employee':
        return '/dashboard/employee'
      default:
        return '/dashboard/owner'
    }
  }

  return (
    <>
    <DialogHost />
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={getDashboardByRole()} replace /> : <LoginPage />}
      />

      <Route path="/setup" element={isAuthenticated ? <Navigate to={getDashboardByRole()} replace /> : <SetupPage />} />

      <Route path="/license" element={<LicensePage />} />

      <Route
        path="/version-history"
        element={
          <ProtectedRoute>
            <VersionHistoryPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to={getDashboardByRole()} replace />} />

        <Route path="onboarding" element={<OnboardingPage />} />

        {/* Dashboards */}
        <Route path="dashboard/owner" element={<OwnerDashboard />} />
        <Route path="dashboard/manager" element={<ManagerDashboard />} />
        <Route path="dashboard/cashier" element={<CashierDashboard />} />
        <Route path="dashboard/employee" element={<EmployeeDashboard />} />
        <Route path="my-work" element={<EmployeeDashboard key="work" section="work" />} />
        <Route path="my-target" element={<EmployeeDashboard key="target" section="target" />} />
        <Route path="my-money" element={<EmployeeDashboard key="money" section="money" />} />
        <Route path="my-leave" element={<EmployeeDashboard key="leave" section="leave" />} />
        <Route path="my-assets" element={<EmployeeDashboard key="assets" section="assets" />} />

        {/* Main pages */}
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="chairs" element={<Navigate to="/" replace />} />
        <Route path="bills" element={<BillsPage />} />
        <Route path="bills/new" element={<BillCreatePage />} />
        <Route path="bills/:id" element={<BillDetailPage />} />
        <Route path="bills/:id/edit" element={<BillCreatePage />} />
        <Route path="shifts" element={<ShiftPage />} />
        <Route path="shifts/new" element={<ShiftFormPage />} />
        <Route path="shifts/:id/edit" element={<ShiftFormPage />} />
        <Route path="shifts/assignments/:date" element={<ShiftAssignmentsPage />} />
        <Route path="employee-status" element={<EmployeeStatusPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="services/new" element={<ServiceFormPage />} />
        <Route path="services/:id/edit" element={<ServiceFormPage />} />
        <Route path="packages" element={<PackagesPage />} />
        <Route path="packages/new" element={<PackageFormPage />} />
        <Route path="packages/:id/edit" element={<PackageFormPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/new" element={<ProductFormPage />} />
        <Route path="products/:id/edit" element={<ProductFormPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="inventory/transfers" element={<StockTransfersPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="payroll" element={<PayrollPage />} />
        <Route path="fines" element={<FinesPage />} />
        <Route path="payroll/cycle/:id" element={<PayrollCycleDetailPage />} />
        <Route path="payroll/cycle/:id/employee/:employeeId" element={<EmployeePayrollView />} />
        <Route path="data-transfer" element={<DataTransferPage />} />
        <Route path="branches" element={<BranchesPage />} />
        <Route path="branches/new" element={<BranchFormPage />} />
        <Route path="branches/:id/edit" element={<BranchFormPage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="staff/new" element={<StaffFormPage />} />
        <Route path="staff/:id/edit" element={<StaffFormPage />} />
        <Route path="staff-performance" element={<StaffPerformancePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/roles/:role" element={<RoleFormPage />} />
        <Route path="cash-reconciliation" element={<CashReconciliationPage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="expenses/new" element={<ExpenseFormPage />} />
        <Route path="expenses/:id/edit" element={<ExpenseFormPage />} />
        <Route path="savings-pots" element={<SavingsPotsPage />} />
        <Route path="counter-withdrawals" element={<CounterWithdrawalsPage />} />
        <Route path="upi-accounts" element={<UpiAccountsPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="bank-deposits" element={<BankDepositsPage />} />
        <Route path="suppliers" element={<SuppliersPage />} />
        <Route path="purchase-batches" element={<PurchaseBatchesPage />} />
        <Route path="purchase-batches/new" element={<PurchaseBatchCreatePage />} />
        <Route path="purchase-batches/:id" element={<PurchaseBatchDetailPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="machines" element={<MachinesPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="my-attendance" element={<MyAttendancePage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="tokens" element={<TokensPage />} />
        <Route path="skus" element={<SkusPage />} />
        <Route path="barcode-print" element={<BarcodePrintPage />} />
        <Route path="warehouses" element={<WarehousesPage />} />
        <Route path="warehouses/new" element={<WarehouseCreatePage />} />
        <Route path="docs" element={<DocsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </>
  )
}

export default App
