'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getOpsHome } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';

export default function OpsDashboard() {
  const { session, loading } = useOps();
  const router = useRouter();

  useEffect(() => {
    if (!loading && session) router.replace(getOpsHome(session.role));
  }, [loading, router, session]);

  return <p className="text-sm text-ink-600">Opening your workspace...</p>;
}
