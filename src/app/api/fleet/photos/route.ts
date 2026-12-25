import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf, storePrivate, withSignedUrls } from '@/server/legacy-portal'

// A crew adds a before or after photo to one of ITS jobs. The file type is read from the bytes, the key is made by
// the server, and the file is private: pages show it through a short-lived signed link.
export async function POST(request: NextRequest) {
  const crew = await crewOf()
  if (!crew) return NextResponse.json({ error: 'This is for crews.' }, { status: 403 })
  const formData = await request.formData()
  const file = formData.get('file')
  const jobId = String(formData.get('job_id') ?? '')
  const photoType = String(formData.get('photo_type') ?? '')
  if (!(file instanceof File) || !/^[0-9a-f-]{36}$/.test(jobId) || !['before', 'after'].includes(photoType)) return NextResponse.json({ error: 'Add a photo and say if it is before or after.' }, { status: 400 })
  const db = createServiceClient()
  const { data: job } = await db.from('cleanguys_jobs').select('id').eq('id', jobId).eq('fleet_id', crew.fleet.id).maybeSingle()
  if (!job) return NextResponse.json({ error: 'That job is not assigned to your crew.' }, { status: 404 })
  const saved = await storePrivate(file, `job-photos/${photoType}`)
  if (!saved.ok) return NextResponse.json({ error: saved.message }, { status: 422 })
  const { data: photo, error } = await db.from('cleanguys_job_photos').insert({ job_id: jobId, fleet_id: crew.fleet.id, photo_type: photoType, storage_key: saved.key }).select('id, photo_type, uploaded_at, storage_key, url').single()
  if (error) return NextResponse.json({ error: 'The photo could not be saved. Try again.' }, { status: 500 })
  const [shown] = await withSignedUrls([photo])
  if (!shown) return NextResponse.json({ error: 'The photo is saved. Open the job again to see it.' }, { status: 503 })
  return NextResponse.json({ photo: shown })
}
