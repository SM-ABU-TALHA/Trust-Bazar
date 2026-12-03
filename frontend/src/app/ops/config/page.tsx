'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import { QueueError, QueueLoading } from '@/components/ops/ops-ui';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { opsFetch } from '@/lib/ops-client';
import type { BoostPackage, ConfigValues } from '@/lib/ops-types';

type Platform = 'web' | 'android' | 'ios';
type Placement = BoostPackage['placement'];

interface FeatureFlagRow {
  key: string;
  value: boolean;
}

interface PackageRow {
  id: string;
  name: string;
  durationDays: string;
  priceBdt: string;
  placement: Placement;
  active: boolean;
  existing: boolean;
}

const PLATFORMS: { id: Platform; label: string }[] = [
  { id: 'web', label: 'Web' },
  { id: 'android', label: 'Android' },
  { id: 'ios', label: 'iOS' },
];

export default function ConfigPage() {
  return (
    <OpsRoleGate roles={['superadmin']}>
      <ConfigWorkspace />
    </OpsRoleGate>
  );
}

function ConfigWorkspace() {
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [minVersion, setMinVersion] = useState<Record<Platform, string>>({
    web: '',
    android: '',
    ios: '',
  });
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagRow[]>([]);
  const [geoText, setGeoText] = useState('');
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const applyValues = useCallback((values: ConfigValues) => {
    setMinVersion({
      web: values.minVersion?.web ?? '',
      android: values.minVersion?.android ?? '',
      ios: values.minVersion?.ios ?? '',
    });
    setFeatureFlags(
      Object.entries(values.featureFlags ?? {}).map(([key, value]) => ({ key, value })),
    );
    setGeoText((values.geoLaunch ?? []).join('\n'));
    setPackages(
      (values.boostPackages ?? []).map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        durationDays: String(pkg.durationDays),
        priceBdt: String(pkg.priceBdt),
        placement: pkg.placement,
        active: pkg.active,
        existing: true,
      })),
    );
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const values = await opsFetch<ConfigValues>('/ops/config');
      applyValues(values);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load configuration.');
    } finally {
      setLoading(false);
    }
  }, [applyValues]);

  useEffect(() => {
    if (!sessionLoading && session) void loadConfig();
  }, [loadConfig, session, sessionLoading]);

  function updatePackage(index: number, patch: Partial<PackageRow>) {
    setPackages((current) =>
      current.map((pkg, packageIndex) => (packageIndex === index ? { ...pkg, ...patch } : pkg)),
    );
  }

  function addPackage() {
    setPackages((current) => [
      ...current,
      {
        id: '',
        name: '',
        durationDays: '7',
        priceBdt: '100',
        placement: 'category',
        active: true,
        existing: false,
      },
    ]);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError(null);

    const flagKeys = featureFlags.map((flag) => flag.key.trim());
    if (flagKeys.some((key) => !key)) {
      setSaveError('Every feature flag must have a nonempty key.');
      return;
    }
    if (new Set(flagKeys).size !== flagKeys.length) {
      setSaveError('Feature flag keys must be unique.');
      return;
    }

    const packageIds = packages.map((pkg) => pkg.id.trim());
    if (packageIds.some((id) => !id)) {
      setSaveError('Every boost package must have a nonempty ID.');
      return;
    }
    if (new Set(packageIds).size !== packageIds.length) {
      setSaveError('Boost package IDs must be unique.');
      return;
    }
    if (packages.some((pkg) => !pkg.name.trim())) {
      setSaveError('Every boost package must have a nonempty name.');
      return;
    }
    if (
      packages.some((pkg) => {
        const duration = Number(pkg.durationDays);
        const price = Number(pkg.priceBdt);
        return (
          !Number.isInteger(duration) ||
          duration <= 0 ||
          !Number.isInteger(price) ||
          price <= 0
        );
      })
    ) {
      setSaveError('Package duration and price must be positive whole numbers.');
      return;
    }

    const body = {
      minVersion: {
        web: minVersion.web.trim(),
        android: minVersion.android.trim(),
        ios: minVersion.ios.trim(),
      },
      featureFlags: Object.fromEntries(
        featureFlags.map((flag) => [flag.key.trim(), flag.value]),
      ),
      geoLaunch: geoText
        .split(/[\n,]/)
        .map((district) => district.trim())
        .filter(Boolean),
      boostPackages: packages.map((pkg) => ({
        id: pkg.id.trim(),
        name: pkg.name.trim(),
        durationDays: Number(pkg.durationDays),
        priceBdt: Number(pkg.priceBdt),
        placement: pkg.placement,
        active: pkg.active,
      })),
    };

    setSaving(true);
    try {
      const saved = await opsFetch<ConfigValues>('/ops/config', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      applyValues(saved);
      push({ variant: 'success', title: 'Configuration saved.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save configuration.';
      setSaveError(message);
      push({ variant: 'error', title: 'Configuration was not saved.', description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Configuration</h1>
        <p className="mt-1 text-sm text-ink-600">
          Manage platform settings and boost packages. All configuration updates are recorded in the audit log.
        </p>
      </div>

      {sessionLoading || loading ? (
        <QueueLoading label="Loading configuration..." />
      ) : loadError ? (
        <QueueError message={loadError} onRetry={() => void loadConfig()} />
      ) : (
        <form onSubmit={save}>
          <fieldset disabled={saving} className="min-w-0 space-y-6">
            <Card className="p-5">
              <h2 className="text-lg font-semibold">Minimum app versions</h2>
              <p className="mt-1 text-sm text-ink-600">Set the minimum supported version for each platform.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                {PLATFORMS.map((platform) => (
                  <Input
                    key={platform.id}
                    id={`min-version-${platform.id}`}
                    label={platform.label}
                    value={minVersion[platform.id]}
                    maxLength={20}
                    onChange={(event) =>
                      setMinVersion((current) => ({
                        ...current,
                        [platform.id]: event.target.value,
                      }))
                    }
                    placeholder="1.0.0"
                  />
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold">Feature flags</h2>
                  <p className="mt-1 text-sm text-ink-600">Add a key and choose whether it is enabled.</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setFeatureFlags((current) => [...current, { key: '', value: false }])}
                >
                  Add feature flag
                </Button>
              </div>

              <div className="mt-5 space-y-3">
                {featureFlags.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-300 p-4 text-sm text-ink-500">
                    No feature flags are configured.
                  </p>
                ) : (
                  featureFlags.map((flag, index) => (
                    <div key={index} className="grid items-end gap-3 rounded-lg border border-line p-4 sm:grid-cols-[1fr_auto_auto]">
                      <Input
                        id={`feature-flag-${index}`}
                        label="Flag key"
                        value={flag.key}
                        onChange={(event) =>
                          setFeatureFlags((current) =>
                            current.map((item, flagIndex) =>
                              flagIndex === index ? { ...item, key: event.target.value } : item,
                            ),
                          )
                        }
                        placeholder="feature_name"
                      />
                      <label className="flex h-12 items-center gap-2 text-sm font-medium text-ink-700">
                        <input
                          type="checkbox"
                          checked={flag.value}
                          onChange={(event) =>
                            setFeatureFlags((current) =>
                              current.map((item, flagIndex) =>
                                flagIndex === index ? { ...item, value: event.target.checked } : item,
                              ),
                            )
                          }
                          className="h-4 w-4"
                        />
                        Enabled
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setFeatureFlags((current) =>
                            current.filter((_, flagIndex) => flagIndex !== index),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-5">
              <label htmlFor="geo-launch" className="block text-lg font-semibold text-ink-900">
                Geo launch districts
              </label>
              <p className="mt-1 text-sm text-ink-600">
                Enter district slugs separated by commas or new lines. The server validates each district.
              </p>
              <textarea
                id="geo-launch"
                value={geoText}
                onChange={(event) => setGeoText(event.target.value)}
                rows={5}
                className="mt-4 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 font-mono text-sm text-ink-900 focus:border-brand-600 focus:outline-none"
                placeholder={'dhaka\nchattogram'}
              />
            </Card>

            <section className="space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold">Boost packages</h2>
                  <p className="mt-1 text-sm text-ink-600">
                    Existing IDs cannot be changed. Packages cannot be deleted; deactivate them instead.
                  </p>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={addPackage}>
                  Add new package
                </Button>
              </div>

              {packages.map((pkg, index) => (
                <Card key={pkg.existing ? pkg.id : `new-${index}`} className="p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-medium text-ink-900">{pkg.name || 'New boost package'}</h3>
                    <label className="flex items-center gap-2 text-sm font-medium text-ink-700">
                      <input
                        type="checkbox"
                        checked={pkg.active}
                        onChange={(event) => updatePackage(index, { active: event.target.checked })}
                        className="h-4 w-4"
                      />
                      Active
                    </label>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Input
                      id={`package-id-${index}`}
                      label="Package ID"
                      value={pkg.id}
                      readOnly={pkg.existing}
                      maxLength={40}
                      hint={pkg.existing ? 'Existing ID is immutable' : 'Required for a new package'}
                      onChange={(event) => updatePackage(index, { id: event.target.value })}
                    />
                    <Input
                      id={`package-name-${index}`}
                      label="Name"
                      value={pkg.name}
                      maxLength={120}
                      onChange={(event) => updatePackage(index, { name: event.target.value })}
                    />
                    <label className="block text-sm font-medium text-ink-700">
                      Placement
                      <select
                        value={pkg.placement}
                        onChange={(event) =>
                          updatePackage(index, { placement: event.target.value as Placement })
                        }
                        className="mt-1.5 block w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
                      >
                        <option value="category">Category</option>
                        <option value="search">Search</option>
                        <option value="home">Home</option>
                      </select>
                    </label>
                    <Input
                      id={`package-duration-${index}`}
                      label="Duration (days)"
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={pkg.durationDays}
                      onChange={(event) => updatePackage(index, { durationDays: event.target.value })}
                    />
                    <Input
                      id={`package-price-${index}`}
                      label="Price (BDT)"
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={pkg.priceBdt}
                      onChange={(event) => updatePackage(index, { priceBdt: event.target.value })}
                    />
                  </div>
                </Card>
              ))}
            </section>

            {saveError ? (
              <p role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 p-4 text-sm text-danger-700">
                {saveError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                Save all configuration
              </Button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
