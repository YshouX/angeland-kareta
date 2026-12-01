'use client'

import { createContext, type RefObject } from 'react'

export const AdminNavigationGuard = createContext<RefObject<((href: string) => boolean) | null> | null>(null)
