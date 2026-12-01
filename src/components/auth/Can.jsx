import { useCan } from '@/lib/permissions'

/** Renders children only when the user holds the permission. */
function Can({ permission, children }) {
  const can = useCan()
  return can(permission) ? children : null
}

export default Can
