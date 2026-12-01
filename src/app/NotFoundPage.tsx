import { Link } from 'react-router'
import { PageHeading } from '../shared/ui/PageHeading'

export function NotFoundPage() {
  return (
    <>
      <PageHeading title="Page not found">This address does not match a ClearCal page.</PageHeading>
      <Link to="/today" className="font-medium text-accent underline underline-offset-2">
        Go to Today
      </Link>
    </>
  )
}
