import { exportDownloadResponse } from '@/server/settings';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return exportDownloadResponse((await params).id);
}
