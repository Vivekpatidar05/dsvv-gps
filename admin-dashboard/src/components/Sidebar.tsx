import { NavLink } from 'react-router-dom'
import {
  Building2,
  Camera,
  ChartColumn,
  ClipboardCheck,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  QrCode,
  Route,
  Signpost,
  type LucideIcon,
} from 'lucide-react'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** False until the page is built — rendered greyed out with a "Soon" tag
   *  rather than hidden, so the shape of the finished dashboard is visible. */
  ready: boolean
  /** Only the index route needs exact matching, or it stays active everywhere. */
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, ready: true, end: true },
  { to: '/buildings', label: 'Buildings', icon: Building2, ready: true },
  { to: '/tourist-spots', label: 'Tourist spots', icon: Landmark, ready: true },
  { to: '/photo-spots', label: 'Photo spots', icon: Camera, ready: true },
  { to: '/campus-paths', label: 'Campus paths', icon: Route, ready: true },
  { to: '/help-points', label: 'Help points', icon: LifeBuoy, ready: true },
  { to: '/qr-codes', label: 'QR Centre', icon: QrCode, ready: true },
  { to: '/analytics', label: 'Analytics', icon: ChartColumn, ready: true },
  { to: '/wayfinding', label: 'Wrong turns', icon: Signpost, ready: true },
  { to: '/content', label: 'Content studio', icon: ClipboardCheck, ready: true },
]

const BASE_ITEM =
  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition'

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Sections">
      {NAV_ITEMS.map(({ to, label, icon: Icon, ready, end }) =>
        ready ? (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `${BASE_ITEM} ${
                isActive
                  ? 'bg-brand text-white shadow-soft'
                  : 'text-ink hover:bg-paper'
              }`
            }
          >
            <Icon className="size-4.5 shrink-0" aria-hidden />
            {label}
          </NavLink>
        ) : (
          <span
            key={to}
            className={`${BASE_ITEM} cursor-not-allowed text-muted/70`}
            aria-disabled="true"
          >
            <Icon className="size-4.5 shrink-0" aria-hidden />
            {label}
            <span className="ml-auto rounded-full bg-line px-2 py-0.5 text-[10px] font-medium tracking-wide text-muted uppercase">
              Soon
            </span>
          </span>
        ),
      )}
    </nav>
  )
}
