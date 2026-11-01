import { Skeleton } from '@/ui/primitives';

export default function Loading() {
  return (
    <div aria-busy="true">
      <h1 className="text-3xl font-semibold">System status</h1>
      <p className="mt-2" role="status">
        Checking services…
      </p>
      <Skeleton className="mt-4 h-52" />
    </div>
  );
}
