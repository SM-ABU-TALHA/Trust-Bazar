import { test, expect, type Page, type Route } from '@playwright/test';
import type { OpsRole } from '../src/lib/ops-store';
import type {
  AppealItem,
  AuditEvent,
  ConfigValues,
  KycDetail,
  KycQueueItem,
  ModerationCase,
  SupportTicket,
} from '../src/lib/ops-types';

const API_BASE = 'http://localhost:4000/api/v1';
const FIRST_OPERATOR = '65e0000000000000000000a1';
const SECOND_OPERATOR = '65e0000000000000000000a2';
const KYC_ID = '65f000000000000000000001';
const CASE_ID = '65f000000000000000000002';
const TICKET_ID = '65f000000000000000000003';
const ENTITY_ID = '65f000000000000000000004';
const HOUR = 3_600_000;

test.beforeEach(() => {
  test.setTimeout(60_000);
});

interface RecordedRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

interface MockState {
  role: OpsRole;
  operatorId: string;
  requests: RecordedRequest[];
  kycUnauthorized: boolean;
  kycViews: number;
  kycQueue: KycQueueItem[];
  kycDetail: KycDetail;
  moderationCase: ModerationCase;
  appeals: AppealItem[];
  tickets: SupportTicket[];
  auditEvents: AuditEvent[];
  config: ConfigValues;
}

function iso(offsetMs = 0): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function createState(role: OpsRole): MockState {
  return {
    role,
    operatorId: FIRST_OPERATOR,
    requests: [],
    kycUnauthorized: false,
    kycViews: 0,
    kycQueue: [
      {
        id: KYC_ID,
        userId: ENTITY_ID,
        scope: 'seller',
        attempt: 1,
        status: 'pending',
        ageHours: 2,
        createdAt: iso(-2 * HOUR),
        slaDue: iso(22 * HOUR),
        claimedBy: null,
        lockUntil: null,
      },
    ],
    kycDetail: {
      id: KYC_ID,
      userId: ENTITY_ID,
      scope: 'seller',
      attempt: 1,
      status: 'pending',
      reasonCode: null,
      claimedBy: null,
      lockUntil: null,
      createdAt: iso(-2 * HOUR),
      slaDue: iso(22 * HOUR),
      documents: {
        front: 'https://media.test/front.png',
        back: 'https://media.test/back.png',
        selfie: 'https://media.test/selfie.png',
        liveness: 'https://media.test/liveness.mp4',
      },
      applicant: {
        name: 'Rahim Uddin',
        phone: '+8801712345678',
        email: 'rahim@example.com',
        address: 'House 12, Road 5, Dhanmondi, Dhaka',
        nidNumber: '1990123456789',
      },
    },
    moderationCase: {
      id: CASE_ID,
      source: 'user_report',
      status: 'open',
      createdAt: iso(-2 * HOUR),
      action: null,
      reasonCode: null,
      pendingBan: null,
      slaDue: iso(22 * HOUR),
      slaState: 'ok',
      claimedBy: null,
      lockUntil: null,
      snapshot: { listing: 'Listing snapshot', reason: 'Suspected fraud' },
    },
    appeals: [
      {
        id: '65f000000000000000000011',
        userId: ENTITY_ID,
        type: 'enforcement',
        body: 'Please review my suspension.',
        status: 'open',
        outcome: null,
        resolution: null,
        resolvedBy: null,
        resolvedAt: null,
        createdAt: iso(-HOUR),
        slaDue: iso(23 * HOUR),
        slaState: 'ok',
      },
      {
        id: '65f000000000000000000012',
        userId: ENTITY_ID,
        type: 'kyc',
        body: 'My documents are valid and readable.',
        status: 'open',
        outcome: null,
        resolution: null,
        resolvedBy: null,
        resolvedAt: null,
        createdAt: iso(-9 * HOUR),
        slaDue: iso(HOUR),
        slaState: 'ok',
      },
      {
        id: '65f000000000000000000013',
        userId: ENTITY_ID,
        type: 'delisting',
        body: 'Please restore my listing.',
        status: 'open',
        outcome: null,
        resolution: null,
        resolvedBy: null,
        resolvedAt: null,
        createdAt: iso(-25 * HOUR),
        slaDue: iso(-HOUR),
        slaState: 'breached',
      },
    ],
    tickets: [
      {
        id: TICKET_ID,
        userId: ENTITY_ID,
        subject: 'Payment needs review',
        status: 'open',
        messages: [
          {
            id: 'message-1',
            authorType: 'user',
            body: 'My payment was deducted but the order is not visible.',
            at: iso(-3 * HOUR),
          },
          {
            id: 'message-2',
            authorType: 'user',
            body: 'The payment reference is PAY-1001.',
            at: iso(-2 * HOUR),
          },
        ],
        createdAt: iso(-3 * HOUR),
        lastReplyAt: iso(-2 * HOUR),
        slaDue: iso(21 * HOUR),
      },
    ],
    auditEvents: [
      {
        _id: '65f000000000000000000021',
        seq: 2,
        actor: 'operator',
        actorId: FIRST_OPERATOR,
        action: 'kyc.document_view',
        entityType: 'kycSubmission',
        entityId: ENTITY_ID,
        before: null,
        after: { document: 'front' },
        prevHash: 'GENESIS',
        hash: 'hash-kyc',
        at: iso(),
      },
      {
        _id: '65f000000000000000000022',
        seq: 1,
        actor: 'operator',
        actorId: FIRST_OPERATOR,
        action: 'config.update',
        entityType: 'config',
        entityId: null,
        before: { minVersion: { web: '1.0.0' } },
        after: { minVersion: { web: '1.1.0' } },
        prevHash: 'GENESIS',
        hash: 'hash-config',
        at: iso(-HOUR),
      },
    ],
    config: {
      minVersion: { web: '1.0.0', android: '1.0.0', ios: '1.0.0' },
      featureFlags: { new_checkout: false },
      geoLaunch: ['dhaka'],
      boostPackages: [
        {
          id: 'starter',
          name: 'Starter boost',
          durationDays: 7,
          priceBdt: 100,
          placement: 'category',
          active: true,
        },
      ],
    },
  };
}

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type,idempotency-key',
};

async function json(route: Route, data: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({ data }),
  });
}

async function problem(route: Route, status: number, detail: string): Promise<void> {
  await route.fulfill({
    status,
    headers: { ...corsHeaders, 'content-type': 'application/problem+json' },
    body: JSON.stringify({ type: 'ops_error', title: 'Request failed', detail }),
  });
}

async function installMockApi(page: Page, role: OpsRole): Promise<MockState> {
  const state = createState(role);

  await page.route(`${API_BASE}/ops/**`, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders, body: '' });
      return;
    }

    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const postData = request.postData();
    let body: unknown = null;
    if (postData) {
      // KYC document uploads send binary bytes, not JSON.
      try {
        body = JSON.parse(postData) as unknown;
      } catch {
        body = { binary: true };
      }
    }
    state.requests.push({
      method,
      path,
      query: Object.fromEntries(url.searchParams.entries()),
      body,
    });

    if (method === 'POST' && path === '/ops/auth/login') {
      await json(route, {
        token: `token-${state.operatorId}`,
        operatorId: state.operatorId,
        role: state.role,
        expiresAt: iso(15 * 60_000),
      });
      return;
    }

    if (method === 'GET' && path === '/ops/kyc') {
      if (state.kycUnauthorized) {
        await problem(route, 401, 'Operator session expired.');
        return;
      }
      if (url.searchParams.get('claim') === 'true') {
        state.kycQueue = state.kycQueue.map((item) => ({
          ...item,
          claimedBy: state.operatorId,
          lockUntil: iso(5 * 60_000),
        }));
        state.kycDetail.claimedBy = state.operatorId;
        state.kycDetail.lockUntil = iso(5 * 60_000);
      }
      const status = url.searchParams.get('status');
      await json(route, state.kycQueue.filter((item) => item.status === status));
      return;
    }

    const kycUpload = path.match(/^\/ops\/kyc\/([^/]+)\/documents$/);
    if (method === 'POST' && kycUpload) {
      const slot = url.searchParams.get('slot') as 'front' | 'back' | 'selfie';
      state.kycDetail.documents[slot] = `https://media.test/replaced-${slot}.png`;
      await json(route, {
        slot,
        mediaId: '65f000000000000000000009',
        status: 'pending',
      });
      return;
    }

    const kycDecision = path.match(/^\/ops\/kyc\/([^/]+)\/decide$/);
    if (method === 'POST' && kycDecision) {
      const input = body as { decision: 'approve' | 'reject'; reasonCode?: string };
      const status = input.decision === 'approve' ? 'approved' : 'rejected';
      state.kycDetail.status = status;
      state.kycDetail.reasonCode = input.reasonCode ?? null;
      state.kycQueue = state.kycQueue.map((item) =>
        item.id === state.kycDetail.id ? { ...item, status } : item,
      );
      await json(route, { status });
      return;
    }

    const kycDetail = path.match(/^\/ops\/kyc\/([^/]+)$/);
    if (method === 'GET' && kycDetail) {
      state.kycViews += 1;
      await json(route, state.kycDetail);
      return;
    }

    if (method === 'GET' && path === '/ops/moderation') {
      const status = url.searchParams.get('status');
      await json(route, state.moderationCase.status === status ? [state.moderationCase] : []);
      return;
    }

    const moderationClaim = path.match(/^\/ops\/moderation\/([^/]+)\/claim$/);
    if (method === 'POST' && moderationClaim) {
      state.moderationCase.status = 'claimed';
      state.moderationCase.claimedBy = state.operatorId;
      state.moderationCase.lockUntil = iso(5 * 60_000);
      await json(route, state.moderationCase);
      return;
    }

    const moderationAction = path.match(/^\/ops\/moderation\/([^/]+)\/action$/);
    if (method === 'POST' && moderationAction) {
      const input = body as { action: string; reasonCode: string; note?: string };
      if (input.action === 'ban' && !state.moderationCase.pendingBan) {
        state.moderationCase.pendingBan = {
          proposedBy: state.operatorId,
          reasonCode: input.reasonCode,
          proposedAt: iso(),
        };
        await json(route, { status: 'pending_second_approval' }, 202);
        return;
      }
      if (
        input.action === 'ban' &&
        state.moderationCase.pendingBan?.proposedBy === state.operatorId
      ) {
        await problem(route, 403, 'A different second approver is required.');
        return;
      }
      state.moderationCase.status = 'closed';
      state.moderationCase.action = input.action;
      state.moderationCase.reasonCode = input.reasonCode;
      await json(route, { status: input.action === 'ban' ? 'ban_applied' : 'closed' });
      return;
    }

    if (method === 'GET' && path === '/ops/appeals') {
      const status = url.searchParams.get('status');
      await json(route, state.appeals.filter((appeal) => appeal.status === status));
      return;
    }

    const appealDecision = path.match(/^\/ops\/appeals\/([^/]+)\/decide$/);
    if (method === 'POST' && appealDecision) {
      const input = body as { outcome: 'uphold' | 'reverse'; reason: string };
      const id = decodeURIComponent(appealDecision[1] ?? '');
      state.appeals = state.appeals.map((appeal) =>
        appeal.id === id
          ? {
              ...appeal,
              status: 'decided',
              outcome: input.outcome,
              resolution: input.reason,
              resolvedBy: state.operatorId,
              resolvedAt: iso(),
            }
          : appeal,
      );
      await json(route, { status: 'decided' });
      return;
    }

    if (method === 'GET' && path === '/ops/support') {
      const status = url.searchParams.get('status');
      await json(route, state.tickets.filter((ticket) => ticket.status === status));
      return;
    }

    const supportReply = path.match(/^\/ops\/support\/([^/]+)\/reply$/);
    if (method === 'POST' && supportReply) {
      const input = body as { body: string };
      const id = decodeURIComponent(supportReply[1] ?? '');
      state.tickets = state.tickets.map((ticket) =>
        ticket.id === id
          ? {
              ...ticket,
              status: 'pending',
              lastReplyAt: iso(),
              messages: [
                ...ticket.messages,
                { id: 'message-3', authorType: 'operator', body: input.body, at: iso() },
              ],
            }
          : ticket,
      );
      await json(route, { status: 'pending' });
      return;
    }

    if (method === 'GET' && path === '/ops/audit') {
      const entityType = url.searchParams.get('entityType');
      const entityId = url.searchParams.get('entityId');
      await json(
        route,
        state.auditEvents.filter(
          (event) =>
            (!entityType || event.entityType === entityType) &&
            (!entityId || event.entityId === entityId),
        ),
      );
      return;
    }

    if (method === 'GET' && path === '/ops/config') {
      await json(route, state.config);
      return;
    }

    if (method === 'PUT' && path === '/ops/config') {
      state.config = body as ConfigValues;
      await json(route, state.config);
      return;
    }

    await problem(route, 404, `No mock for ${method} ${path}`);
  });

  return state;
}

function homeFor(role: OpsRole): string {
  if (role === 'kycReviewer') return '/ops/kyc';
  if (role === 'superadmin') return '/ops/audit';
  return '/ops/moderation';
}

async function submitLogin(page: Page): Promise<void> {
  await page.goto('/ops/login');
  const signIn = page.getByRole('button', { name: 'Sign in securely' });
  await expect(signIn).toBeEnabled({ timeout: 20_000 });
  await page.getByLabel('Email', { exact: true }).fill('operator@trustbazar.test');
  await page.getByLabel('Password', { exact: true }).fill('correct-horse-123');
  await page.getByLabel('Authenticator code', { exact: true }).fill('123456');
  await signIn.click();
}

async function login(page: Page, state: MockState): Promise<void> {
  await submitLogin(page);
  await expect(page).toHaveURL(new RegExp(`${homeFor(state.role)}$`), { timeout: 20_000 });
}

async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Log out', exact: true }).first().click();
  await expect(page).toHaveURL(/\/ops\/login$/);
}

test('submits email, password, and TOTP, then clears an expired session on API 401', async ({ page }) => {
  const state = await installMockApi(page, 'kycReviewer');
  state.kycUnauthorized = true;

  await submitLogin(page);

  await expect
    .poll(() => state.requests.some((request) => request.path === '/ops/kyc'), { timeout: 20_000 })
    .toBe(true);
  await expect(page).toHaveURL(/\/ops\/login$/);
  await expect(page.getByRole('heading', { name: 'Operations Console' })).toBeVisible();
  const loginRequest = state.requests.find((request) => request.path === '/ops/auth/login');
  expect(loginRequest?.body).toEqual({
    email: 'operator@trustbazar.test',
    password: 'correct-horse-123',
    totp: '123456',
  });
});

test('blocks KYC reviewers from moderation and moderators from audit', async ({ page }) => {
  const state = await installMockApi(page, 'kycReviewer');
  await login(page, state);

  await expect(page.getByRole('link', { name: 'KYC queue', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Moderation', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Audit log', exact: true })).toHaveCount(0);
  expect(state.requests.some((request) => request.path === '/ops/moderation')).toBe(false);
  expect(state.requests.some((request) => request.path === '/ops/audit')).toBe(false);

  await logout(page);
  state.requests = [];
  state.role = 'moderator';
  await login(page, state);
  await expect(page.getByRole('link', { name: 'Moderation', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'KYC queue', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Audit log', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Configuration', exact: true })).toHaveCount(0);
  expect(state.requests.some((request) => request.path === '/ops/kyc')).toBe(false);
  expect(state.requests.some((request) => request.path === '/ops/audit')).toBe(false);
});

test('unwraps KYC arrays, claims for five minutes, audits document views, and rejects with a reason', async ({ page }) => {
  const state = await installMockApi(page, 'kycReviewer');
  await page.route('https://media.test/**', async (route) => {
    if (route.request().url().endsWith('.mp4')) {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
    });
  });
  await login(page, state);

  await expect(page.getByText(KYC_ID, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Claim available' }).click();
  await expect(page.getByRole('link', { name: 'Review claimed' })).toBeVisible();
  await expect(page.getByLabel(/Claim lock \d+ minutes \d+ seconds remaining/)).toBeVisible();
  expect(
    state.requests.some(
      (request) => request.path === '/ops/kyc' && request.query.claim === 'true',
    ),
  ).toBe(true);

  await page.getByRole('link', { name: 'Review claimed' }).click();
  await expect(page).toHaveURL(new RegExp(`/ops/kyc/${KYC_ID}$`), { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Submitted documents' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('img', { name: 'Front of ID', exact: true })).toHaveAttribute(
    'src',
    'https://media.test/front.png',
  );
  await expect(page.getByRole('img', { name: 'Back of ID', exact: true })).toHaveAttribute(
    'src',
    'https://media.test/back.png',
  );
  await expect(page.getByRole('img', { name: 'Selfie', exact: true })).toHaveAttribute(
    'src',
    'https://media.test/selfie.png',
  );
  await expect(page.getByLabel('Liveness video', { exact: true })).toHaveAttribute(
    'controlslist',
    'nodownload',
  );
  await expect(page.getByRole('link', { name: /download/i })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Applicant details' })).toBeVisible();
  await expect(page.getByText('Rahim Uddin', { exact: true })).toBeVisible();
  await expect(page.getByText('+8801712345678', { exact: true })).toBeVisible();
  await expect(page.getByText('1990123456789', { exact: true })).toBeVisible();
  await expect(
    page.getByText('House 12, Road 5, Dhanmondi, Dhaka', { exact: true }),
  ).toBeVisible();

  await page.setInputFiles('#kyc-upload-front', {
    name: 'front.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  });
  await expect(page.getByRole('img', { name: 'Front of ID', exact: true })).toHaveAttribute(
    'src',
    'https://media.test/replaced-front.png',
    { timeout: 15_000 },
  );
  const uploadRequest = state.requests.find(
    (request) => request.path.endsWith('/documents') && request.query.slot === 'front',
  );
  expect(uploadRequest?.method).toBe('POST');
  const initialDocumentViews = state.kycViews;
  expect(initialDocumentViews).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Reject KYC' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason code', { exact: true }).selectOption('UNREADABLE');
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(page.getByText('KYC rejected', { exact: true })).toBeVisible();
  await expect(page.getByText('rejected', { exact: true }).first()).toBeVisible();
  expect(state.kycViews).toBeGreaterThan(initialDocumentViews);
  const decision = state.requests.find((request) => request.path.endsWith('/decide'));
  expect(decision?.body).toEqual({ decision: 'reject', reasonCode: 'UNREADABLE' });
});

test('requires a different senior operator to claim and approve a proposed ban', async ({ page }) => {
  const state = await installMockApi(page, 'seniorModerator');
  await login(page, state);

  await page.getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dismiss', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Warn', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Suspend', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delist', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Propose ban', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason code', { exact: true }).fill('FRAUD_CONFIRMED');
  await dialog.getByRole('button', { name: 'Propose ban', exact: true }).click();
  await expect(page.getByText('202 pending_second_approval', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Awaiting second approval' })).toBeDisabled();

  state.moderationCase.lockUntil = iso(-1000);
  await logout(page);
  state.operatorId = SECOND_OPERATOR;
  await login(page, state);
  await page.getByLabel('Status', { exact: true }).selectOption('claimed');
  await page.getByRole('button', { name: 'Claim', exact: true }).click();
  await page.getByRole('button', { name: 'Approve ban', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason code', { exact: true }).fill('SECOND_REVIEW_CONFIRMED');
  await dialog.getByRole('button', { name: 'Apply ban', exact: true }).click();
  await expect(page.getByText('ban_applied', { exact: true })).toBeVisible();

  const actions = state.requests.filter((request) => request.path.endsWith('/action'));
  expect(actions).toHaveLength(2);
  expect(actions[1]?.body).toMatchObject({
    action: 'ban',
    reasonCode: 'SECOND_REVIEW_CONFIRMED',
  });
});

test('shows all SLA states and saves a senior appeal decision', async ({ page }) => {
  const state = await installMockApi(page, 'seniorModerator');
  await login(page, state);
  await page.getByRole('link', { name: 'Appeals', exact: true }).click();

  await expect(page.getByText(/On track · due/)).toBeVisible();
  await expect(page.getByText(/80% SLA · due/)).toBeVisible();
  await expect(page.getByText(/SLA breached ·/)).toBeVisible();

  await page.getByRole('button', { name: 'Decide', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('reverse', { exact: true }).check();
  const reason = 'Evidence supports reversing the enforcement action.';
  await dialog.getByLabel('Decision reason', { exact: true }).fill(reason);
  await dialog.getByRole('button', { name: 'Save decision' }).click();
  await expect(page.getByText('Appeal decision saved.', { exact: true })).toBeVisible();

  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('decided');
  await expect(page.getByText(reason, { exact: true })).toBeVisible();
  await expect(page.getByText('reverse', { exact: true })).toBeVisible();
  const decision = state.requests.find((request) => request.path.endsWith('/decide'));
  expect(decision?.body).toEqual({ outcome: 'reverse', reason });
});

test('loads support threads and sends an editable canned reply', async ({ page }) => {
  const state = await installMockApi(page, 'moderator');
  await login(page, state);
  await page.getByRole('link', { name: 'Support', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Payment needs review' })).toBeVisible();
  await expect(page.getByText('The payment reference is PAY-1001.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Investigating', exact: true }).click();
  const reply = page.getByLabel('Reply', { exact: true });
  await expect(reply).toHaveValue(/investigating this issue/);
  const editedReply = 'We investigated PAY-1001 and restored the missing order.';
  await reply.fill(editedReply);
  await page.getByRole('button', { name: 'Send reply', exact: true }).click();

  await expect(page.getByText(editedReply, { exact: true })).toBeVisible();
  await expect(page.getByText('Reply sent.', { exact: true })).toBeVisible();
  const request = state.requests.find((item) => item.path.endsWith('/reply'));
  expect(request?.body).toEqual({ body: editedReply });
  expect(state.tickets[0]?.status).toBe('pending');
});

test('applies audit filters and exposes the read-only hash chain details', async ({ page }) => {
  const state = await installMockApi(page, 'superadmin');
  await login(page, state);

  await page.getByLabel('Entity type', { exact: true }).fill('kycSubmission');
  await page.getByLabel('Entity ID', { exact: true }).fill(ENTITY_ID);
  await page.getByLabel('From', { exact: true }).fill('2020-01-01');
  await page.getByLabel('To', { exact: true }).fill('2099-01-01');
  await page.getByLabel('Limit', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();

  await expect(page.getByText('kyc.document_view', { exact: true })).toBeVisible();
  await expect(page.getByText('config.update', { exact: true })).toHaveCount(0);
  const filteredRequest = state.requests.filter((request) => request.path === '/ops/audit').pop();
  expect(filteredRequest?.query).toMatchObject({
    entityType: 'kycSubmission',
    entityId: ENTITY_ID,
    from: '2020-01-01',
    to: '2099-01-01',
    limit: '25',
  });

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await expect(page.getByText('Previous hash', { exact: true })).toBeVisible();
  await expect(page.getByText('GENESIS', { exact: true })).toBeVisible();
  await expect(page.getByText('hash-kyc', { exact: true })).toBeVisible();
  await expect(page.getByText(/"document": "front"/)).toBeVisible();
});

test('saves platform configuration and a new boost package without changing existing IDs', async ({ page }) => {
  const state = await installMockApi(page, 'superadmin');
  await login(page, state);
  await page.getByRole('link', { name: 'Configuration', exact: true }).click();

  await page.getByLabel('Web', { exact: true }).fill('2.0.0');
  await expect(page.locator('#package-id-0')).toHaveValue('starter');
  await expect(page.locator('#package-id-0')).not.toBeEditable();
  await page.getByRole('button', { name: 'Add new package', exact: true }).click();
  await page.locator('#package-id-1').fill('premium');
  await page.locator('#package-name-1').fill('Premium boost');
  await page.locator('#package-duration-1').fill('30');
  await page.locator('#package-price-1').fill('750');
  await page.getByRole('combobox', { name: 'Placement', exact: true }).nth(1).selectOption('home');
  await page.getByRole('button', { name: 'Save all configuration', exact: true }).click();

  await expect(page.getByText('Configuration saved.', { exact: true })).toBeVisible();
  const update = state.requests.find((request) => request.method === 'PUT');
  expect(update?.body).toMatchObject({
    minVersion: { web: '2.0.0' },
    boostPackages: [
      { id: 'starter' },
      {
        id: 'premium',
        name: 'Premium boost',
        durationDays: 30,
        priceBdt: 750,
        placement: 'home',
        active: true,
      },
    ],
  });
  await expect(page.locator('#package-id-1')).toHaveValue('premium');
  await expect(page.locator('#package-id-1')).not.toBeEditable();
});
