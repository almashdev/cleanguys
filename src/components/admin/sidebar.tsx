'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bot,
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
  Globe,
  HeartPulse,
  MessageSquareWarning,
  ScanEye,
} from 'lucide-react'

const navItems = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/admin/quotes', label: 'Quotes', icon: ClipboardList },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/staff/subcontractors', label: 'Subcontractors', icon: Truck },
  { href: '/admin/sites', label: 'Partner sites', icon: Globe },
  { href: '/admin/fleets', label: 'Old crew list', icon: Truck },
  { href: '/admin/invoices', label: 'Invoices', icon: Receipt },
  { href: '/admin/financials', label: 'Financials', icon: DollarSign },
  { href: '/admin/services', label: 'Services', icon: Wrench },
  { href: '/admin/self-healing', label: 'Self-healing', icon: HeartPulse },
  { href: '/admin/reply-channels', label: 'Reply channels', icon: MessageSquareWarning },
  { href: '/admin/lens', label: 'Lens', icon: ScanEye },
  { href: '/admin/agents', label: 'Agents', icon: Bot },
]

export default function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async () => {
    await fetch('/sso/logout', { method: 'POST' })
    router.push('/sign-in')
  }

  return (
    <aside className="w-full md:w-56 shrink-0 bg-white border md:border-r rounded-xl md:rounded-none flex flex-col md:min-h-screen">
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
    </aside>
  )
}
