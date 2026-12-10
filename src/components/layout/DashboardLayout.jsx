import { Suspense } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Loader2 } from 'lucide-react'
import { canAccessPath, isSuperRole } from '@/lib/permissions'
import { usePermissionSync } from '@/hooks/usePermissionSync'
import Sidebar from './Sidebar'
import Header from './Header'
import MobileBottomNav from './MobileBottomNav'
import { SidebarProvider, useSidebar } from '@/contexts/SidebarContext'
import DocsFirstTimeModal from '@/components/DocsFirstTimeModal'
import CommandCenter from './CommandCenter'
import LicenseBanner from './LicenseBanner'

/** Renders the page only when the signed-in role is allowed to open it. */
function GuardedOutlet() {
  const { user } = useSelector((state) => state.auth)
  const { pathname } = useLocation()
  // Sessions saved before permissions existed wait for /auth/me to supply them.
  if (user && !isSuperRole(user.role) && !user.permissions) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }
  if (!canAccessPath(user, pathname)) return <Navigate to="/" replace />
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <Outlet />
    </Suspense>
  )
}

function DashboardContent() {
  usePermissionSync()
  const { collapsed, openMobile } = useSidebar()

  return (
    <div className="min-h-screen bg-transparent">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <DocsFirstTimeModal />
      <CommandCenter />

      {/* Sidebar */}
      <Sidebar />

      {/* Main content area */}
      <div
        className={`flex flex-col min-h-screen transition-[padding-left] duration-200 ease-in-out ${
          collapsed ? 'md:pl-16' : 'md:pl-64'
        }`}
      >
        <LicenseBanner />
        <Header onMenuClick={openMobile} />

        <main id="main-content" tabIndex={-1} className="flex-1 outline-none pb-24 pt-4 sm:pt-6 md:pb-8">
          <div className="w-full px-4 sm:px-6 lg:px-8 page-enter">
            <GuardedOutlet />
          </div>
        </main>
      </div>

      <MobileBottomNav />
    </div>
  )
}

function DashboardLayout() {
  return (
    <SidebarProvider>
      <DashboardContent />
    </SidebarProvider>
  )
}

export default DashboardLayout
