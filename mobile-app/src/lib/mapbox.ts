import Mapbox from '@rnmapbox/maps'
import { env } from './env'

/**
 * Mapbox needs its token set once, before any MapView mounts — hence a module
 * whose import has the side effect, rather than a call inside a component
 * where a re-render could race the first map.
 */
Mapbox.setAccessToken(env.mapbox.token)

/**
 * Mapbox collects usage telemetry by default. Visitors here never agreed to
 * that, and the whole analytics design in schema.sql is deliberately anonymous
 * — sending device traces to a third party would undercut it.
 */
Mapbox.setTelemetryEnabled(false)

export default Mapbox
