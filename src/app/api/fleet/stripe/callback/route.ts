import { rt } from '@/lib/runtime-env'
import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.redirect(`${rt('NEXT_PUBLIC_APP_URL')}/fleet/account`)
}
