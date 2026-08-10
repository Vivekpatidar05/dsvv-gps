import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-saffron-lt">
        <Compass className="size-7 text-saffron" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        Fitting, for a navigation app. This address does not match any page in the dashboard.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-2"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to dashboard
      </Link>
    </div>
  )
}
