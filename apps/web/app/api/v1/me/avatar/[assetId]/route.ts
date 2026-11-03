import { avatarImageResponse } from '@/server/settings';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  return avatarImageResponse((await params).assetId);
}
