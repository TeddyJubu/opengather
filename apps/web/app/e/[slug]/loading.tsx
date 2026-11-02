import { Skeleton } from '@/ui/primitives';

export default function Loading() {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading invitation…
      </p>
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="mt-4 h-24" />
      <Skeleton className="mt-6 h-11" />
    </div>
  );
}
