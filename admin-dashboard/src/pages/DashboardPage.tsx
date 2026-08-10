import { Building2, Camera, Landmark, QrCode } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'

/**
 * Placeholder. The real dashboard — stat cards, the most-viewed-buildings bar
 * chart and recent check-ins — is the next step, and needs real data in the
 * database before it shows anything meaningful.
 */
const upcoming = [
  { icon: Building2, label: 'Buildings', detail: 'Add and edit campus buildings' },
  { icon: Landmark, label: 'Tourist spots', detail: 'Temples, heritage sites and gardens' },
  { icon: Camera, label: 'Photo spots', detail: 'Best places to take a picture' },
  { icon: QrCode, label: 'QR Centre', detail: 'Printable QR sheets for every location' },
]

export default function DashboardPage() {
  const { user } = useAuth()

  return (
    <div>
      <h1 className="text-2xl">Dashboard</h1>
      <p className="mt-1 text-sm text-muted">
        Signed in as <span className="font-medium text-ink">{user?.email}</span>. Authentication is
        working — every page from here on is behind this login.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {upcoming.map(({ icon: Icon, label, detail }) => (
          <div
            key={label}
            className="rounded-card border border-line border-dashed bg-white/50 p-5"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-lt">
                <Icon className="size-5 text-saffron" aria-hidden />
              </span>
              <div>
                <p className="font-heading font-medium">{label}</p>
                <p className="mt-0.5 text-sm text-muted">{detail}</p>
                <p className="mt-2 text-xs font-medium tracking-wide text-muted uppercase">
                  Coming next
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
