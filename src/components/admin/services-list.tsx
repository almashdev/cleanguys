'use client'
import { ADMIN_COPY, SERVICE_UNITS } from '@/features/admin/copy'

import { useState } from 'react'

interface Service {
  id: string
  name: string
  description: string | null
  category: string | null
  base_price_cad: number | null
  unit: string | null
  active: boolean
}

const UNITS = SERVICE_UNITS
const C = ADMIN_COPY.services

export default function AdminServicesList({ services }: { services: Service[] }) {
  const [list, setList] = useState(services)
  const [editing, setEditing] = useState<Service | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [newService, setNewService] = useState({ name: '', description: '', base_price_cad: '', unit: 'per_visit', active: true })

  const saveEdit = async () => {
    if (!editing) return
    const res = await fetch('/api/admin/services', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    })
    if (res.ok) {
      const updated = await res.json()
      setList(prev => prev.map(s => s.id === updated.id ? updated : s))
      setEditing(null)
    }
  }

  const createService = async () => {
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newService,
        base_price_cad: newService.base_price_cad ? parseFloat(newService.base_price_cad) : null,
      }),
    })
    if (res.ok) {
      const created = await res.json()
      setList(prev => [...prev, created])
      setShowNew(false)
      setNewService({ name: '', description: '', base_price_cad: '', unit: 'per_visit', active: true })
    }
  }

  return (
    <div className="space-y-4">
      <button
        onClick={() => setShowNew(true)}
        className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
      >
        {C.add}
      </button>

      {showNew && (
        <div className="bg-white rounded-xl border p-4 space-y-3">
          <h3 className="font-medium text-sm">{C.newTitle}</h3>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder={C.name} value={newService.name} onChange={e => setNewService(p => ({ ...p, name: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
            <input placeholder={C.basePrice} type="number" value={newService.base_price_cad} onChange={e => setNewService(p => ({ ...p, base_price_cad: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
            <select value={newService.unit} onChange={e => setNewService(p => ({ ...p, unit: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm">
              {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
            <input placeholder={C.description} value={newService.description} onChange={e => setNewService(p => ({ ...p, description: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button onClick={createService} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">{C.save}</button>
            <button onClick={() => setShowNew(false)} className="text-gray-500 text-sm">{C.cancel}</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.name}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.price}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.unit}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.active}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map(s => (
              <tr key={s.id}>
                {editing?.id === s.id ? (
                  <>
                    <td className="px-4 py-2">
                      <input value={editing.name} onChange={e => setEditing(p => p ? { ...p, name: e.target.value } : p)} className="border rounded px-2 py-1 text-sm w-full" />
                    </td>
                    <td className="px-4 py-2">
                      <input type="number" value={editing.base_price_cad ?? ''} onChange={e => setEditing(p => p ? { ...p, base_price_cad: parseFloat(e.target.value) } : p)} className="border rounded px-2 py-1 text-sm w-24" />
                    </td>
                    <td className="px-4 py-2">
                      <select value={editing.unit ?? ''} onChange={e => setEditing(p => p ? { ...p, unit: e.target.value } : p)} className="border rounded px-2 py-1 text-sm">
                        {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <input type="checkbox" role="switch" className="switch" checked={editing.active} onChange={e => setEditing(p => p ? { ...p, active: e.target.checked } : p)} />
                    </td>
                    <td className="px-4 py-2 flex gap-2">
                      <button onClick={saveEdit} className="text-blue-600 text-xs">{C.save}</button>
                      <button onClick={() => setEditing(null)} className="text-gray-500 text-xs">{C.cancel}</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3 font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-gray-600">{s.base_price_cad ? `$${s.base_price_cad}` : C.notSet}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">{s.unit}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${s.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {s.active ? C.active : C.inactive}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => setEditing(s)} className="text-blue-600 text-xs hover:underline">{C.edit}</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
