import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { ChatInbox } from '@/components/chat/chat-inbox';

export const dynamic = 'force-dynamic';

export default async function ChatInboxPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ChatInbox />
    </div>
  );
}
