import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { ChatThread } from '@/components/chat/chat-thread';

export const dynamic = 'force-dynamic';

export default async function ChatThreadPage({
  params,
}: {
  params: Promise<{ locale: string; threadId: string }>;
}) {
  const { locale, threadId } = await params;
  setRequestLocale(locale);
  await requireUser();

  return (
    <div className="mx-auto max-w-3xl">
      <ChatThread threadId={threadId} />
    </div>
  );
}
