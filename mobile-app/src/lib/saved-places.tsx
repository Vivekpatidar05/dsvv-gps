import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Place } from './places'

const KEY = 'dsvv-gps.saved-places.v1'
export const placeKey = (place: Pick<Place, 'id' | 'kind'>) => `${place.kind}:${place.id}`

interface SavedPlaces {
  places: Place[]
  ready: boolean
  loadFailed: boolean
  toggle: (place: Place) => Promise<void>
}

const SavedContext = createContext<SavedPlaces | null>(null)

function isPlace(value: unknown): value is Place {
  if (!value || typeof value !== 'object') return false
  const place = value as Partial<Place>
  return (
    typeof place.id === 'string' &&
    typeof place.name === 'string' &&
    (place.kind === 'building' || place.kind === 'spot') &&
    typeof place.slug === 'string' &&
    typeof place.latitude === 'number' &&
    typeof place.longitude === 'number'
  )
}

/** Keep a small snapshot so bookmarks remain useful without a connection. */
export function SavedPlacesProvider({ children }: { children: ReactNode }) {
  const [places, setPlaces] = useState<Place[]>([])
  const [ready, setReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const current = useRef<Place[]>([])
  const queue = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : []
        if (!Array.isArray(parsed)) throw new Error('Invalid saved places')
        if (cancelled) return
        current.current = parsed.filter(isPlace)
        setPlaces(current.current)
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const toggle = useCallback(
    (place: Place) => {
      if (!ready) return Promise.reject(new Error('Saved places are not ready'))
      // Serialise writes so two quick taps never discard one another's changes.
      const operation = queue.current.then(async () => {
        const key = placeKey(place)
        const exists = current.current.some((item) => placeKey(item) === key)
        const next = exists
          ? current.current.filter((item) => placeKey(item) !== key)
          : [place, ...current.current]
        await AsyncStorage.setItem(KEY, JSON.stringify(next))
        current.current = next
        setPlaces(next)
      })
      queue.current = operation.catch(() => undefined)
      return operation
    },
    [ready],
  )

  const value = useMemo(
    () => ({ places, ready, loadFailed, toggle }),
    [places, ready, loadFailed, toggle],
  )
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>
}

export function useSavedPlaces() {
  const context = useContext(SavedContext)
  if (!context) throw new Error('SavedPlacesProvider is missing')
  return context
}
