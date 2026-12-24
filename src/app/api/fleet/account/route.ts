import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf, storePrivate } from '@/server/legacy-portal'

// A list field of the form: at most 40 short strings, anything else is an empty list (never a 500 on bad input).
const list = (v: FormDataEntryValue | null): string[] => {
  try { const a = JSON.parse(typeof v === 'string' ? v : '[]') as unknown; return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 80)).slice(0, 40) : []; } catch { return []; }
}

export async function PATCH(request: NextRequest) {
  // the signed-in crew company (a confirmed email that owns one); a client account or an unconfirmed address is not a crew
  const crew = await crewOf()
  if (!crew) return NextResponse.json({ error: 'This is for crews.' }, { status: 403 })

  const formData = await request.formData()
  const name = formData.get('name') as string
  const phone = formData.get('phone') as string
  const services = list(formData.get('services'))
  const serviceAreas = list(formData.get('service_areas'))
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
    .eq('id', crew.fleet.id)
    .select('name, phone, services, service_areas')
    .single()

  if (error) return NextResponse.json({ error: 'Your details could not be saved. Try again.' }, { status: 500 })
  return NextResponse.json(data)
}
