import type { FacilityImage } from '@/lib/customer/facility-options'

export type Facility = { id: string; category: 'rooms' | 'cottages' | 'camping' | 'events'; name: string; day?: string; night?: string; capacity?: string; group?: string; sleep?: string; photoLabel: string; units?: string[]; recommended?: string; inclusions?: string[]; note?: string; tag?: string; description?: string; photos?: FacilityImage[]; resortAccess?: string[]; addOn?: string; bookable?: boolean };
export type ResortMap = { name: string; src: string; width: number; height: number };
export const resortMaps: Record<string, ResortMap> = {
  agos: { name: 'Pook Agos', src: 'assets/resort-maps/pook-agos.png', width: 495, height: 614 },
  balete: { name: 'Pook Balete', src: 'assets/resort-maps/pook-balete.png', width: 490, height: 591 },
  siklab: { name: 'Pook Siklab', src: 'assets/resort-maps/pook-siklab.png', width: 482, height: 615 }
};


