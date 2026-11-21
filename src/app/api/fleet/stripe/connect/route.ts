import { rt } from '@/lib/runtime-env'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { crewOf } from '@/server/legacy-portal'
import Stripe from 'stripe'

export async function POST() {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
  // a crew company signed in with a confirmed email (security audit, checklist 4)
  const crew = await crewOf()
  if (!crew) return NextResponse.json({ error: 'This is for crews.' }, { status: 403 })
  const user = { email: crew.email }

  const serviceClient = createServiceClient()
  const { data: fleet } = await serviceClient
    .from('cleanguys_fleets')
    .select('id, stripe_account_id')
    .eq('id', crew.fleet.id)
    .single()

  if (!fleet) return NextResponse.json({ error: 'Fleet not found' }, { status: 404 })

  let accountId = fleet.stripe_account_id

  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      email: user.email,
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
