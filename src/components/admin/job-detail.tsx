'use client'
import { ADMIN_COPY, JOB_STATUSES } from '@/features/admin/copy'
import { dayClockTo } from '@/lib/clock'

import { useState } from 'react'
import Image from 'next/image'

const C = ADMIN_COPY.job

interface Fleet { id: string; name: string }
interface Photo { id: string; url: string; photo_type: string; uploaded_at: string }
interface Message { id: string; sender_type: string; sender_email: string; message: string; created_at: string }
interface TimeEntry { id: string; clock_in: string; clock_out: string; duration_mins: number }
interface JobItem { id: string; description: string; quantity: number; unit_price_cad: number; total_cad: number }

export default function AdminJobDetail({
  job,
  fleets,
  photos,
  messages,
  timeEntries,
  items,
}: {
  job: Record<string, unknown>
  fleets: Fleet[]
  photos: Photo[]
  messages: Message[]
  timeEntries: TimeEntry[]
  items: JobItem[]
}) {
  const [status, setStatus] = useState(job.status as string)
  const [fleetId, setFleetId] = useState((job.fleet_id as string) ?? '')
  const [internalNotes, setInternalNotes] = useState((job.internal_notes as string) ?? '')
  const [newMessage, setNewMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [msgList, setMsgList] = useState(messages)

  const save = async () => {
    setSaving(true)
    await fetch(`/api/admin/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, fleet_id: fleetId || null, internal_notes: internalNotes }),
    })
    setSaving(false)
  }

  const sendMessage = async () => {
    if (!newMessage.trim()) return
    const res = await fetch('/api/admin/jobs/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: job.id, message: newMessage }),
    })
    if (res.ok) {
      const { message } = await res.json()
      setMsgList(prev => [...prev, message])
      setNewMessage('')
    }
  }

  const createInvoice = async () => {
    await fetch('/api/admin/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: job.id }),
    })
    window.location.reload()
  }

  const addr = job.service_address as Record<string, string>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <h1 className="text-xl font-semibold">
          {C.title} {(job.job_number as string) ?? (job.id as string).slice(0, 8)}
        </h1>
        <span className="text-sm text-gray-500 capitalize bg-gray-100 px-2 py-0.5 rounded-full">
          {(job.status as string).replace(/_/g, ' ')}
        </span>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {/* Job Info */}
          <div className="bg-white rounded-xl border p-4 space-y-3">
            <h2 className="font-medium text-sm">{C.details}</h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-gray-500 text-xs">{C.serviceType}</p>
                <p className="capitalize">{(job.service_type as string).replace(/_/g, ' ')}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">{C.customer}</p>
                <p>{job.customer_email as string}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">{C.address}</p>
                <p>{addr?.line1}, {addr?.city}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">{C.scheduled}</p>
                <p>{(job.scheduled_date as string) ?? C.notSet} {(job.scheduled_time_start as string) ?? ''}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">{C.quoted}</p>
                <p>{job.quoted_amount_cad ? `$${job.quoted_amount_cad}` : C.notSet}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">{C.final}</p>
                <p>{job.final_amount_cad ? `$${job.final_amount_cad}` : C.notSet}</p>
              </div>
            </div>
            {Boolean(job.notes) && (
              <div>
                <p className="text-gray-500 text-xs mb-1">{C.customerNotes}</p>
                <p className="text-sm">{job.notes as string}</p>
              </div>
            )}
          </div>

          {/* Admin controls */}
          <div className="bg-white rounded-xl border p-4 space-y-3">
            <h2 className="font-medium text-sm">{C.controls}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">{C.status}</label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  {JOB_STATUSES.map(s => (
                    <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">{C.fleet}</label>
                <select
                  value={fleetId}
                  onChange={e => setFleetId(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">{C.unassigned}</option>
                  {fleets.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">{C.internalNotes}</label>
              <textarea
                value={internalNotes}
                onChange={e => setInternalNotes(e.target.value)}
                rows={3}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={save}
                disabled={saving} title={saving ? 'One moment: this is still working.' : undefined}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? C.saving : C.save}
              </button>
              {status === 'completed' && (
                <button
                  onClick={createInvoice}
                  className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700"
                >
                  {C.createInvoice}
                </button>
              )}
            </div>
          </div>

          {/* Photos */}
          {photos.length > 0 && (
            <div className="bg-white rounded-xl border p-4">
              <h2 className="font-medium text-sm mb-3">{C.photos}</h2>
              <div className="grid grid-cols-3 gap-2">
                {photos.map(p => (
                  <div key={p.id} className="space-y-1">
                    <div className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                      <Image src={p.url} alt={p.photo_type} fill className="object-cover" />
                    </div>
                    <p className="text-xs text-gray-500 capitalize text-center">{p.photo_type}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Line Items */}
          {items.length > 0 && (
            <div className="bg-white rounded-xl border p-4">
              <h2 className="font-medium text-sm mb-3">{C.items}</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-1 text-xs text-gray-500">{C.itemCols.description}</th>
                    <th className="text-right py-1 text-xs text-gray-500">{C.itemCols.qty}</th>
                    <th className="text-right py-1 text-xs text-gray-500">{C.itemCols.unit}</th>
                    <th className="text-right py-1 text-xs text-gray-500">{C.itemCols.total}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map(item => (
                    <tr key={item.id}>
                      <td className="py-2">{item.description}</td>
                      <td className="py-2 text-right">{item.quantity}</td>
                      <td className="py-2 text-right">${item.unit_price_cad}</td>
                      <td className="py-2 text-right">${item.total_cad}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {/* Time entries */}
          {timeEntries.length > 0 && (
            <div className="bg-white rounded-xl border p-4">
              <h2 className="font-medium text-sm mb-3">{C.time}</h2>
              <div className="space-y-2 text-sm">
                {timeEntries.map(t => (
                  <div key={t.id} className="text-xs text-gray-600">
                    <p>{C.timeIn}: {t.clock_in ? dayClockTo(t.clock_in) : C.notSet}</p>
                    <p>{C.timeOut}: {t.clock_out ? dayClockTo(t.clock_out) : C.notSet}</p>
                    {t.duration_mins && <p>{t.duration_mins} min</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="bg-white rounded-xl border p-4 flex flex-col">
            <h2 className="font-medium text-sm mb-3">{C.messages}</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto mb-3">
              {msgList.map(m => (
                <div
                  key={m.id}
                  className={`text-sm rounded-lg p-2 ${
                    m.sender_type === 'admin' ? 'bg-blue-50' : 'bg-gray-50'
                  }`}
                >
                  <p className="text-xs text-gray-500 mb-0.5 capitalize">{m.sender_type} · {m.sender_email}</p>
                  <p>{m.message}</p>
                </div>
              ))}
              {!msgList.length && <p className="text-sm text-gray-400">{C.messagesEmpty}</p>}
            </div>
            <div className="flex gap-2">
              <input
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                placeholder={C.messagePlaceholder}
                className="flex-1 border rounded-lg px-3 py-2 text-sm"
                onKeyDown={e => e.key === 'Enter' && sendMessage()}
              />
              <button
                onClick={sendMessage}
                className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm"
              >
                {C.send}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
