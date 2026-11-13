import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function PATCH(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const formData = await request.formData()
  const name = formData.get('name') as string
  const phone = formData.get('phone') as string
  const services = JSON.parse(formData.get('services') as string ?? '[]')
  const serviceAreas = JSON.parse(formData.get('service_areas') as string ?? '[]')
  const logoFile = formData.get('logo') as File | null

  const serviceClient = createServiceClient()

  let logoUrl: string | undefined
  if (logoFile) {
    const ext = logoFile.name.split('.').pop() ?? 'jpg'
    const path = `${user.email}-logo.${ext}`
    await serviceClient.storage
      .from('cleanguys-fleet-assets')
      .upload(path, logoFile, { contentType: logoFile.type, upsert: true })
    const { data: { publicUrl } } = serviceClient.storage
      .from('cleanguys-fleet-assets')
      .getPublicUrl(path)
    logoUrl = publicUrl
  }

  const update: Record<string, unknown> = { name, phone, services, service_areas: serviceAreas }
  if (logoUrl) update.logo_url = logoUrl

  const { data, error } = await serviceClient
    .from('cleanguys_fleets')
    .update(update)
    .eq('owner_email', user.email!)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
