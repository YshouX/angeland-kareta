'use client'

import { CircleAlert } from 'lucide-react'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'
import { Button } from '@/components/ui/button'

export default function AuditError({ retry }: { retry: () => void }) {
  return <ReservationPanel><div role="alert">
    <ReservationEmpty Icon={CircleAlert} title="Audit Log unavailable" description="The activity records could not be loaded. Try again.">
      <Button onClick={retry}>Try again</Button>
    </ReservationEmpty>
  </div></ReservationPanel>
}
