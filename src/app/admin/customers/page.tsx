import { dateTo } from '@/lib/clock'
import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminCustomersPage() {
  const supabase = createServiceClient()
  const { data: customers } = await supabase
    .from('cleanguys_customers')
    .select('*')
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Customers</h1>
      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Name</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Email</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Phone</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">City</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Type</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">Joined</th>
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
                <td className="px-4 py-3 font-medium">{c.name ?? 'Not set'}</td>
                <td className="px-4 py-3 text-gray-600">{c.email}</td>
                <td className="px-4 py-3 text-gray-600">{c.phone ?? 'Not set'}</td>
                <td className="px-4 py-3 text-gray-600">{c.city ?? 'Not set'}</td>
                <td className="px-4 py-3">
                  {c.is_commercial ? (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                      Commercial{c.company_name ? ` · ${c.company_name}` : ''}
                    </span>
                  ) : (
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">Residential</span>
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
          <div className="text-center py-12 text-gray-500 text-sm">No customers yet</div>
        )}
      </div>
    </div>
  )
}
