import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf } from '@/server/legacy-portal'

// A crew posts a message on one of ITS jobs. (Before: any signed-in person could post on any job.)
export async function POST(request: NextRequest) {
  const crew = await crewOf()
  if (!crew) return NextResponse.json({ error: 'This is for crews.' }, { status: 403 })
  const body = (await request.json().catch(() => ({}))) as { job_id?: string; message?: string }
  const message = String(body.message ?? '').trim().slice(0, 2000)
  if (!/^[0-9a-f-]{36}$/.test(String(body.job_id ?? '')) || !message) return NextResponse.json({ error: 'Write the message first.' }, { status: 400 })
  const db = createServiceClient()
  const { data: job } = await db.from('cleanguys_jobs').select('id').eq('id', body.job_id!).eq('fleet_id', crew.fleet.id).maybeSingle()
  if (!job) return NextResponse.json({ error: 'That job is not assigned to your crew.' }, { status: 404 })
  const { data, error } = await db.from('cleanguys_messages').insert({ job_id: body.job_id, sender_type: 'fleet', sender_email: crew.email, message }).select('id, sender_type, message, created_at').single()
  if (error) return NextResponse.json({ error: 'The message could not be saved. Try again.' }, { status: 500 })
  return NextResponse.json({ message: data })
}
