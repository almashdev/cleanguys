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
    .select('id, stripe_customer_id, name')
    .eq('id', crew.fleet.id)
    .single()

  if (!fleet) return NextResponse.json({ error: 'Fleet not found' }, { status: 404 })

  let customerId = fleet.stripe_customer_id
  if (!customerId) {
    const customer = await stripe.customers.create({ email: user.email, name: fleet.name })
    customerId = customer.id
    await serviceClient
      .from('cleanguys_fleets')
      .update({ stripe_customer_id: customerId })
      .eq('id', fleet.id)
  }

  const appUrl = rt('NEXT_PUBLIC_APP_URL')!
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: process.env.STRIPE_PAID_PLAN_PRICE_ID!, quantity: 1 }],
    success_url: `${appUrl}/fleet/account?upgraded=true`,
    cancel_url: `${appUrl}/fleet/account`,
    metadata: { fleet_id: fleet.id },
  })

  return NextResponse.json({ url: session.url })
}
