import { describe, expect, test } from '@rstest/core';
import { isTooLarge, oneOffLink, yamlFromFragment } from './one-off-link';

const YAML = 'title: "Обновление ÿ>?"\nsteps:\n  - update: api-1\n';

function fragmentOf(link: string): string {
  return link.slice(link.indexOf('#'));
}

describe('one-off link', () => {
  test('keeps any text and stays url-safe', () => {
    const link = oneOffLink(YAML);

    expect(link).toContain('/rollouts/one-off#y=');
    expect(fragmentOf(link)).toMatch(/^#y=[A-Za-z0-9_-]+$/);
    expect(yamlFromFragment(fragmentOf(link))).toBe(YAML);
  });

  test('reads what `check-rollout` prints and what base64 with padding gives', () => {
    // base64url of "title: x\n", as Java prints it and as the shell command of the docs without `tr -d =`
    expect(yamlFromFragment('#y=dGl0bGU6IHgK')).toBe('title: x\n');
    expect(yamlFromFragment('#y=dGl0bGU6IHh4Cg==')).toBe('title: xx\n');
  });

  test('another fragment is not a rollout', () => {
    expect(yamlFromFragment('')).toBeUndefined();
    expect(yamlFromFragment('#top')).toBeUndefined();
  });

  test('a damaged link is an error, not an empty form', () => {
    expect(() => yamlFromFragment('#y=')).toThrow('damaged');
    expect(() => yamlFromFragment('#y=%%%')).toThrow('damaged');
    expect(() => yamlFromFragment('#y=_w')).toThrow('UTF-8');
  });

  test('the limit is 32 KiB of UTF-8, as on the operator', () => {
    const largest = 'ы'.repeat(16 * 1024);
    expect(isTooLarge(largest)).toBe(false);
    expect(yamlFromFragment(fragmentOf(oneOffLink(largest)))).toBe(largest);

    expect(isTooLarge(`${largest}a`)).toBe(true);
    expect(() => yamlFromFragment(fragmentOf(oneOffLink(`${largest}a`)))).toThrow('32 KiB');
  });
});
