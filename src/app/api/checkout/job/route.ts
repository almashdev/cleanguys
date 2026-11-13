import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import Stripe from 'stripe'

export async function GET(request: NextRequest) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/account/login', request.url))

  const { searchParams } = new URL(request.url)
  const invoiceId = searchParams.get('invoice_id')
  if (!invoiceId) return NextResponse.json({ error: 'Missing invoice_id' }, { status: 400 })

  const serviceClient = createServiceClient()
  const { data: invoice } = await serviceClient
    .from('cleanguys_invoices')
    .select('*, cleanguys_jobs(job_number, service_type, fleet_id, cleanguys_fleets(stripe_account_id, platform_fee_pct))')
    .eq('id', invoiceId)
    .eq('customer_email', user.email!)
    .single()

  if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL!
  const amountCents = Math.round(invoice.amount_cad * 100)

  const job = invoice.cleanguys_jobs as Record<string, unknown>
  const fleet = job?.cleanguys_fleets as Record<string, unknown> | null
  const stripeAccountId = fleet?.stripe_account_id as string | null
  const feePct = (fleet?.platform_fee_pct as number) ?? 7
  const applicationFeeAmount = Math.round(amountCents * feePct / 100)

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: 'cad',
          product_data: {
            name: `CleanGuys – ${String(job?.service_type ?? 'Service').replace(/_/g, ' ')}`,
          },
          unit_amount: amountCents,
        },
        quantity: 1,
      },
    ],
    customer_email: user.email!,
    success_url: `${appUrl}/account/history?paid=true`,
    cancel_url: `${appUrl}/account/jobs/${invoice.job_id}`,
    metadata: { invoice_id: invoiceId, job_id: invoice.job_id },
    payment_intent_data: {
      metadata: { invoice_id: invoiceId },
    },
  }

  // Route through fleet's Connect account if available
  if (stripeAccountId) {
    sessionParams.payment_intent_data = {
      ...sessionParams.payment_intent_data,
      application_fee_amount: applicationFeeAmount,
      transfer_data: { destination: stripeAccountId },
    }
  }

  const session = await stripe.checkout.sessions.create(sessionParams)

  // Save payment intent ID
  if (session.payment_intent) {
    await serviceClient
      .from('cleanguys_invoices')
      .update({ stripe_payment_intent_id: session.payment_intent as string })
      .eq('id', invoiceId)
  }

  return NextResponse.redirect(session.url!)
}
