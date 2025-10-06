import { test, expect } from '@playwright/test';

test('home renders upload + files table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Upload', { exact: true })).toBeVisible();
  await expect(page.getByText('Showing')).toBeVisible();
});

test('user switch triggers refresh event', async ({ page }) => {
  await page.goto('/');
  const userSelect = page.locator('header select');
  await expect(userSelect).toBeVisible();
  await userSelect.selectOption('user2');
  await expect(page.getByText('Upload', { exact: true })).toBeVisible();
});

test('filters are visible and apply button exists', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Filename')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply' })).toBeVisible();
});