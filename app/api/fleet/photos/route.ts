import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const formData = await request.formData()
  const file = formData.get('file') as File
  const jobId = formData.get('job_id') as string
  const fleetId = formData.get('fleet_id') as string
  const photoType = formData.get('photo_type') as string

  if (!file || !jobId || !fleetId || !photoType) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }

  const serviceClient = createServiceClient()
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${fleetId}/${jobId}/${photoType}-${Date.now()}.${ext}`

  const { error: uploadError } = await serviceClient.storage
    .from('cleanguys-job-photos')
    .upload(path, file, { contentType: file.type, upsert: false })

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const { data: { publicUrl } } = serviceClient.storage
    .from('cleanguys-job-photos')
    .getPublicUrl(path)

  const { data: photo, error } = await serviceClient
    .from('cleanguys_job_photos')
    .insert({ job_id: jobId, fleet_id: fleetId, photo_type: photoType, url: publicUrl })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ photo })
}
