import Link from 'next/link';
import { diagnosticsVisible } from '@/server/system';

export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <main>
      <h1>OpenGather</h1>
      <p>An open-source, self-hostable home for invitations and RSVPs. This is an early development build.</p>
      <p className="muted">OpenGather is a working name.</p>
      {diagnosticsVisible() && (
        <p>
          <Link href="/system">System status</Link>
        </p>
      )}
    </main>
  );
}
