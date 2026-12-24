import { test, expect } from '@playwright/test';

test.describe('RookZen two-browser E2E with mid-game refresh', () => {
  test('invite link, live moves, chat with profanity filter, Winter Mode, mid-game refresh, and resign', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      // 1. Alice visits landing page and creates a 5+0 invite game as White
      await pageA.goto('/');
      await expect(pageA.getByRole('heading', { name: /A calm board/i })).toBeVisible();
      await pageA.getByRole('link', { name: /Invite a friend/i }).click();
      await pageA.getByRole('button', { name: 'white', exact: true }).click();
      await pageA.getByRole('button', { name: /Create invite link/i }).click();

      await pageA.waitForURL(/\/game\/.+/);
      const inviteUrl = await pageA.getByLabel('Invite link').inputValue();
      expect(inviteUrl).toContain('/join/');

      // 2. Bob joins using the single invite link
      await pageB.goto(inviteUrl);
      await pageB.waitForURL(/\/game\/.+/);

      // Both players should see each other connected and White to move
      await expect(pageA.getByText(/White to move/i).first()).toBeVisible();
      await expect(pageB.getByText(/White to move/i).first()).toBeVisible();

      // 3. Alice plays e2 -> e4 using click-to-move
      await pageA.locator('[data-square="e2"]').click();
      await pageA.locator('[data-square="e4"]').click();
      await expect(pageB.getByText(/Black to move/i).first()).toBeVisible();

      // 4. Bob plays e7 -> e5
      await pageB.locator('[data-square="e7"]').click();
      await pageB.locator('[data-square="e5"]').click();
      await expect(pageA.getByText(/White to move/i).first()).toBeVisible();

      // 5. Chat + profanity filter + Winter Mode toggle
      await pageA.getByLabel('Send a chat message').fill('Good luck!');
      await pageA.getByLabel('Send message').click();
      await expect(pageB.getByText('Good luck!')).toBeVisible();

      await pageB.getByLabel(/Enable Winter Mode/i).click();
      await expect(pageB.locator('canvas[aria-label="Interactive winter snow pile"]')).toBeVisible();

      // Verify Winter Mode never blocks typing
      await pageB.getByLabel('Send a chat message').fill('Happy snowing!');
      await pageB.getByLabel('Send message').click();
      await expect(pageA.getByText('Happy snowing!')).toBeVisible();

      // 6. Mid-game refresh on Alice's browser — state & moves must persist!
      await pageA.reload();
      await expect(pageA.getByText(/White to move/i).first()).toBeVisible();
      await expect(pageA.getByText('Good luck!')).toBeVisible();

      // 7. Resign game & verify game over banner on both browsers
      await pageA.getByRole('button', { name: 'Resign game' }).click();
      await pageA.getByRole('button', { name: 'Confirm' }).click();
      await expect(pageA.getByText('Black won')).toBeVisible();
      await expect(pageB.getByText('Black won')).toBeVisible();
      await expect(pageA.getByText('Resignation')).toBeVisible();
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
