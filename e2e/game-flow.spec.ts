import { test, expect } from '@playwright/test';

test.describe('RookZen two-browser E2E with mid-game refresh', () => {
  test('invite link, join, several moves, chat message, mid-game refresh, and resign', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const errorsA: string[] = [];
    const errorsB: string[] = [];
    pageA.on('pageerror', (err) => errorsA.push(err.message));
    pageB.on('pageerror', (err) => errorsB.push(err.message));
    pageA.on('console', (msg) => {
      if (msg.type() === 'error') errorsA.push(msg.text());
    });
    pageB.on('console', (msg) => {
      if (msg.type() === 'error') errorsB.push(msg.text());
    });

    try {
      // 1. Alice visits landing page and creates a 5+0 invite game as White
      await pageA.goto('/');
      await expect(pageA.getByRole('heading', { name: /Play real chess/i })).toBeVisible();
      await pageA.getByRole('link', { name: /Invite a friend/i }).click();
      await pageA.getByRole('button', { name: 'white', exact: true }).click();
      await pageA.getByRole('button', { name: /Create invite link/i }).click();

      await pageA.waitForURL(/\/game\/.+/);
      const inviteUrl = await pageA.getByLabel('Invite link').inputValue();
      expect(inviteUrl).toContain('/join/');

      // 2. Bob joins using the single invite link in a separate browser context
      await pageB.goto(inviteUrl);
      await pageB.waitForURL(/\/game\/.+/);

      // Both players should see White to move
      await expect(pageA.getByText(/White to move/i).first()).toBeVisible();
      await expect(pageB.getByText(/White to move/i).first()).toBeVisible();

      // 3. Play several moves: 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
      const playMove = async (
        page: typeof pageA,
        otherPage: typeof pageA,
        from: string,
        to: string,
        nextTurnRegex: RegExp,
        expectedMoves: number,
      ) => {
        // Wait briefly for piece slide animation (140ms) to settle before clicking
        await page.waitForTimeout(180);
        await page.locator(`[data-square="${from}"]`).click();
        await page.locator(`[data-square="${to}"]`).click();
        await expect(otherPage.getByRole('button', { name: `Moves (${expectedMoves})` })).toBeVisible();
        await expect(otherPage.getByText(nextTurnRegex).first()).toBeVisible();
      };

      await playMove(pageA, pageB, 'e2', 'e4', /Black to move/i, 1);
      await playMove(pageB, pageA, 'e7', 'e5', /White to move/i, 2);
      await playMove(pageA, pageB, 'g1', 'f3', /Black to move/i, 3);
      await playMove(pageB, pageA, 'b8', 'c6', /White to move/i, 4);
      await playMove(pageA, pageB, 'f1', 'c4', /Black to move/i, 5);
      await playMove(pageB, pageA, 'f8', 'c5', /White to move/i, 6);
      await expect(pageA.getByRole('button', { name: /Moves \(6\)/i })).toBeVisible();
      await expect(pageB.getByRole('button', { name: /Moves \(6\)/i })).toBeVisible();

      // 4. Send a chat message from Alice and confirm Bob sees it
      await pageA.getByLabel('Send a chat message').fill('Good luck!');
      await pageA.getByLabel('Send message').click();
      await expect(pageB.getByText('Good luck!')).toBeVisible();

      // 5. Mid-game refresh on Alice's browser — state, moves, and chat must persist!
      await pageA.reload();
      await expect(pageA.getByText(/White to move/i).first()).toBeVisible();
      await expect(pageA.getByRole('button', { name: /Moves \(6\)/i })).toBeVisible();
      await expect(pageA.getByText('Good luck!')).toBeVisible();

      // 6. Resign game & verify game over state on both browsers
      await pageA.getByRole('button', { name: 'Resign game' }).click();
      await pageA.getByRole('button', { name: 'Confirm' }).click();
      await expect(pageA.getByText(/Black.*won/i).first()).toBeVisible();
      await expect(pageB.getByText(/Black.*won/i).first()).toBeVisible();
      await expect(pageA.getByText(/Resignation/i).first()).toBeVisible();

      expect(errorsA).toEqual([]);
      expect(errorsB).toEqual([]);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
