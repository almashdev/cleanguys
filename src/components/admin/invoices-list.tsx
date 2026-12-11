'use client'
import { ADMIN_COPY } from '@/features/admin/copy'

import { useState } from 'react'

interface Invoice {
  id: string
  customer_email: string
  amount_cad: number
  status: string
  due_date: string | null
  paid_at: string | null
  created_at: string
  cleanguys_jobs: { job_number: string; service_type: string } | null
}

const C = ADMIN_COPY.invoices

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
  overdue: 'bg-red-100 text-red-700',
}

export default function AdminInvoicesList({ invoices }: { invoices: Invoice[] }) {
  const [list, setList] = useState(invoices)

  const markPaid = async (id: string) => {
    const res = await fetch('/api/admin/invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'paid' }),
    })
    if (res.ok) {
      const updated = await res.json()
      setList(prev => prev.map(i => i.id === id ? { ...i, ...updated } : i))
    }
  }

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.job}</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.customer}</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.amount}</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.status}</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.due}</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.actions}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {list.map(inv => (
            <tr key={inv.id} className="hover:bg-gray-50">
              <td className="px-4 py-3">
                <p className="font-medium">{inv.cleanguys_jobs?.job_number ?? C.notSet}</p>
                <p className="text-xs text-gray-500 capitalize">
                  {inv.cleanguys_jobs?.service_type?.replace(/_/g, ' ')}
                </p>
              </td>
              <td className="px-4 py-3 text-gray-600">{inv.customer_email}</td>
              <td className="px-4 py-3 font-medium">${inv.amount_cad?.toFixed(2)}</td>
              <td className="px-4 py-3">
                <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[inv.status] ?? ''}`}>
                  {inv.status}
                </span>
              </td>
              <td className="px-4 py-3 text-gray-600">{inv.due_date ?? C.notSet}</td>
              <td className="px-4 py-3">
                {inv.status !== 'paid' && (
                  <button
                    onClick={() => markPaid(inv.id)}
                    className="text-green-600 text-xs hover:underline"
                  >
                    {C.markPaid}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <div className="text-center py-12 text-gray-500 text-sm">{C.empty}</div>}
    </div>
  )
}
