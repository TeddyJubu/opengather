import { health } from '@/server/system';

export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await health();
  return Response.json({ status }, { status: status === 'ok' ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
