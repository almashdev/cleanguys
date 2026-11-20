import { rt } from '@/lib/runtime-env'
import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import Stripe from 'stripe'

export async function POST() {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const serviceClient = createServiceClient()
  const { data: fleet } = await serviceClient
    .from('cleanguys_fleets')
    .select('id, stripe_account_id')
    .eq('owner_email', user.email!)
    .single()

  if (!fleet) return NextResponse.json({ error: 'Fleet not found' }, { status: 404 })

  let accountId = fleet.stripe_account_id

  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      email: user.email!,
      capabilities: { transfers: { requested: true } },
    })
    accountId = account.id
    await serviceClient
      .from('cleanguys_fleets')
      .update({ stripe_account_id: accountId })
      .eq('id', fleet.id)
  }

  const appUrl = rt('NEXT_PUBLIC_APP_URL')!
  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${appUrl}/api/fleet/stripe/connect`,
    return_url: `${appUrl}/api/fleet/stripe/callback`,
    type: 'account_onboarding',
  })

  return NextResponse.json({ url: accountLink.url })
}
