import { createClient } from '@/lib/supabase/server'
import { withSignedUrls } from '@/server/legacy-portal'
import { notFound } from 'next/navigation'
import Image from 'next/image'

const STATUS_STEPS = [
  'requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned',
  'en_route', 'in_progress', 'completed',
]
const STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  quoted: 'Quoted',
  quote_accepted: 'Quote Accepted',
  scheduled: 'Scheduled',
  assigned: 'Fleet Assigned',
  en_route: 'On the Way',
  in_progress: 'In Progress',
  completed: 'Completed',
  invoiced: 'Invoiced',
  paid: 'Paid',
}

export default async function CustomerJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: job }, { data: photos }, { data: messages }, { data: invoice }] = await Promise.all([
    supabase.from('cleanguys_jobs').select('*').eq('id', id).eq('customer_email', user!.email!).single(),
    supabase.from('cleanguys_job_photos').select('*').eq('job_id', id).order('uploaded_at'),
    supabase.from('cleanguys_messages').select('*').eq('job_id', id).order('created_at'),
    supabase.from('cleanguys_invoices').select('*').eq('job_id', id).single(),
  ])

  if (!job) notFound()
  const shownPhotos = await withSignedUrls(photos)

  const stepIdx = STATUS_STEPS.indexOf(job.status)
  const addr = job.service_address as Record<string, string>
  const beforePhotos = (shownPhotos ?? []).filter((p: { photo_type: string }) => p.photo_type === 'before')
  const afterPhotos = (shownPhotos ?? []).filter((p: { photo_type: string }) => p.photo_type === 'after')

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{job.job_number ?? id.slice(0, 8)}</h1>
        <span className="text-sm bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
          {STATUS_LABELS[job.status] ?? job.status}
        </span>
      </div>

      {/* Status timeline */}
      <div className="bg-white rounded-xl border p-4">
        <h2 className="font-medium text-sm mb-3">Job Progress</h2>
        <div className="flex gap-1 mb-2">
          {STATUS_STEPS.map((_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= stepIdx ? 'bg-blue-500' : 'bg-gray-200'}`} />
          ))}
        </div>
        <div className="flex justify-between">
          <span className="text-xs text-gray-400">Requested</span>
          <span className="text-xs text-blue-600 font-medium">{STATUS_LABELS[job.status]}</span>
          <span className="text-xs text-gray-400">Completed</span>
        </div>
      </div>

      {/* Job details */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <h2 className="font-medium text-sm">Details</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-gray-500">Service</p>
            <p className="capitalize">{job.service_type.replace(/_/g, ' ')}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Scheduled</p>
            <p>{job.scheduled_date ?? 'Date to be confirmed'} {job.scheduled_time_start ?? ''}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-gray-500">Address</p>
            <p>{addr?.line1}{addr?.unit ? `, Unit ${addr.unit}` : ''}, {addr?.city}</p>
          </div>
          {job.quoted_amount_cad && (
            <div>
              <p className="text-xs text-gray-500">Quote</p>
              <p className="font-medium">${job.quoted_amount_cad}</p>
            </div>
          )}
        </div>
      </div>

      {/* Invoice & payment */}
      {invoice && (
        // never translated by the browser: amounts and the pay link stay as written (CarmaCars r46)
        <div className="bg-white rounded-xl border p-4" translate="no">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-medium text-sm">Invoice</h2>
              <p className="text-xl font-bold mt-1">${invoice.amount_cad?.toFixed(2)}</p>
              <p className="text-xs text-gray-500">Due {invoice.due_date}</p>
            </div>
            {invoice.status !== 'paid' ? (
              <a
                href={`/api/checkout/job?invoice_id=${invoice.id}`}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
              >
                Pay Now
              </a>
            ) : (
              <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-sm font-medium">
                Paid ✓
              </span>
            )}
          </div>
        </div>
      )}

      {/* Photos */}
      {(beforePhotos.length > 0 || afterPhotos.length > 0) && (
        <div className="bg-white rounded-xl border p-4 space-y-4">
          <h2 className="font-medium text-sm">Photos</h2>
          {beforePhotos.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">Before</p>
              <div className="grid grid-cols-3 gap-2">
                {beforePhotos.map((p: { id: string; url: string }) => (
                  <div key={p.id} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                    <Image src={p.url} alt="Before" fill className="object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}
          {afterPhotos.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">After</p>
              <div className="grid grid-cols-3 gap-2">
                {afterPhotos.map((p: { id: string; url: string }) => (
                  <div key={p.id} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                    <Image src={p.url} alt="After" fill className="object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="bg-white rounded-xl border p-4">
        <h2 className="font-medium text-sm mb-3">Messages</h2>
        <div className="space-y-2">
          {(messages ?? []).map((m: { id: string; sender_type: string; message: string; created_at: string }) => (
            <div
              key={m.id}
              className={`text-sm rounded-lg p-2 ${m.sender_type === 'customer' ? 'bg-blue-50 ml-4' : 'bg-gray-50 mr-4'}`}
            >
              <p className="text-xs text-gray-500 mb-0.5 capitalize">{m.sender_type === 'customer' ? 'You' : 'CleanGuys'}</p>
              <p>{m.message}</p>
            </div>
          ))}
          {!messages?.length && <p className="text-sm text-gray-400">No messages</p>}
        </div>
      </div>
    </div>
  )
}
