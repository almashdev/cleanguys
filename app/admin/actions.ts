'use server'

// Copied from the tokenrocket.ca build (app/admin/actions.ts).
import { redirect } from 'next/navigation'
import { getAdminUser } from '@/lib/admin'
import { createClient } from '@/lib/supabase/server'

export async function signIn(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  if (!email || !password) redirect('/admin/login?error=missing')

  const db = await createClient()
  const { error } = await db.auth.signInWithPassword({ email, password })
  if (error) redirect('/admin/login?error=invalid')
  if (!(await getAdminUser(db))) {
    await db.auth.signOut()
    redirect('/admin/login?error=not_admin')
  }
  redirect('/admin')
}

export async function signOut() {
  const db = await createClient()
  await db.auth.signOut()
  redirect('/admin/login')
}
