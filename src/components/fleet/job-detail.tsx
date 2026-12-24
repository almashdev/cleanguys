'use client'
import { clockTo } from '@/lib/clock'
import { FLEET_COPY } from '@/features/site-pages/fleet'

import { useState, useRef } from 'react'
import Image from 'next/image'

interface Photo { id: string; url: string; photo_type: string; uploaded_at: string }
interface Message { id: string; sender_type: string; message: string; created_at: string }
interface TimeEntry { id: string; clock_in: string | null; clock_out: string | null; duration_mins: number | null }

const STATUS_FLOW: Record<string, { next: string; label: string; color: string }> = {
  assigned: { next: 'en_route', label: 'Mark En Route', color: 'bg-orange-500' },
  en_route: { next: 'in_progress', label: 'Mark Started', color: 'bg-green-600' },
  in_progress: { next: 'completed', label: 'Mark Completed', color: 'bg-emerald-600' },
}

export default function FleetJobDetail({
  job,
  photos,
  messages,
  timeEntries,
}: {
  job: Record<string, unknown>
  photos: Photo[]
  messages: Message[]
  timeEntries: TimeEntry[]
}) {
  const [status, setStatus] = useState(job.status as string)
  const [photoList, setPhotoList] = useState(photos)
  const [msgList, setMsgList] = useState(messages)
  const [timeList, setTimeList] = useState(timeEntries)
  const [newMessage, setNewMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [problem, setProblem] = useState('')
  // an answer that is not OK says why (the same words the server uses), so a button never does nothing
  const refused = async (res: Response) => setProblem(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'That did not work. Try again.')
  const [advancing, setAdvancing] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const addr = job.service_address as Record<string, string>
  const next = STATUS_FLOW[status]

  const advanceStatus = async () => {
    if (!next) return
    setAdvancing(true)
    setProblem('')

    // Capture GPS for clock-in/clock-out
    let gps: { lat: number; lng: number } | null = null
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
      )
      gps = { lat: pos.coords.latitude, lng: pos.coords.longitude }
    } catch { /* GPS optional */ }

    const res = await fetch(`/api/fleet/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next.next, gps }),
    })
    if (res.ok) {
      const data = await res.json()
      setStatus(data.job.status)
      if (data.timeEntry) setTimeList(prev => [...prev.filter(t => t.id !== data.timeEntry.id), data.timeEntry])
    } else await refused(res)
    setAdvancing(false)
  }

  const uploadPhoto = async (file: File, photoType: string) => {
    setUploading(true)
    setProblem('')
    const formData = new FormData()
    formData.append('file', file)
    formData.append('job_id', job.id as string)
    formData.append('photo_type', photoType)

    const res = await fetch('/api/fleet/photos', { method: 'POST', body: formData })
    if (res.ok) {
      const { photo } = await res.json()
      setPhotoList(prev => [...prev, photo])
    } else await refused(res)
    setUploading(false)
  }

  const sendMessage = async () => {
    if (!newMessage.trim()) return
    const res = await fetch('/api/fleet/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: job.id, message: newMessage }),
    })
    if (res.ok) {
      const { message } = await res.json()
      setMsgList(prev => [...prev, message])
      setNewMessage('')
    } else await refused(res)
  }

  const beforePhotos = photoList.filter(p => p.photo_type === 'before')
  const afterPhotos = photoList.filter(p => p.photo_type === 'after')
  const progressPhotos = photoList.filter(p => p.photo_type === 'in_progress')

  const canAdvance = () => {
    if (status === 'en_route' && beforePhotos.length === 0) return false
    if (status === 'in_progress' && afterPhotos.length === 0) return false
    return true
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{job.job_number as string ?? (job.id as string).slice(0, 8)}</h1>
        <span className="text-sm bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full capitalize">
          {status.replace(/_/g, ' ')}
        </span>
      </div>

      {problem && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-3">{problem}</p>}

      {/* Job info */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <h2 className="font-medium text-sm">Job Details</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-gray-500">Service</p>
            <p className="capitalize">{(job.service_type as string).replace(/_/g, ' ')}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Date</p>
            <p>{(job.scheduled_date as string) ?? 'Not set'} {(job.scheduled_time_start as string) ?? ''}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-gray-500">Address</p>
            <p>{addr?.line1}{addr?.unit ? ` Unit ${addr.unit}` : ''}, {addr?.city}, {addr?.province} {addr?.postal_code}</p>
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(`${addr?.line1}, ${addr?.city}`)}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-blue-600 hover:underline"
            >
              Open in Maps →
            </a>
          </div>
          {Boolean(job.notes) && (
            <div className="col-span-2">
              <p className="text-xs text-gray-500">Notes</p>
              <p>{job.notes as string}</p>
            </div>
          )}
        </div>
      </div>

      {/* Status action */}
      {next && (
        <div className="bg-white rounded-xl border p-4 space-y-3">
          <h2 className="font-medium text-sm">Actions</h2>
          {status === 'en_route' && beforePhotos.length === 0 && (
            <p className="text-xs text-amber-600">{FLEET_COPY.beforeFirst}</p>
          )}
          {status === 'in_progress' && afterPhotos.length === 0 && (
            <p className="text-xs text-amber-600">{FLEET_COPY.afterFirst}</p>
          )}
          <button
            onClick={advanceStatus}
            disabled={advancing || !canAdvance()} title={advancing ? 'One moment: this is still working.' : !canAdvance() ? (status === 'en_route' ? 'Upload a before photo first.' : 'Upload an after photo first.') : undefined}
            className={`w-full text-white rounded-lg py-3 text-sm font-medium disabled:opacity-40 ${next.color}`}
          >
            {advancing ? 'Updating...' : next.label}
          </button>
        </div>
      )}

      {/* Photos */}
      <div className="bg-white rounded-xl border p-4 space-y-4">
        <h2 className="font-medium text-sm">Photos</h2>

        {(['before', 'in_progress', 'after'] as const).map(type => {
          const list = type === 'before' ? beforePhotos : type === 'after' ? afterPhotos : progressPhotos
          return (
            <div key={type}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-gray-500 capitalize">{type.replace('_', ' ')} ({list.length})</p>
                {type !== 'in_progress' && <label className="cursor-pointer text-xs text-blue-600 hover:underline">
                  + Add
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0]
                      if (file) uploadPhoto(file, type)
                      e.target.value = ''
                    }}
                  />
                </label>}
              </div>
              {list.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {list.map(p => (
                    <div key={p.id} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                      <Image src={p.url} alt={p.photo_type} fill className="object-cover" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {uploading && <p className="text-xs text-gray-500">Uploading...</p>}
      </div>

      {/* Time entries */}
      {timeList.length > 0 && (
        <div className="bg-white rounded-xl border p-4">
          <h2 className="font-medium text-sm mb-3">Time Tracking</h2>
          <div className="space-y-2">
            {timeList.map(t => (
              <div key={t.id} className="text-sm flex items-center justify-between">
                <div>
                  <p className="text-xs text-gray-500">Clock in: {t.clock_in ? clockTo(t.clock_in) : 'Not set'}</p>
                  <p className="text-xs text-gray-500">Clock out: {t.clock_out ? clockTo(t.clock_out) : 'Active'}</p>
                </div>
                {t.duration_mins && (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                    {t.duration_mins} min
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="bg-white rounded-xl border p-4">
        <h2 className="font-medium text-sm mb-3">Messages</h2>
        <div className="space-y-2 max-h-64 overflow-y-auto mb-3">
          {msgList.map(m => (
            <div
              key={m.id}
              className={`text-sm rounded-lg p-2 ${m.sender_type === 'fleet' ? 'bg-blue-50 ml-4' : 'bg-gray-50 mr-4'}`}
            >
              <p className="text-xs text-gray-500 mb-0.5 capitalize">{m.sender_type}</p>
              <p>{m.message}</p>
            </div>
          ))}
          {!msgList.length && <p className="text-sm text-gray-400">{FLEET_COPY.noMessages}</p>}
        </div>
        <div className="flex gap-2">
          <input
            value={newMessage}
            onChange={e => setNewMessage(e.target.value)}
            placeholder={FLEET_COPY.messagePlaceholder}
            className="flex-1 border rounded-lg px-3 py-2 text-sm"
            onKeyDown={e => e.key === 'Enter' && sendMessage()}
          />
          <button onClick={sendMessage} className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm">
            Send
          </button>
        </div>
      </div>
    </div>
  )
}
