import { test, expect } from '@playwright/test';

test.describe('KAASU Auth, PWA & Mobile-First Smoke Suite', () => {
  test('redirects unauthenticated users from /home to /login screen', async ({ page }) => {
    await page.goto('/home');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Sign in to Kaasu' })).toBeVisible();
    await expect(page.getByLabel(/Email Address/i)).toBeVisible();
    await expect(page.getByLabel(/^Password/i)).toBeVisible();
  });

  test('renders registration screen without horizontal overflow', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByText('Create your account')).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('serves valid PWA manifest and offline fallback page', async ({ page, request }) => {
    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.short_name).toBe('KAASU');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0a0a0a');

    await page.goto('/offline');
    await expect(page.getByText('You are offline')).toBeVisible();
  });
});
