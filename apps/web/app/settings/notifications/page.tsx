import type { Metadata } from 'next';
import { myNotificationSettings } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../denied';
import { NotificationsForm } from './notifications-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Notifications', robots: { index: false } };

export default async function NotificationsPage() {
  const settings = await unlessForbidden(myNotificationSettings());
  if (!settings) return <Denied />;
  const { preferences, muted } = settings;
  return (
    <>
      <h1 className="text-3xl font-semibold">Notifications</h1>
      <p className="mt-4 mb-6">
        Choose what we send you. Sign-in codes, security notices and receipts you asked for are always sent, whatever you choose
        here, because you need them to use your account and your tickets.
      </p>
      <NotificationsForm initial={preferences} muted={muted} />
    </>
  );
}
