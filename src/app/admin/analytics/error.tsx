'use client'

import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'

export default function AnalyticsError({ retry }: { retry: () => void }) {
  return <ReservationPanel><div role="alert">
    <ReservationEmpty Icon={CircleAlert} title="Analytics unavailable" description="The selected results could not be loaded.">
      <Button onClick={retry}>Try again</Button>
    </ReservationEmpty>
  </div></ReservationPanel>
}
