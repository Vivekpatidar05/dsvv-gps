/**
 * The weather over the campus, from Open-Meteo.
 *
 * Open-Meteo is free for non-commercial use with no key and no account,
 * which is what the project's free-tier rule allows. Only two facts are used:
 * the temperature, to say how much shade matters, and whether it is raining
 * now, which turns on the dry route. Nothing about the visitor is sent — the
 * request carries the campus centre, not their position.
 */

export interface Weather {
  /** °C at 2 m, or null if the service left it out. */
  temperature: number | null
  raining: boolean
  /** When this was fetched, ms since epoch. */
  fetchedAt: number
}

const TIMEOUT_MS = 10_000
/** Rain is judged on weather this recent; older is treated as unknown. */
export const WEATHER_FRESH_MS = 45 * 60_000

/**
 * WMO weather codes that mean rain is falling now: drizzle (51–57), rain
 * (61–67), rain showers (80–82) and thunderstorms (95–99).
 */
function rainingCode(code: number): boolean {
  return (
    (code >= 51 && code <= 57) ||
    (code >= 61 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  )
}

export async function fetchWeather(latitude: number, longitude: number): Promise<Weather> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}` +
    '&current=temperature_2m,precipitation,weather_code&timezone=Asia%2FKolkata'

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(url, { signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
  if (!response.ok) throw new Error(`Weather service answered ${response.status}.`)

  const payload = (await response.json()) as {
    current?: { temperature_2m?: unknown; precipitation?: unknown; weather_code?: unknown }
  }
  const current = payload.current ?? {}
  const temperature = typeof current.temperature_2m === 'number' ? current.temperature_2m : null
  const precipitation = typeof current.precipitation === 'number' ? current.precipitation : 0
  const code = typeof current.weather_code === 'number' ? current.weather_code : -1

  return {
    temperature,
    raining: precipitation >= 0.1 || rainingCode(code),
    fetchedAt: Date.now(),
  }
}

/** Whether a reading is recent enough to act on. */
export function isFresh(weather: Weather | null, now = Date.now()): weather is Weather {
  return weather !== null && now - weather.fetchedAt <= WEATHER_FRESH_MS
}
