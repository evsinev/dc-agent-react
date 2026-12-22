import { type Page, expect, test } from '@playwright/test';

// The mock keeps one state for all tests: only one run may be active.
test.describe.configure({ mode: 'serial' });

const DEFAULTS = 'defaults: { activate: HANGUP, verify: { stable: 5s } }\n';
const ONE_OFF = `title: Update <b>api</b>\n${DEFAULTS}steps:\n  - update: deploy-agent-2\n`;
const PASTED = `title: Pasted\n${DEFAULTS}steps:\n  - update: deploy-agent-1\n    activate: STOP_START\n    verify: { stable: 30s }\n  - pause: "Look at it"\n  - update: deploy-agent-2\n  - start: deploy-agent-3\n`;

function link(yaml: string): string {
  return `/dc-operator/rollouts/one-off#y=${Buffer.from(yaml).toString('base64url')}`;
}

async function countRuns(page: Page): Promise<() => number> {
  let started = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/rollout/run')) {
      started += 1;
    }
  });
  return () => started;
}

test('the list shows statuses and what a one-off run has left behind', async ({ page }) => {
  await page.goto('/dc-operator/');
  await page.getByRole('link', { name: 'Rollouts' }).click();

  await expect(page.getByRole('heading', { name: 'Rollouts', level: 1 })).toBeVisible();
  await expect(page.getByText('Drift: 2 of 3')).toBeVisible();
  await expect(page.getByText('Invalid file')).toBeVisible();
  await expect(page.getByText('A one-off rollout may have left services stopped')).toBeVisible();
  await expect(page.getByText('A restart of the operator has interrupted a one-off rollout')).toBeVisible();
  await expect(page.getByText('not done: start deploy-agent-1 (deploy-agent on sandbox-1)')).toBeVisible();

  await page.getByRole('tab', { name: 'One-off history' }).click();
  await expect(page.getByRole('table', { name: 'Runs' }).getByText('Restart of billing')).toBeVisible();
});

test('a rollout is read from top to bottom, runs, pauses and finishes', async ({ page }) => {
  const started = await countRuns(page);
  await page.goto('/dc-operator/rollouts');
  await page.getByRole('link', { name: 'deploy-agents' }).click();

  await expect(page.getByRole('heading', { name: 'What changes' })).toBeVisible();
  await expect(page.getByText('+  example/deploy-agent:1.4.2')).toBeVisible();
  expect(started()).toBe(0);

  await page.getByRole('button', { name: 'Run: update 2 apps' }).click();
  await expect(page).toHaveURL(/\/rollouts\/runs\//);
  await expect(page.getByText('Look at the deploys')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByText('2 updated, 1 skipped')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0);

  await page.getByRole('link', { name: 'deploy-agents' }).click();
  await page.getByRole('tab', { name: 'Runs' }).click();
  await expect(page.getByText('2 updated, 1 skipped')).toBeVisible();
});

test('an invalid file says where and how to fix it', async ({ page }) => {
  await page.goto('/dc-operator/rollouts/git/billing');

  await expect(page.getByText("line 4: No app 'biling-api' in apps/; similar: billing-api")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy for the agent' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Run/ })).toHaveCount(0);
});

test('a link only opens a preview, is cleaned from the address and survives a reload', async ({ page }) => {
  const started = await countRuns(page);
  await page.goto(link(ONE_OFF));

  // the title is text of somebody else, not markup
  await expect(page.getByRole('heading', { name: 'Update <b>api</b>' })).toBeVisible();
  await expect(page.getByText('This YAML is not from git')).toBeVisible();
  // the plan is of this YAML
  await expect(page.getByRole('table', { name: 'Order' }).getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('table', { name: 'Order' }).getByText('deploy-agent-2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run: update 1 app' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  expect(started()).toBe(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Update <b>api</b>' })).toBeVisible();

  await page.goto('/dc-operator/rollouts/one-off#y=%%%');
  await expect(page.getByText('The link is damaged')).toBeVisible();
});

test('a pasted YAML runs as it is, is stopped, and only the rest is offered', async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  page.on('request', (request) => {
    if (/\/rollout\/(preview|run)$/.test(request.url())) {
      bodies.push(request.postDataJSON());
    }
  });
  await page.goto('/dc-operator/rollouts/one-off');
  await page.getByRole('textbox', { name: 'YAML' }).fill(PASTED);
  const answer = page.waitForResponse('**/api/rollout/preview');
  await page.getByRole('button', { name: 'Preview' }).click();
  const { previewId } = await (await answer).json();
  const first = page.getByRole('table', { name: 'Order' }).getByRole('row').nth(1);
  await expect(first).toContainText('svc -d, write files, svc -u');
  await expect(first).toContainText('runs 30s');
  await page.getByRole('button', { name: 'Run: update 2 apps, start 1 app' }).click();

  await expect(page.getByText('Look at it')).toBeVisible();
  await expect(page.getByText('Start deploy-agent-3 on sandbox-3')).toBeVisible();
  expect(bodies[0]).toEqual({ yaml: PASTED });
  expect(bodies.at(-1)).toEqual({ previewId });

  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('Stopped by you, the rest was not started')).toBeVisible();

  await page.getByRole('button', { name: 'Preview the rest' }).click();
  await expect(page.getByRole('heading', { name: 'Continue: Pasted' })).toBeVisible();
  const order = page.getByRole('table', { name: 'Order' });
  await expect(order.getByText('deploy-agent-2')).toBeVisible();
  await expect(order.getByText('deploy-agent-1')).toHaveCount(0);
});

test('settings of a task are used, and kept for the rest', async ({ page }) => {
  const tasks = 'tasks: { deploy-agent: { activate: TERMINATE, verify: { stable: 40s } } }\n';
  await page.goto(link(`title: Tasks\n${DEFAULTS}${tasks}steps:\n  - pause: First\n  - update: deploy-agent-2\n`));
  const order = page.getByRole('table', { name: 'Order' });
  await expect(order).toContainText('svc -t');
  await expect(order).toContainText('runs 40s');
  await page.getByRole('button', { name: /^Run: / }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Preview the rest' }).click();

  await expect(page.getByRole('heading', { name: 'Continue: Tasks' })).toBeVisible();
  await expect(order).toContainText('svc -t');
  await expect(order).toContainText('runs 40s');
});

test('a run is followed while the answer to Continue is late', async ({ page }) => {
  let release = () => {};
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  let isFirst = true;
  await page.route('**/api/rollout/run/continue', async (route) => {
    const response = await route.fetch();
    if (!isFirst) {
      await route.fulfill({ response });
      return;
    }
    isFirst = false;
    await late;
    await route.abort();
  });
  await page.goto(
    link(
      `title: Late\n${DEFAULTS}steps:\n  - pause: First\n  - update: deploy-agent-2\n  - pause: Second\n  - update: deploy-agent-1\n`,
    ),
  );
  await page.getByRole('button', { name: /^Run: / }).click();
  const next = page.getByRole('button', { name: 'Continue' });
  await next.click();

  // the second pause has a button of its own
  await expect(page.getByText('a new process runs', { exact: true })).toBeVisible({ timeout: 15_000 });
  await next.click();
  await expect(page.getByText('2 updated')).toBeVisible({ timeout: 15_000 });
  // it is about the first pause, not about what is on the screen
  // a finished run is not polled any more: this request is made after the lost answer is handled
  const handled = page.waitForRequest('**/api/rollout/run/view');
  release();
  await handled;
  await expect(page.getByText('Could not connect to the server')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a failed run names the service it may have left stopped', async ({ page }) => {
  await page.goto('/dc-operator/rollouts/runs/20261221-101500-0a1b2c3d');

  await expect(page.getByText('may be stopped by this run')).toBeVisible();
  await expect(page.getByRole('link', { name: 'deploy-agent on sandbox-1' })).toHaveAttribute(
    'href',
    /\/services\/sandbox-1\/deploy-agent$/,
  );
});

test('a lost answer to Run is not "not started", and the run page follows again after an outage', async ({ page }) => {
  // the operator gets the request, the browser does not get the answer
  await page.route('**/api/rollout/run', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.goto(link(PASTED));
  await page.getByRole('button', { name: /^Run: / }).click();

  await expect(page.getByText('It is not known whether the run has started')).toBeVisible();
  await expect(page.getByText('Not started', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Run: / })).toBeDisabled();
  // it is not forgotten with the tab
  await page.getByRole('tab', { name: 'YAML' }).click();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByText('It is not known whether the run has started')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Run: / })).toBeDisabled();

  let isDown = true;
  let failure = 502;
  await page.route('**/api/rollout/run/view', (route) =>
    isDown ? route.fulfill({ status: failure, body: '<html>No</html>' }) : route.continue(),
  );
  await page.getByRole('link', { name: 'Pasted' }).click();
  await expect(page.getByText('Failed to load the run')).toBeVisible();
  isDown = false;
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 15_000 });

  isDown = true;
  failure = 429;
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('The operator does not answer')).toBeVisible();
  isDown = false;
  await expect(page.getByRole('alert').filter({ hasText: 'Done' }).or(page.getByText('2 updated')).first()).toBeVisible(
    {
      timeout: 25_000,
    },
  );
  await expect(page.getByText('The operator does not answer')).toHaveCount(0);
});
