'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

const navItems = [
  { href: '/account', label: 'Dashboard' },
  { href: '/account/request', label: 'Ask for a quote' },
  { href: '/account/history', label: 'History' },
  { href: '/account/settings', label: 'Settings' },
]

export default function CustomerNav({ userEmail }: { userEmail: string }) {
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    router.push('/account/login')
  }

  return (
    <header className="bg-white border-b">
      <div className="max-w-3xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          <div className="flex items-center gap-6">
            <span className="font-bold text-sm">CleanGuys</span>
            <nav className="flex gap-4">
              {navItems.map(({ href, label }) => {
                const active = href === '/account' ? pathname === '/account' : pathname.startsWith(href)
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`text-sm ${active ? 'text-blue-600 font-medium' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    {label}
                  </Link>
                )
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-500">{userEmail}</span>
            <button onClick={handleLogout} className="text-xs text-gray-500 hover:text-gray-800">
              Log out
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
