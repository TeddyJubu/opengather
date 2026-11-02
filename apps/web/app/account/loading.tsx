import { Skeleton } from '@/ui/primitives';

export default function Loading() {
  return (
    <div aria-busy="true">
      <h1 className="text-3xl font-semibold">Your events</h1>
      <p role="status" className="mt-2">
        Loading your invitations…
      </p>
      <Skeleton className="mt-4 h-40" />
    </div>
  );
}
