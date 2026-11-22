'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useOps } from '@/components/ops/ops-provider';
import { cn } from '@/lib/cn';
import type { OpsRole } from '@/lib/ops-store';

export interface NavItem {
  key: string;
  label: string;
  href: string;
  roles: OpsRole[];
}

export const SIDE_NAV: NavItem[] = [
  { key: 'kyc', label: 'KYC queue', href: '/ops/kyc', roles: ['kycReviewer'] },
  {
    key: 'moderation',
    label: 'Moderation',
    href: '/ops/moderation',
    roles: ['moderator', 'seniorModerator'],
  },
  { key: 'appeals', label: 'Appeals', href: '/ops/appeals', roles: ['seniorModerator'] },
  {
    key: 'support',
    label: 'Support',
    href: '/ops/support',
    roles: ['moderator', 'seniorModerator'],
  },
  { key: 'audit', label: 'Audit log', href: '/ops/audit', roles: ['superadmin'] },
  { key: 'config', label: 'Configuration', href: '/ops/config', roles: ['superadmin'] },
];

export function getOpsHome(role: OpsRole): string {
  return SIDE_NAV.find((item) => item.roles.includes(role))?.href ?? '/ops/kyc';
}

export function OpsShell({ children }: { children: ReactNode }) {
  const { session, loading, logout, hasRole } = useOps();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/ops/login';

  useEffect(() => {
    if (loading) return;
    if (!session && !isLogin) router.replace('/ops/login');
    if (session && isLogin) router.replace(getOpsHome(session.role));
  }, [isLogin, loading, router, session]);

  if (isLogin) return children;
  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status">
        <span className="text-sm text-ink-600">Loading operator session...</span>
      </div>
    );
  }

  const visibleItems = SIDE_NAV.filter((item) => item.roles.some(hasRole));

  return (
    <div className="min-h-screen bg-ink-50 lg:flex">
      <aside className="border-b border-line bg-surface lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="border-b border-line px-5 py-5">
          <Link href={getOpsHome(session.role)} className="font-semibold text-brand-800 no-underline">
            Trust Bazar
          </Link>
          <p className="mt-1 text-xs text-ink-500">Operations Console</p>
        </div>
        <nav aria-label="Operations" className="flex gap-1 overflow-x-auto p-3 lg:flex-1 lg:flex-col">
          {visibleItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap rounded-lg px-3 py-2 text-sm no-underline transition-colors',
                  active ? 'bg-brand-50 text-brand-800' : 'text-ink-600 hover:bg-ink-100',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden border-t border-line p-4 lg:block">
          <p className="text-xs font-medium text-ink-700">{session.role}</p>
          <p className="mt-1 truncate font-mono text-xs text-ink-400">{session.operatorId}</p>
          <button
            type="button"
            onClick={logout}
            className="mt-3 w-full rounded-lg px-3 py-2 text-left text-sm text-danger-600 hover:bg-danger-50"
          >
            Log out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
          <span className="text-xs text-ink-600">{session.role}</span>
          <button type="button" onClick={logout} className="text-sm text-danger-600">
            Log out
          </button>
        </header>
        <main id="main" className="p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function OpsRoleGate({ roles, children }: { roles: OpsRole[]; children: ReactNode }) {
  const { session, hasRole } = useOps();
  if (session && !roles.some(hasRole)) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-danger-600/30 bg-surface p-8 text-center">
        <h1 className="text-xl font-semibold text-ink-900">Access denied</h1>
        <p className="mt-2 text-sm text-ink-600">
          Your {session.role} role does not have permission to open this screen.
        </p>
        <Link
          href={getOpsHome(session.role)}
          className="mt-5 inline-block text-sm font-medium text-brand-700 underline"
        >
          Return to your workspace
        </Link>
      </section>
    );
  }
  return children;
}
