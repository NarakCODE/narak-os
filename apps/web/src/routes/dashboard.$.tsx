import { createFileRoute, redirect } from '@tanstack/react-router';

/** Pre-workspace URLs, still used by old bookmarks and installed PWAs. */
export const Route = createFileRoute('/dashboard/$')({
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true });
  },
});
