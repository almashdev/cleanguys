import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const activeOnly = searchParams.get('active') === 'true'

  let query = supabase
    .from('cleanguys_jobs')
    .select('*')
    .eq('customer_email', user.email!)
    .order('scheduled_date', { ascending: false })

  if (activeOnly) {
    query = query.in('status', [
      'requested', 'quoted', 'quote_accepted', 'scheduled',
      'assigned', 'en_route', 'in_progress',
    ])
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
