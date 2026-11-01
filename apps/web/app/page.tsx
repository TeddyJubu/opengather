import { PRODUCT_NAME } from '@/server/brand';

export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <>
      <h1 className="font-display text-4xl leading-tight font-semibold">{PRODUCT_NAME}</h1>
      <p className="mt-4 text-lg">An open-source, self-hostable home for invitations and RSVPs.</p>
      <p className="mt-2 text-text-muted">This is an early development build.</p>
    </>
  );
}
