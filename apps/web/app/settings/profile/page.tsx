import type { Metadata } from 'next';
import { myProfile, profileRules } from '@/server/settings';
import { Denied, deniedOr } from '../denied';
import { ProfileEditor } from './profile-editor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Profile', robots: { index: false } };

export default async function ProfilePage() {
  const profile = await deniedOr(myProfile());
  if (!profile) return <Denied />;
  const { form, email, preview } = profile;
  return (
    <>
      <h1 className="text-3xl font-semibold">Profile</h1>
      <p className="mt-4 mb-6">
        Hosts and guests of events you attend may see your profile. Your email address,{' '}
        <strong className="break-all">{email}</strong>, is private: it is never shown on your profile.
      </p>
      <ProfileEditor initial={form} initialPreview={preview} rules={profileRules} />
    </>
  );
}
