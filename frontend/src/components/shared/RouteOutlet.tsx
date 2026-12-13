import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';

/**
 * Shown only while a route's code chunk loads on a cold entry: navigations run
 * in a transition, so a page already on screen stays until the next one is
 * ready. Deliberately quiet (no logo, no spinner) because it usually lasts a
 * few dozen milliseconds.
 */
export function RouteFallback() {
  return (
    <div role="status" aria-label="Loading page" style={{ minHeight: '40vh' }} />
  );
}

/** An `<Outlet />` that can render lazily loaded route pages (see routing/lazyPages). */
export default function RouteOutlet() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  );
}
