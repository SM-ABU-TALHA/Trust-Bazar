'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiException } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import { useAuth } from '@/components/auth/auth-provider';
import { PhoneChangeForm } from '@/components/account/phone-change-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import type { Session, User } from '@/lib/types';

interface SettingsFormProps {
  user: User;
  sessions: Session[];
}

export function SettingsForm({ user, sessions: initialSessions }: SettingsFormProps) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const tc = useTranslations('chat');
  const { push } = useToast();
  const { login } = useAuth();

  const [displayName, setDisplayName] = useState(user.profile.displayName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [notifyPush, setNotifyPush] = useState(user.notificationPrefs?.push ?? true);
  const [notifySms, setNotifySms] = useState(user.notificationPrefs?.sms ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [sessions, setSessions] = useState<Session[]>(initialSessions);
  const [revoking, setRevoking] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiFetch<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      login(authStore.getToken() ?? '', updated);
      push({ variant: 'success', title: t('saved') });
    } catch (err) {
      push({
        variant: 'error',
        title: err instanceof ApiException ? err.error.message : t('saved'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const savePrefs = async () => {
    setSavingPrefs(true);
    try {
      await apiFetch('/me/notification-prefs', {
        method: 'PATCH',
        body: JSON.stringify({
          push: notifyPush,
          sms: notifySms,
          digest: user.notificationPrefs?.digest ?? false,
          lang: user.notificationPrefs?.lang ?? 'bn',
        }),
      });
      push({ variant: 'success', title: t('saved') });
    } catch (err) {
      push({
        variant: 'error',
        title: err instanceof ApiException ? err.error.message : t('saved'),
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const revoke = async (id: string) => {
    setRevoking(id);
    try {
      await apiFetch(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      push({
        variant: 'error',
        title: err instanceof ApiException ? err.error.message : t('saved'),
      });
    } finally {
      setRevoking(null);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('profileTitle')}</h1>

      <Card className="space-y-4 p-5">
        <form onSubmit={saveProfile} className="space-y-4">
          <h2 className="text-base font-medium">{t('profileTitle')}</h2>
          <Input
            label={t('displayName')}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            minLength={2}
            maxLength={50}
            required
          />
          <Button type="submit" loading={savingProfile}>
            {t('save')}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="text-base font-medium">{ta('settings')}</h2>
        <label className="flex items-center justify-between">
          <span className="text-sm text-ink-700">{tc('offerTitle')}</span>
          <input
            type="checkbox"
            checked={notifyPush}
            onChange={(e) => setNotifyPush(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="text-sm text-ink-700">{tc('inboxTitle')}</span>
          <input
            type="checkbox"
            checked={notifySms}
            onChange={(e) => setNotifySms(e.target.checked)}
          />
        </label>
        <Button type="button" onClick={savePrefs} loading={savingPrefs}>
          {t('save')}
        </Button>
      </Card>

      <Card className="p-5">
        <PhoneChangeForm phone={user.phone} />
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="text-base font-medium">{t('sessionsTitle')}</h2>
        <div className="space-y-2">
          {sessions.length === 0 ? (
            <p className="text-sm text-ink-500">{t('saved')}</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-lg border border-line p-3"
              >
                <div>
                  <p className="text-sm font-medium text-ink-900">{s.platform}</p>
                  <p className="text-xs text-ink-500">{new Date(s.lastUsedAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  {s.current ? (
                    <Badge variant="brand">{t('currentSession')}</Badge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => revoke(s.id)}
                      loading={revoking === s.id}
                    >
                      {t('revoke')}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
