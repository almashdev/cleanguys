'use client'

import { useState } from 'react'

interface Quote {
  id: string
  customer_email: string
  customer_name: string
  service_type: string
  status: string
  quoted_amount_cad: number | null
  preferred_date: string | null
  notes: string | null
  created_at: string
}

export default function AdminQuotesList({ quotes }: { quotes: Quote[] }) {
  const [list, setList] = useState(quotes)
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [sending, setSending] = useState(false)

  const sendQuote = async (id: string) => {
    setSending(true)
    const res = await fetch('/api/admin/quotes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, quoted_amount_cad: parseFloat(amount), valid_until: validUntil }),
    })
    if (res.ok) {
      const updated = await res.json()
      setList(prev => prev.map(q => q.id === id ? updated : q))
      setEditing(null)
    }
    setSending(false)
  }

  const convertToJob = async (quote: Quote) => {
    await fetch('/api/admin/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_email: quote.customer_email,
        service_type: quote.service_type,
        service_address: {},
        notes: quote.notes,
        quoted_amount_cad: quote.quoted_amount_cad,
        status: 'quoted',
        scheduled_date: quote.preferred_date,
      }),
    })
    window.location.assign('/admin/jobs')
  }

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Customer</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Service</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Preferred Date</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Status</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Amount</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {list.map(q => (
            <tr key={q.id}>
              <td className="px-4 py-3">
                <p className="font-medium">{q.customer_name ?? 'Not set'}</p>
                <p className="text-xs text-gray-500">{q.customer_email}</p>
              </td>
              <td className="px-4 py-3 capitalize">{q.service_type?.replace(/_/g, ' ')}</td>
              <td className="px-4 py-3 text-gray-600">{q.preferred_date ?? 'Not set'}</td>
              <td className="px-4 py-3">
                <span className="capitalize text-xs bg-gray-100 px-2 py-0.5 rounded-full">{q.status}</span>
              </td>
              <td className="px-4 py-3">{q.quoted_amount_cad ? `$${q.quoted_amount_cad}` : 'Not set'}</td>
              <td className="px-4 py-3">
                {editing === q.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder="Amount"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      className="border rounded px-2 py-1 text-xs w-24"
                    />
                    <input
                      type="date"
                      value={validUntil}
                      onChange={e => setValidUntil(e.target.value)}
                      className="border rounded px-2 py-1 text-xs"
                    />
                    <button
                      onClick={() => sendQuote(q.id)}
                      disabled={sending}
                      className="bg-blue-600 text-white px-2 py-1 rounded text-xs"
                    >
                      Send
                    </button>
                    <button onClick={() => setEditing(null)} className="text-gray-500 text-xs">Cancel</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    {q.status === 'pending' && (
                      <button
                        onClick={() => setEditing(q.id)}
                        className="text-blue-600 text-xs hover:underline"
                      >
                        Send Quote
                      </button>
                    )}
                    {q.status === 'accepted' && (
                      <button
                        onClick={() => convertToJob(q)}
                        className="text-green-600 text-xs hover:underline"
                      >
                        Convert to Job
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <div className="text-center py-12 text-gray-500 text-sm">No quotes</div>}
    </div>
  )
}
