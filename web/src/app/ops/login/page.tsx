'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useOps } from '@/components/ops/ops-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { OpsApiException } from '@/lib/ops-client';

export default function OpsLoginPage() {
  const { login } = useOps();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password, totp.trim());
    } catch (cause) {
      if (cause instanceof OpsApiException && cause.error.status === 429) {
        setError(`Too many attempts. Retry in ${cause.error.retryAfter ?? 300} seconds.`);
      } else if (cause instanceof OpsApiException && cause.error.status === 401) {
        setError('Invalid email, password, or authenticator code.');
      } else {
        setError(cause instanceof Error ? cause.message : 'Sign-in failed. Please retry.');
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-100 p-4">
      <Card className="w-full max-w-md p-8 shadow-raised">
        <div className="mb-6 text-center">
          <p className="text-sm font-semibold text-brand-800">Trust Bazar</p>
          <h1 className="mt-3 text-2xl font-semibold">Operations Console</h1>
          <p className="mt-1 text-sm text-ink-600">Restricted operator sign-in</p>
        </div>
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          {error ? (
            <div role="alert" className="rounded-lg border border-danger-600/40 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              {error}
            </div>
          ) : null}
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ops@example.com"
          />
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Input
            label="Authenticator code"
            name="totp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            pattern="[0-9]{6}"
            maxLength={6}
            value={totp}
            onChange={(event) => setTotp(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            hint="Six-digit code from your authenticator"
          />
          <Button type="submit" loading={submitting} disabled={!ready || submitting} fullWidth>
            Sign in securely
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-ink-500">
          Sessions expire after 15 minutes. IP allowlists are enforced by the server.
        </p>
      </Card>
    </div>
  );
}
