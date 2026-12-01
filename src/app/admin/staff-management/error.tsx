'use client'

import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'

export default function StaffError({ retry }: { retry: () => void }) {
  return <ReservationPanel><div role="alert">
    <ReservationEmpty Icon={CircleAlert} title="Staff Management unavailable" description="Staff records could not be loaded.">
      <Button onClick={retry}>Try again</Button>
    </ReservationEmpty>
  </div></ReservationPanel>
}
