'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeepForm, forgetKept } from '@almash/kit/forms/keep'

const SERVICE_TYPES = [
  { value: 'window-cleaning', label: 'Window Cleaning' },
  { value: 'gutter-cleaning', label: 'Gutter Cleaning' },
  { value: 'pressure-washing', label: 'Pressure Washing' },
  { value: 'driveway-sealing', label: 'Driveway Sealing' },
  { value: 'landscaping', label: 'Landscaping' },
  { value: 'leaf-cleanup', label: 'Leaf Cleanup' },
  { value: 'spring-cleanup', label: 'Spring Cleanup' },
  { value: 'snow-removal', label: 'Snow Removal' },
  { value: 'junk-removal', label: 'Junk Removal' },
]

interface Customer {
  name: string | null
  address: string | null
  city: string | null
}

export default function JobRequestForm({
  userEmail,
  customer,
}: {
  userEmail: string
  customer: Customer | null
}) {
  const router = useRouter()
  const [serviceType, setServiceType] = useState('')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [city, setCity] = useState(customer?.city ?? '')
  const [preferredDate, setPreferredDate] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!serviceType || !address) {
      setError('Please fill in service type and address.')
      return
    }
    setSubmitting(true)
    setError('')

    const res = await fetch('/api/customer/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_type: serviceType,
        service_address: { line1: address, city, province: 'ON', postal_code: '' },
        preferred_date: preferredDate || null,
        notes,
      }),
    })

    if (res.ok) {
      forgetKept('job-request')
      router.push('/account?requested=true')
    } else {
      const data = await res.json()
      setError(data.error ?? 'Something went wrong')
    }
    setSubmitting(false)
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl border p-6 space-y-5">
      <KeepForm name="job-request" />
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Service Type</label>
        <select
          name="service_type"
          value={serviceType}
          onChange={e => setServiceType(e.target.value)}
          required
          className="w-full border rounded-lg px-3 py-2 text-sm"
        >
          <option value="">Select a service...</option>
          {SERVICE_TYPES.map(s => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Service Address</label>
        <input
          name="address"
          value={address}
          onChange={e => setAddress(e.target.value)}
          required
          placeholder="123 Main St"
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
        <input
          name="city"
          value={city}
          onChange={e => setCity(e.target.value)}
          placeholder="Toronto"
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Preferred Date (optional)</label>
        <input
          type="date"
          name="preferred_date"
          value={preferredDate}
          onChange={e => setPreferredDate(e.target.value)}
          min={new Date().toISOString().split('T')[0]}
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
        <textarea
          name="notes"
          value={notes}
          onChange={e => setNotes(e.target.value)}
          rows={3}
          data-guide="client-request-notes"
          placeholder="Any specific instructions or details..."
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting} title={submitting ? 'One moment: this is still working.' : undefined}
        data-guide="client-request-send"
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {submitting ? 'Submitting...' : 'Submit Request'}
      </button>
    </form>
  )
}
