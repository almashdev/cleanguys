// Sign-in copied from the tokenrocket.ca build (app/admin/login/page.tsx),
// with the CleanGuys markup kept. Sign-in is Supabase Auth plus admin_users.
import type { Metadata } from 'next'
import { signIn } from '@/app/admin/actions'
import { SubmitButton } from '@/app/admin/submit-button'

export const metadata: Metadata = { title: 'Admin sign in | CleanGuys', robots: { index: false, follow: false } }

const ERRORS: Record<string, string> = {
  missing: 'Enter your email and password.',
  invalid: 'Wrong email or password.',
  not_admin: 'This account does not have Admin access.',
}

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const message = error ? ERRORS[error] : undefined

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="bg-white p-8 rounded-xl shadow-sm border w-full max-w-sm">
        <h1 className="text-xl font-semibold mb-6">CleanGuys Admin</h1>
        <form action={signIn} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required className="w-full border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className="w-full border rounded-lg px-3 py-2 text-sm" />
          </div>
          {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
          <SubmitButton
            label="Sign in"
            pendingLabel="Signing in..."
            className="w-full bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          />
        </form>
      </div>
    </div>
  )
}
