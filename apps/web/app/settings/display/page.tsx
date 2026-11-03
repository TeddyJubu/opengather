import type { Metadata } from 'next';
import { myDisplay } from '@/server/settings';
import { PRODUCT_NAME } from '@/server/brand';
import { DisplayForm } from './display-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Display', robots: { index: false } };

export default async function DisplayPage() {
  // displayFor never refuses: the layout already sent anyone without an account elsewhere.
  const display = await myDisplay();
  return (
    <>
      <h1 className="text-3xl font-semibold">Display</h1>
      <p className="mt-4 mb-6">
        By default {PRODUCT_NAME} follows your device settings. Choose here to override them on every device you sign in on.
      </p>
      <DisplayForm initial={display} />
    </>
  );
}
