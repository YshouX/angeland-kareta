'use client'

import { Button } from '@/components/ui/button'

export default function AccountError({ retry }: { retry: () => void }) {
  return <section className="customer-panel mt-3 w-full p-4" role="alert">
    <h2>Couldn’t load your account</h2>
    <Button variant="outline" className="mt-3 gap-2 rounded-lg" onClick={retry}>Try again</Button>
  </section>
}
