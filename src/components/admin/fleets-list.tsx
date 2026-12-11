'use client'
import { ADMIN_COPY } from '@/features/admin/copy'

import { useState } from 'react'
import { ActionForm } from '@/features/staff/ActionForm'
import { decideApplication } from '@/server/actions/subs-staff'

interface Fleet {
  id: string
  name: string
  owner_email: string
  phone: string | null
  plan: string
  status: string
  platform_fee_pct: number
  rating: number | null
  review_count: number
  stripe_account_id: string | null
  created_at: string
}

interface Application {
  id: string
  business_name: string
  contact_email: string
  contact_phone: string | null
  services_offered: string[] | null
  service_areas: string[] | null
  years_experience: number | null
  created_at: string
}

export default function AdminFleetsList({
  fleets,
  applications,
}: {
  fleets: Fleet[]
  applications: Application[]
}) {
  const [fleetList, setFleetList] = useState(fleets)
  const [tab, setTab] = useState<'fleets' | 'applications'>('fleets')
  const [editFee, setEditFee] = useState<{ id: string; fee: string } | null>(null)

  const updateFleet = async (id: string, payload: object) => {
    const res = await fetch('/api/admin/fleets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...payload }),
    })
    if (res.ok) {
      const updated = await res.json()
      setFleetList(prev => prev.map(f => f.id === id ? updated : f))
    }
  }

  const C = ADMIN_COPY.fleets
  const STATUS_COLORS: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-700',
    suspended: 'bg-red-100 text-red-700',
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['fleets', 'applications'].map(t => (
          <button
            key={t}
            onClick={() => setTab(t as 'fleets' | 'applications')}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize ${
              tab === t ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t} {t === 'applications' && applications.length > 0 && `(${applications.length})`}
          </button>
        ))}
      </div>

      {tab === 'fleets' && (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.fleet}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.plan}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.status}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.fee}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.rating}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.payout}</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {fleetList.map(f => (
                <tr key={f.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{f.name}</p>
                    <p className="text-xs text-gray-500">{f.owner_email}</p>
                  </td>
                  <td className="px-4 py-3 capitalize">{f.plan}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[f.status] ?? ''}`}>
                      {f.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {editFee?.id === f.id ? (
                      <div className="flex gap-1">
                        <input
                          type="number"
                          value={editFee.fee}
                          onChange={e => setEditFee({ id: f.id, fee: e.target.value })}
                          className="border rounded px-2 py-1 text-xs w-16"
                        />
                        <button
                          onClick={() => {
                            updateFleet(f.id, { platform_fee_pct: parseInt(editFee.fee) })
                            setEditFee(null)
                          }}
                          className="text-blue-600 text-xs"
                        >
                          {C.save}
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setEditFee({ id: f.id, fee: String(f.platform_fee_pct) })}
                        className="hover:underline"
                      >
                        {f.platform_fee_pct}%
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {f.rating ? `${f.rating} (${f.review_count})` : C.notSet}
                  </td>
                  <td className="px-4 py-3">
                    {f.stripe_account_id ? (
                      <span className="text-xs text-green-600">{C.connected}</span>
                    ) : (
                      <span className="text-xs text-gray-400">{C.notSet}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {f.status !== 'active' && (
                        <button
                          onClick={() => updateFleet(f.id, { status: 'active' })}
                          className="text-green-600 text-xs hover:underline"
                        >
                          {C.approve}
                        </button>
                      )}
                      {f.status !== 'suspended' && (
                        <button
                          onClick={() => updateFleet(f.id, { status: 'suspended' })}
                          className="text-red-600 text-xs hover:underline"
                        >
                          {C.suspend}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!fleetList.length && <div className="text-center py-12 text-gray-500 text-sm">{C.empty}</div>}
        </div>
      )}

      {tab === 'applications' && (
        <div className="space-y-3">
          {applications.map(a => (
            <div key={a.id} className="bg-white rounded-xl border p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium">{a.business_name}</p>
                  <p className="text-sm text-gray-500">{a.contact_email} · {a.contact_phone}</p>
                  {a.services_offered?.length ? (
                    <p className="text-xs text-gray-500 mt-1">{C.services}: {a.services_offered.join(', ')}</p>
                  ) : null}
                  {a.service_areas?.length ? (
                    <p className="text-xs text-gray-500">{C.areas}: {a.service_areas.join(', ')}</p>
                  ) : null}
                  <p className="text-xs text-gray-500">
                    {a.years_experience ?? 0} {C.experience}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-3">
                <ActionForm action={decideApplication} label={C.approveApplication} hidden={{ id: a.id, decision: 'approve' }} />
                <ActionForm action={decideApplication} label={C.decline} tone="quiet" hidden={{ id: a.id, decision: 'decline' }}>
                  <label className="text-sm font-semibold">{C.reason}<input name="reason" maxLength={500} className="mt-1 block w-80 max-w-full rounded-md border border-border px-3 py-2 text-sm font-normal" /></label>
                </ActionForm>
              </div>
            </div>
          ))}
          {!applications.length && <p className="text-sm text-gray-500">{C.applicationsEmpty}</p>}
        </div>
      )}
    </div>
  )
}
