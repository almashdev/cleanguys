import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'

export async function POST(request: NextRequest) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
  const body = await request.text()
  const sig = request.headers.get('stripe-signature')

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig!, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err) {
    return NextResponse.json({ error: 'Webhook signature invalid' }, { status: 400 })
  }

  const supabase = createServiceClient()

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent
      const { data: invoice } = await supabase
        .from('cleanguys_invoices')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('stripe_payment_intent_id', pi.id)
        .select('customer_email, job_id, amount_cad')
        .single()

      if (invoice) {
        await supabase
          .from('cleanguys_jobs')
          .update({ status: 'paid', updated_at: new Date().toISOString() })
          .eq('id', invoice.job_id)

        await notifyEmail('job_invoice_paid', invoice.customer_email, {
          amount_cad: invoice.amount_cad,
        })
      }
      break
    }

    case 'payment_intent.payment_failed': {
      const pi = event.data.object as Stripe.PaymentIntent
      console.error('Payment failed:', pi.id, pi.last_payment_error?.message)
      break
    }

    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge
      console.log('Charge refunded:', charge.id)
      break
    }

    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription
      const customerId = sub.customer as string
      const active = sub.status === 'active'

      await supabase
        .from('cleanguys_fleets')
        .update({ plan: active ? 'paid' : 'free' })
        .eq('stripe_customer_id', customerId)
      break
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription
      const customerId = sub.customer as string

      await supabase
        .from('cleanguys_fleets')
        .update({ plan: 'free' })
        .eq('stripe_customer_id', customerId)
      break
    }

    default:
      break
  }

  return NextResponse.json({ received: true })
}
