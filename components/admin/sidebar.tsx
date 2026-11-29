'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { signOut } from '@/app/admin/actions'
import { ADMIN_TOP, topCurrent } from '@/lib/admin-top'
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Truck,
  FileText,
  Receipt,
  Wrench,
  DollarSign,
  LogOut,
  ClipboardList,
  Menu,
  X,
} from 'lucide-react'

const navItems = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/admin/quotes', label: 'Quotes', icon: ClipboardList },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/admin/fleets', label: 'Fleets', icon: Truck },
  { href: '/admin/invoices', label: 'Invoices', icon: Receipt },
  { href: '/admin/financials', label: 'Financials', icon: DollarSign },
  { href: '/admin/services', label: 'Services', icon: Wrench },
]

function useLogout() {
  // Server action: ends the Supabase session and goes to /admin/login.
  return async () => {
    await signOut()
  }
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const handleLogout = useLogout()

  return (
    <>
      <div className="p-4 border-b">
        <span className="font-bold text-sm">CleanGuys Admin</span>
      </div>
      <nav className="flex-1 p-2 space-y-0.5">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                active
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <Icon size={16} />
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="p-2 border-t">
        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-50 w-full"
        >
          <LogOut size={16} />
          Log out
        </button>
      </div>
    </>
  )
}

// The desktop sidebar. A phone gets AdminTopBar instead (one row of the most used pages, a menu, Log out).
export default function AdminSidebar() {
  return (
    <aside className="hidden md:flex w-56 bg-white border-r flex-col min-h-screen">
      <SidebarBody />
    </aside>
  )
}

export function AdminTopBar() {
  const pathname = usePathname()
  const handleLogout = useLogout()
  const [open, setOpen] = useState(false)
  const here = topCurrent(ADMIN_TOP, pathname)
  const cell =
    'flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1.5 text-[11px] leading-tight font-medium whitespace-nowrap text-gray-600'

  return (
    <div className="md:hidden sticky top-0 z-20 bg-white border-b">
      <div className="flex items-stretch gap-0.5 px-2 py-1.5">
        <button onClick={() => setOpen(!open)} className={cell} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
          {open ? <X size={18} /> : <Menu size={18} />}
          <span>Menu</span>
        </button>
        {ADMIN_TOP.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={here === l ? 'page' : undefined}
            className={`${cell} ${here === l ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50'}`}
          >
            <span>{l.label}</span>
          </Link>
        ))}
        <button onClick={handleLogout} className={`${cell} hover:bg-gray-50`}>
          <LogOut size={18} />
          <span>Log out</span>
        </button>
      </div>
      {open && (
        <div className="border-t max-h-[70vh] overflow-y-auto">
          <SidebarBody onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
