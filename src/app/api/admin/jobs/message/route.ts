import { requireAdminApi } from '@/lib/admin-auth'
import { NextRequest, NextResponse } from 'next/server'
import { adminJobMessage } from '@/features/admin/legacy'

export async function POST(request: NextRequest) {
  const denied = await requireAdminApi()
  if (denied) return denied
  const { job_id, message } = await request.json()
  const { data, error } = await adminJobMessage(job_id, message)
  if (error) return NextResponse.json({ error }, { status: 500 })
  return NextResponse.json({ message: data })
}
