'use client'

import { useCallback, useSyncExternalStore } from 'react'

export function useBrowserStorage(key: string) {
  const subscribe = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key) notify() }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])
  const getSnapshot = useCallback(() => {
    try { return localStorage.getItem(key) || '' } catch { return '' }
  }, [key])
  return useSyncExternalStore(subscribe, getSnapshot, () => '')
}
