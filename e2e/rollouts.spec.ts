import { type Page, expect, test } from '@playwright/test';

// The mock keeps one state for all tests: only one run may be active.
test.describe.configure({ mode: 'serial' });

const ONE_OFF = 'title: Restart <b>api</b>\nsteps:\n  - update: deploy-agent-1\n';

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
  await expect(page.getByText('A one-off rollout has left services stopped')).toBeVisible();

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
  await expect(page.getByRole('heading', { name: 'Restart <b>api</b>' })).toBeVisible();
  await expect(page.getByText('This YAML is not from git')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run: update 2 apps' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  expect(started()).toBe(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Restart <b>api</b>' })).toBeVisible();

  await page.goto('/dc-operator/rollouts/one-off#y=%%%');
  await expect(page.getByText('The link is damaged')).toBeVisible();
});

test('a pasted YAML runs, is stopped, and the rest is offered as a new preview', async ({ page }) => {
  await page.goto('/dc-operator/rollouts/one-off');
  await page.getByRole('textbox', { name: 'YAML' }).fill(ONE_OFF);
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('button', { name: 'Run: update 2 apps' }).click();

  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('Stopped by you, the rest was not started')).toBeVisible();

  await page.getByRole('button', { name: 'Preview the rest' }).click();
  await expect(page.getByRole('heading', { name: /Continue: deploy-agent/ })).toBeVisible();
});
