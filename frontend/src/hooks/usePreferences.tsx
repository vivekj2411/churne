import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

export interface Preferences {
  reduceMotion: boolean
  disable3D: boolean
}

interface PreferencesContextValue {
  preferences: Preferences
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
  reset: () => void
}

const STORAGE_KEY = 'churne.preferences.v1'
const defaults: Preferences = { reduceMotion: false, disable3D: false }

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

function readPreferences(): Preferences {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return defaults
    const parsed = JSON.parse(stored) as Partial<Preferences>
    return {
      reduceMotion: Boolean(parsed.reduceMotion),
      disable3D: Boolean(parsed.disable3D),
    }
  } catch {
    return defaults
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(readPreferences)

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', preferences.reduceMotion)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
    } catch {
      // Storage can be unavailable in private mode; preferences still work in-session.
    }
  }, [preferences])

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      setPreference: (key, next) =>
        setPreferences((current) => ({ ...current, [key]: next })),
      reset: () => setPreferences(defaults),
    }),
    [preferences],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext)
  if (!context) throw new Error('usePreferences must be used inside PreferencesProvider')
  return context
}

export function use3DAllowed(): boolean {
  const { preferences } = usePreferences()
  return !preferences.disable3D && !preferences.reduceMotion
}
