import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { OpsProvider } from '@/components/ops/ops-provider';
import { OpsShell } from '@/components/ops/nav';
import { ToastProvider } from '@/components/ui/toast';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Trust Bazar · Ops Console',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  robots: { index: false, follow: false },
};

export default function OpsLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-ink-50 text-ink-900">
        <ToastProvider>
          <OpsProvider>
            <OpsShell>{children}</OpsShell>
          </OpsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
