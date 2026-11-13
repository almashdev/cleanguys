'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutDashboard, Briefcase, DollarSign, User, LogOut } from 'lucide-react'
import { createBrowserClient } from '@/lib/supabase/client'

const navItems = [
  { href: '/fleet', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/fleet/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/fleet/earnings', label: 'Earnings', icon: DollarSign },
  { href: '/fleet/account', label: 'Account', icon: User },
]

export default function FleetSidebar({ fleetName }: { fleetName: string }) {
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    router.push('/fleet/login')
  }

  return (
    <aside className="w-56 bg-white border-r flex flex-col min-h-screen">
      <div className="p-4 border-b">
        <p className="font-bold text-sm truncate">{fleetName}</p>
        <p className="text-xs text-gray-500">Fleet Portal</p>
      </div>
      <nav className="flex-1 p-2 space-y-0.5">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === '/fleet' ? pathname === '/fleet' : pathname.startsWith(href)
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
