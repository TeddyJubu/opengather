import { Skeleton } from '@/ui/primitives';

export default function Loading() {
  return (
    <div aria-busy="true">
      <p role="status">Loading your settings…</p>
      <Skeleton className="mt-4 h-40" />
    </div>
  );
}
