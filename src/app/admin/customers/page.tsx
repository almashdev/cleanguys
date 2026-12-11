import { dateTo } from '@/lib/clock'
import { ADMIN_COPY } from '@/features/admin/copy'
import { adminCustomers } from '@/features/admin/legacy'

const C = ADMIN_COPY.customers

export default async function AdminCustomersPage() {
  const customers = await adminCustomers()

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{C.title}</h1>
      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.name}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.email}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.phone}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.city}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.type}</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">{C.cols.joined}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {customers?.map((c: {
              id: string
              name: string | null
              email: string
              phone: string | null
              city: string | null
              is_commercial: boolean
              company_name: string | null
              created_at: string
            }) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{c.name ?? C.notSet}</td>
                <td className="px-4 py-3 text-gray-600">{c.email}</td>
                <td className="px-4 py-3 text-gray-600">{c.phone ?? C.notSet}</td>
                <td className="px-4 py-3 text-gray-600">{c.city ?? C.notSet}</td>
                <td className="px-4 py-3">
                  {c.is_commercial ? (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                      {C.commercial}{c.company_name ? ` · ${c.company_name}` : ''}
                    </span>
                  ) : (
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{C.residential}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600 text-xs">
                  {dateTo(c.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!customers?.length && (
          <div className="text-center py-12 text-gray-500 text-sm">{C.empty}</div>
        )}
      </div>
    </div>
  )
}
