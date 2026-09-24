/**
 * TypeScript mirror of supabase/schema.sql.
 *
 * COPY. The identical file lives at admin-dashboard/src/types/database.ts.
 * The two apps are separate npm projects with no shared package, so this is
 * duplicated rather than imported. If you change one, change the other and
 * schema.sql in the same commit — a drift here is a runtime bug in whichever
 * app was not updated.
 *
 * This is handed to `createClient<Database>()` in src/lib/supabase.ts, which
 * makes every query type-checked end to end: `supabase.from('buildings')`
 * knows its own columns, and a typo in a column name is a compile error.
 *
 * If you change schema.sql, change this file in the same commit.
 */

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * What an INSERT needs: the NOT NULL columns that have no database default are
 * required, everything else (nullable columns, columns with defaults, and
 * database-generated columns like id/created_at) is optional.
 */
type Insertable<Row, RequiredKeys extends keyof Row> = Pick<Row, RequiredKeys> &
  Partial<Omit<Row, RequiredKeys>>

/** An UPDATE may touch any subset of columns. */
type Updatable<Row> = Partial<Row>

/**
 * Postgres `timestamptz` and `time` both arrive over the wire as strings.
 *   Timestamp -> '2026-08-10T14:23:05.123456+00:00'
 *   TimeOfDay -> '09:30:00'
 */
type Timestamp = string
type TimeOfDay = string

// -----------------------------------------------------------------------------
// Category unions
//
// These columns are plain `text` in Postgres — the union is enforced by the
// admin dashboard, not by the database, so a category can be added later
// without a migration.
// -----------------------------------------------------------------------------

export const BUILDING_CATEGORIES = [
  'academic',
  'hostel',
  'temple',
  'admin',
  'sports',
  'facility',
] as const
export type BuildingCategory = (typeof BUILDING_CATEGORIES)[number]

export const TOURIST_CATEGORIES = ['temple', 'heritage', 'garden', 'research'] as const
export type TouristCategory = (typeof TOURIST_CATEGORIES)[number]

/**
 * What a help point is. Gates, desks, security and medical are the places and
 * people to go to; the rest are the essentials that sit outside any building
 * (inside one, they are ticked in `buildings.facilities` instead).
 */
export const HELP_POINT_KINDS = [
  'gate',
  'help_desk',
  'security',
  'medical',
  'drinking_water',
  'toilets',
  'parking',
  'atm',
] as const
export type HelpPointKind = (typeof HELP_POINT_KINDS)[number]

/**
 * What can be marked on a floor plan. Stairs, lifts and ramps join floors;
 * an entrance joins the building to the campus paths; everything else is
 * somewhere a visitor may be heading.
 */
export const INDOOR_PLACE_KINDS = [
  'room',
  'office',
  'lab',
  'classroom',
  'hall',
  'library',
  'toilet',
  'water',
  'entrance',
  'stairs',
  'lift',
  'ramp',
] as const
export type IndoorPlaceKind = (typeof INDOOR_PLACE_KINDS)[number]

/** Which table a place event's place_id points into. */
export const PLACE_KINDS = ['building', 'spot', 'photo'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export const PLACE_EVENT_KINDS = ['view', 'arrive', 'dwell'] as const
export type PlaceEventKind = (typeof PLACE_EVENT_KINDS)[number]

export const WAYFINDING_EVENT_KINDS = ['junction', 'reroute', 'help'] as const
export type WayfindingEventKind = (typeof WAYFINDING_EVENT_KINDS)[number]

// -----------------------------------------------------------------------------
// Row shapes — one per table, columns in schema order
//
// Columns marked "0007" are optional because they are absent from every row
// until migration 0007 has been run by hand; a reader must treat undefined as
// empty rather than assume the migration has happened.
// -----------------------------------------------------------------------------

export type BuildingRow = {
  id: string
  /** Used in the QR deep link: dsvvgps://building/{slug} */
  slug: string
  name: string
  /** Hindi name, shown when Hindi is chosen. */
  name_hi: string | null
  category: BuildingCategory
  /** One line shown on the map card. */
  short_desc: string | null
  short_desc_hi: string | null
  /** Full text, spoken by the audio guide. */
  description: string | null
  description_hi: string | null
  latitude: number
  longitude: number
  floor_count: number | null
  capacity: string | null
  capacity_hi: string | null
  opens_at: TimeOfDay | null
  closes_at: TimeOfDay | null
  contact: string | null
  email: string | null
  website_url: string | null
  /** Head, warden or in-charge. */
  in_charge: string | null
  in_charge_hi: string | null
  /** Departments housed here, as free text. */
  departments: string[]
  /** Paired with `departments` by position; short lists fall back. */
  departments_hi: string[]
  /** Amenity keys — see FACILITIES in lib/building-details. */
  facilities: string[]
  /** How a visitor finds it when the map is not enough. */
  landmark: string | null
  landmark_hi: string | null
  nearest_gate: string | null
  nearest_gate_hi: string | null
  /** open | permission | residents */
  entry_rule: string | null
  /** Weekday keys: sun mon tue wed thu fri sat */
  closed_on: string[]
  /**
   * [{ floor, use }] as jsonb.
   *
   * Deliberately `unknown`: it is hand-edited through a form whose shape has
   * changed once already, so every reader must go through parseFloorGuide and
   * decide what to do with a malformed row rather than trusting the cast.
   */
  floor_guide: unknown
  established_year: number | null
  /** Also matched by search, so 'Arvind Hostel' finds 'Arvind Bhawan Hostel'. */
  alt_names: string[]
  /** Supabase Storage public URLs. */
  photos: string[]
  cover_photo: string | null
  video_url: string | null
  /** 360 image for the virtual tour. */
  panorama_url: string | null
  /** A wheelchair accessible route exists. */
  is_accessible: boolean
  /**
   * 0007. Footprint ring of [lng, lat] pairs, first point not repeated.
   * Validate before use — see parseOutline.
   */
  outline?: unknown
  /** 0007. Measured height; when empty, 3.5 m a floor is assumed. */
  height_metres?: number | null
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

export type TouristSpotRow = {
  id: string
  /** Used in the QR deep link: dsvvgps://spot/{slug} */
  slug: string
  name: string
  name_hi: string | null
  category: TouristCategory
  short_desc: string | null
  short_desc_hi: string | null
  description: string | null
  description_hi: string | null
  spiritual_significance: string | null
  spiritual_significance_hi: string | null
  historical_period: string | null
  historical_period_hi: string | null
  best_visit_time: string | null
  best_visit_time_hi: string | null
  dress_code: string | null
  dress_code_hi: string | null
  photography_allowed: boolean
  latitude: number
  longitude: number
  photos: string[]
  cover_photo: string | null
  panorama_url: string | null
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

export type PhotoSpotRow = {
  id: string
  name: string
  name_hi: string | null
  description: string | null
  description_hi: string | null
  /** e.g. 'Golden hour', 'Sunrise'. */
  best_time: string | null
  best_time_hi: string | null
  latitude: number
  longitude: number
  sample_photos: string[]
  /** 0007. Compass direction the camera points, 0 = north, clockwise. */
  facing_degrees?: number | null
  is_active: boolean
  created_at: Timestamp
}

export type VisitorCheckinRow = {
  id: string
  gate: string
  checked_in_at: Timestamp
}

export type BuildingViewRow = {
  id: string
  building_id: string | null
  viewed_at: Timestamp
}

/** One row per building, with how many times it has been viewed. */
export type BuildingViewCountRow = {
  building_id: string
  name: string
  category: BuildingCategory
  is_active: boolean
  view_count: number
}


/** A drawn or walked path segment. [longitude, latitude] pairs. */
export type PathPoints = [number, number][]

export type CampusPathRow = {
  id: string
  name: string | null
  points: PathPoints
  /** Step-free: no stairs or kerbs, so a wheelchair route may use it. */
  is_accessible: boolean
  /** Lit after dark. */
  is_lit: boolean
  /** paved | unpaved | steps */
  surface: string | null
  /** 0007. Roofed: keeps off sun and rain. */
  is_covered?: boolean
  /** 0007. Shaded by trees for most of the day. */
  is_tree_lined?: boolean
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

/** A raw GPS trace awaiting review — see schema.sql section 7. */
export type PathRecordingRow = {
  id: string
  label: string | null
  points: PathPoints
  distance_metres: number | null
  recorded_at: Timestamp
}

/** Somewhere to go or someone to call for help — see schema.sql section 8. */
export type HelpPointRow = {
  id: string
  kind: HelpPointKind
  name: string
  name_hi: string | null
  /** Dialled exactly as written: digits, spaces, '+' and '-' only. */
  phone: string | null
  /** Free text — 'Open 24 hours', '9 am – 5 pm'. */
  hours: string | null
  hours_hi: string | null
  /** How to find it — 'Left of the main gate'. */
  note: string | null
  note_hi: string | null
  /** Both set or both null: a point may be only a phone number. */
  latitude: number | null
  longitude: number | null
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

/** A floor plan image pinned to the map — see schema.sql section 9. */
export type FloorPlanRow = {
  id: string
  building_id: string
  /** 0 is the ground floor, -1 a basement. */
  floor: number
  image_url: string
  /**
   * [[lng, lat] top-left, top-right, bottom-right, bottom-left], or null
   * until the plan has been lined up on the map.
   */
  corners: PathPoints | null
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

/** A corridor on one floor, drawn like a campus path. */
export type IndoorPathRow = {
  id: string
  building_id: string
  floor: number
  points: PathPoints
  is_accessible: boolean
  created_at: Timestamp
}

/** A room, entrance, staircase or lift on a floor plan. */
export type IndoorPlaceRow = {
  id: string
  building_id: string
  kind: IndoorPlaceKind
  name: string | null
  name_hi: string | null
  floor: number
  /** Stairs, lifts and ramps serve every floor from `floor` to this. */
  top_floor: number | null
  latitude: number
  longitude: number
  is_accessible: boolean
  is_active: boolean
  created_at: Timestamp
  updated_at: Timestamp
}

/** Anonymous: someone opened, reached or stayed at a place — section 10. */
export type PlaceEventRow = {
  id: string
  /** Random per visit, replaced after three idle hours. Not a person. */
  visit_id: string
  place_id: string
  place_kind: PlaceKind
  kind: PlaceEventKind
  /** Minutes stayed, for 'dwell' only. */
  minutes: number | null
  happened_at: Timestamp
}

/** Anonymous: a junction passed, a reroute, a Help screen opened — section 11. */
export type WayfindingEventRow = {
  id: string
  kind: WayfindingEventKind
  latitude: number
  longitude: number
  /** For 'junction' only: whether the walker took the right branch. */
  correct: boolean | null
  destination_id: string | null
  happened_at: Timestamp
}

/** A sign put up at a junction, so its effect can be measured. */
export type JunctionSignRow = {
  id: string
  latitude: number
  longitude: number
  /** 'YYYY-MM-DD' */
  installed_on: string
  note: string | null
  created_at: Timestamp
}

/** The shape of an opt-in shared walk, ends trimmed — section 12. */
export type WalkTraceRow = {
  id: string
  points: PathPoints
  distance_metres: number | null
  recorded_at: Timestamp
}

/** A mapped path used by a guided walk. */
export type PathWalkRow = {
  id: string
  path_id: string
  walked_at: Timestamp
}

/** A suggested path an admin turned down. */
export type PathSuggestionDismissalRow = {
  id: string
  points: PathPoints
  dismissed_at: Timestamp
}

// -----------------------------------------------------------------------------
// The Database type consumed by @supabase/supabase-js
// -----------------------------------------------------------------------------

export type Database = {
  public: {
    Tables: {
      buildings: {
        Row: BuildingRow
        Insert: Insertable<
          BuildingRow,
          'slug' | 'name' | 'category' | 'latitude' | 'longitude'
        >
        Update: Updatable<BuildingRow>
        Relationships: []
      }
      tourist_spots: {
        Row: TouristSpotRow
        Insert: Insertable<
          TouristSpotRow,
          'slug' | 'name' | 'category' | 'latitude' | 'longitude'
        >
        Update: Updatable<TouristSpotRow>
        Relationships: []
      }
      photo_spots: {
        Row: PhotoSpotRow
        Insert: Insertable<PhotoSpotRow, 'name' | 'latitude' | 'longitude'>
        Update: Updatable<PhotoSpotRow>
        Relationships: []
      }
      visitor_checkins: {
        Row: VisitorCheckinRow
        Insert: Insertable<VisitorCheckinRow, never>
        Update: Updatable<VisitorCheckinRow>
        Relationships: []
      }
      campus_paths: {
        Row: CampusPathRow
        Insert: Insertable<CampusPathRow, 'points'>
        Update: Updatable<CampusPathRow>
        Relationships: []
      }
      path_recordings: {
        Row: PathRecordingRow
        Insert: Insertable<PathRecordingRow, 'points'>
        Update: Updatable<PathRecordingRow>
        Relationships: []
      }
      help_points: {
        Row: HelpPointRow
        Insert: Insertable<HelpPointRow, 'kind' | 'name'>
        Update: Updatable<HelpPointRow>
        Relationships: []
      }
      floor_plans: {
        Row: FloorPlanRow
        Insert: Insertable<FloorPlanRow, 'building_id' | 'floor' | 'image_url'>
        Update: Updatable<FloorPlanRow>
        Relationships: []
      }
      indoor_paths: {
        Row: IndoorPathRow
        Insert: Insertable<IndoorPathRow, 'building_id' | 'floor' | 'points'>
        Update: Updatable<IndoorPathRow>
        Relationships: []
      }
      indoor_places: {
        Row: IndoorPlaceRow
        Insert: Insertable<
          IndoorPlaceRow,
          'building_id' | 'kind' | 'floor' | 'latitude' | 'longitude'
        >
        Update: Updatable<IndoorPlaceRow>
        Relationships: []
      }
      place_events: {
        Row: PlaceEventRow
        Insert: Insertable<PlaceEventRow, 'visit_id' | 'place_id' | 'place_kind' | 'kind'>
        Update: Updatable<PlaceEventRow>
        Relationships: []
      }
      wayfinding_events: {
        Row: WayfindingEventRow
        Insert: Insertable<WayfindingEventRow, 'kind' | 'latitude' | 'longitude'>
        Update: Updatable<WayfindingEventRow>
        Relationships: []
      }
      junction_signs: {
        Row: JunctionSignRow
        Insert: Insertable<JunctionSignRow, 'latitude' | 'longitude' | 'installed_on'>
        Update: Updatable<JunctionSignRow>
        Relationships: []
      }
      walk_traces: {
        Row: WalkTraceRow
        Insert: Insertable<WalkTraceRow, 'points'>
        Update: Updatable<WalkTraceRow>
        Relationships: []
      }
      path_walks: {
        Row: PathWalkRow
        Insert: Insertable<PathWalkRow, 'path_id'>
        Update: Updatable<PathWalkRow>
        Relationships: []
      }
      path_suggestion_dismissals: {
        Row: PathSuggestionDismissalRow
        Insert: Insertable<PathSuggestionDismissalRow, 'points'>
        Update: Updatable<PathSuggestionDismissalRow>
        Relationships: []
      }
      building_views: {
        Row: BuildingViewRow
        Insert: Insertable<BuildingViewRow, never>
        Update: Updatable<BuildingViewRow>
        Relationships: [
          {
            foreignKeyName: 'building_views_building_id_fkey'
            columns: ['building_id']
            referencedRelation: 'buildings'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      /**
       * Aggregated in Postgres — see section 6 of schema.sql.
       *
       * `Relationships` is required even on a read-only view: supabase-js
       * matches the whole schema against GenericSchema, and one view missing
       * it makes every table's Insert type collapse to `never`.
       */
      building_view_counts: {
        Row: BuildingViewCountRow
        Relationships: []
      }
    }
    /**
     * Aggregation happens in Postgres — see section 6 of schema.sql. Both
     * bounds are ISO timestamps; the ranges are half-open, [from, to).
     */
    Functions: {
      checkins_by_day: {
        Args: { from_ts: string; to_ts: string }
        /** `day` is an IST calendar date, 'YYYY-MM-DD'. */
        Returns: { day: string; checkins: number }[]
      }
      checkins_by_hour: {
        Args: { from_ts: string; to_ts: string }
        /** `hour` is 0-23 in IST. */
        Returns: { hour: number; checkins: number }[]
      }
      building_views_between: {
        Args: { from_ts: string; to_ts: string }
        Returns: {
          building_id: string
          name: string
          category: string
          view_count: number
        }[]
      }
      /** Totals per place over 180 days; median only from 3 stays. 0007. */
      place_learning: {
        Args: Record<PropertyKey, never>
        Returns: {
          place_id: string
          place_kind: PlaceKind
          views: number
          arrivals: number
          dwell_count: number
          dwell_median: number | null
        }[]
      }
      /** Consecutive places within a visit, pairs seen at least twice. 0007. */
      next_place_counts: {
        Args: Record<PropertyKey, never>
        Returns: { from_id: string; to_id: string; transitions: number }[]
      }
      /** Junction passes and wrong turns, grouped to about a metre. 0007. */
      junction_outcomes: {
        Args: { from_ts: string; to_ts: string }
        Returns: {
          latitude: number
          longitude: number
          passes: number
          wrong: number
          top_destination: string | null
        }[]
      }
      /** Walks per mapped path since a date, with the all-path total. 0007. */
      path_walk_stats: {
        Args: { since: string }
        Returns: {
          path_id: string
          walks: number
          last_walked: string | null
          all_walks: number
        }[]
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}

// -----------------------------------------------------------------------------
// Short aliases for use around the app
// -----------------------------------------------------------------------------

type Tables = Database['public']['Tables']

export type Building = Tables['buildings']['Row']
export type BuildingInsert = Tables['buildings']['Insert']
export type BuildingUpdate = Tables['buildings']['Update']

export type TouristSpot = Tables['tourist_spots']['Row']
export type TouristSpotInsert = Tables['tourist_spots']['Insert']
export type TouristSpotUpdate = Tables['tourist_spots']['Update']

export type PhotoSpot = Tables['photo_spots']['Row']
export type PhotoSpotInsert = Tables['photo_spots']['Insert']
export type PhotoSpotUpdate = Tables['photo_spots']['Update']

export type VisitorCheckin = Tables['visitor_checkins']['Row']
export type VisitorCheckinInsert = Tables['visitor_checkins']['Insert']

export type BuildingView = Tables['building_views']['Row']
export type BuildingViewInsert = Tables['building_views']['Insert']

export type BuildingViewCount = Database['public']['Views']['building_view_counts']['Row']

export type CampusPath = Tables['campus_paths']['Row']
export type CampusPathInsert = Tables['campus_paths']['Insert']
export type CampusPathUpdate = Tables['campus_paths']['Update']

export type PathRecording = Tables['path_recordings']['Row']
export type PathRecordingInsert = Tables['path_recordings']['Insert']

export type HelpPoint = Tables['help_points']['Row']
export type HelpPointInsert = Tables['help_points']['Insert']
export type HelpPointUpdate = Tables['help_points']['Update']

export type FloorPlan = Tables['floor_plans']['Row']
export type FloorPlanInsert = Tables['floor_plans']['Insert']
export type FloorPlanUpdate = Tables['floor_plans']['Update']

export type IndoorPath = Tables['indoor_paths']['Row']
export type IndoorPathInsert = Tables['indoor_paths']['Insert']

export type IndoorPlace = Tables['indoor_places']['Row']
export type IndoorPlaceInsert = Tables['indoor_places']['Insert']
export type IndoorPlaceUpdate = Tables['indoor_places']['Update']

export type PlaceEvent = Tables['place_events']['Row']
export type PlaceEventInsert = Tables['place_events']['Insert']

export type WayfindingEvent = Tables['wayfinding_events']['Row']
export type WayfindingEventInsert = Tables['wayfinding_events']['Insert']

export type JunctionSign = Tables['junction_signs']['Row']
export type JunctionSignInsert = Tables['junction_signs']['Insert']

export type WalkTrace = Tables['walk_traces']['Row']
export type WalkTraceInsert = Tables['walk_traces']['Insert']

export type PathWalk = Tables['path_walks']['Row']
export type PathWalkInsert = Tables['path_walks']['Insert']

export type PathSuggestionDismissal = Tables['path_suggestion_dismissals']['Row']
