import { googleConfigured, handlers } from '@/lib/customer/google'
import type { NextRequest } from 'next/server'

export function GET(request: NextRequest) {
  return googleConfigured() ? handlers.GET(request) : new Response('Google sign-in is unavailable.', { status: 503 })
}

export function POST(request: NextRequest) {
  return googleConfigured() ? handlers.POST(request) : new Response('Google sign-in is unavailable.', { status: 503 })
}
