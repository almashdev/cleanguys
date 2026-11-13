import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { storePrivate } from '@/server/legacy-portal'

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

  const update: Record<string, unknown> = { name: String(name ?? '').slice(0, 120), phone: String(phone ?? '').slice(0, 40), services, service_areas: serviceAreas }
  if (logoFile instanceof File && logoFile.size > 0) {
    const saved = await storePrivate(logoFile, 'crew-logos')
    if (!saved.ok) return NextResponse.json({ error: saved.message }, { status: 422 })
    update.logo_key = saved.key
  }

  const { data, error } = await serviceClient
    .from('cleanguys_fleets')
    .update(update)
    .eq('owner_email', user.email!)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
