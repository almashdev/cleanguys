'use client'

import { useState } from 'react'
import Image from 'next/image'

const SERVICES = ['window_cleaning', 'pressure_washing', 'gutter_cleaning', 'snow_removal', 'other']
const AREAS = ['Toronto', 'Mississauga', 'Brampton', 'Vaughan', 'Markham', 'Richmond Hill', 'Oakville', 'Etobicoke', 'Scarborough', 'North York']

export default function FleetAccountForm({ fleet }: { fleet: Record<string, unknown> | null }) {
  const [name, setName] = useState((fleet?.name as string) ?? '')
  const [phone, setPhone] = useState((fleet?.phone as string) ?? '')
  const [services, setServices] = useState<string[]>((fleet?.services as string[]) ?? [])
  const [areas, setAreas] = useState<string[]>((fleet?.service_areas as string[]) ?? [])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string>((fleet?.logo_url as string) ?? '')

  const toggleService = (s: string) =>
    setServices(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])

  const toggleArea = (a: string) =>
    setAreas(prev => prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a])

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  const save = async () => {
    setSaving(true)
    const formData = new FormData()
    formData.append('name', name)
    formData.append('phone', phone)
    formData.append('services', JSON.stringify(services))
    formData.append('service_areas', JSON.stringify(areas))
    if (logoFile) formData.append('logo', logoFile)

    await fetch('/api/fleet/account', { method: 'PATCH', body: formData })
    setSaved(true)
    setSaving(false)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6">
      {/* Profile */}
      <div className="bg-white rounded-xl border p-4 space-y-4">
        <h2 className="font-medium text-sm">Profile</h2>

        {/* Logo */}
        <div className="flex items-center gap-4">
          {logoPreview ? (
            <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-gray-100">
              <Image src={logoPreview} alt="Logo" fill className="object-cover" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 text-xs">
              Logo
            </div>
          )}
          <label className="cursor-pointer text-sm text-blue-600 hover:underline">
            Upload Logo
            <input type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-gray-500 block mb-1">Business Name</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Phone</label>
            <input value={phone} onChange={e => setPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Email (managed by auth)</label>
            <input value={fleet?.owner_email as string ?? ''} disabled className="w-full border rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-500" />
          </div>
        </div>
      </div>

      {/* Services */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <h2 className="font-medium text-sm">Services Offered</h2>
        <div className="flex flex-wrap gap-2">
          {SERVICES.map(s => (
            <button
              key={s}
              onClick={() => toggleService(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border capitalize ${
                services.includes(s)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
              }`}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Service Areas */}
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <h2 className="font-medium text-sm">Service Areas</h2>
        <div className="flex flex-wrap gap-2">
          {AREAS.map(a => (
            <button
              key={a}
              onClick={() => toggleArea(a)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                areas.includes(a)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={save}
        disabled={saving} title={saving ? 'One moment: this is still working.' : undefined}
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Changes'}
      </button>

      {/* Payouts (owner rule 2026-11-24: no card processor payouts; the team sends each payout by Interac e-Transfer) */}
      <div className="bg-white rounded-xl border p-4 space-y-2">
        <h2 className="font-medium text-sm">Payouts</h2>
        <p className="text-sm text-gray-600">Your earnings are sent by Interac e-Transfer to the email on this account. Nothing to set up.</p>
        <p className="text-sm text-gray-600">Plan changes are made by the CleanGuys team: reply to any of our emails to change your plan.</p>
      </div>
    </div>
  )
}
