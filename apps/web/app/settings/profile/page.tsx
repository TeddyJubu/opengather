import type { Metadata } from 'next';
import { myProfile, profileRules } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../denied';
import { AvatarEditor } from './avatar-editor';
import { ProfileEditor } from './profile-editor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Profile', robots: { index: false } };

export default async function ProfilePage() {
  const profile = await unlessForbidden(myProfile());
  if (!profile) return <Denied />;
  const { form, email, preview, avatar } = profile;
  return (
    <>
      <h1 className="text-3xl font-semibold">Profile</h1>
      <p className="mt-4 mb-6">
        For now only you can see your profile. When hosts and guests of your events can, it will look like the preview below. Your
        email address, <strong className="break-all">{email}</strong>, is private: it is never shown on your profile.
      </p>
      <section className="mb-8" aria-labelledby="photo-heading">
        <h2 id="photo-heading" className="mb-3 text-xl font-semibold">
          Photo
        </h2>
        <AvatarEditor status={avatar} maxBytes={profileRules.avatarMaxBytes} />
      </section>
      <ProfileEditor initial={form} initialPreview={preview} rules={profileRules} />
    </>
  );
}
