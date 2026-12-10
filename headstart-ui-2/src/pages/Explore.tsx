import { AppLayout } from '../components/AppLayout'

export default function Explore() {
  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Workspace</p>
      <h1 className="text-2xl font-semibold text-gray-900">Explore</h1>
      <p className="mt-2 max-w-xl text-sm text-gray-500">
        Browse what Headstart can search: the approved proposal and case-study library, and the credentials and
        experts dataset. Only documents you're permitted to use are ever searched or shown.
      </p>
    </AppLayout>
  )
}
