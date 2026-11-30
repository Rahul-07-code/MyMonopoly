import { expect, test, type Page } from '@playwright/test';

function attachQualityListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  page.on('requestfailed', (req) => {
    // Ignore aborted requests during navigation/reload
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') {
      failedRequests.push(`${req.method()} ${req.url()} -> ${req.failure()?.errorText}`);
    }
  });

  return { consoleErrors, pageErrors, failedRequests };
}

test('C & D: Home page hides IP address and How to Play shows all 6 dedicated map rulebooks', async ({ page }) => {
  const q = attachQualityListeners(page);
  await page.goto('/');

  // No private LAN IP displayed on home page
  await expect(page.locator('text=/LAN:\\s*\\d+\\.\\d+/')).toHaveCount(0);

  // Open How to Play
  await page.getByRole('button', { name: /How to Play/i }).click();
  await expect(page.getByTestId('map-rulebook-section')).toBeVisible();

  const mapIds = ['metros', 'india', 'neotokyo', 'island', 'kmitians-only', 'ipl-cricket-universe'];
  for (const id of mapIds) {
    await page.getByTestId(`rulebook-tab-${id}`).click();
    await expect(page.getByTestId(`rulebook-content-${id}`)).toBeVisible();
  }

  // Verify IPL & KMIT specific content
  await page.getByTestId('rulebook-tab-ipl-cricket-universe').click();
  await expect(page.getByTestId('rulebook-content-ipl-cricket-universe')).toContainText(/Powerplay/i);
  await expect(page.getByTestId('rulebook-content-ipl-cricket-universe')).toContainText(/Match Day/i);

  await page.getByTestId('rulebook-tab-kmitians-only').click();
  await expect(page.getByTestId('rulebook-content-kmitians-only')).toContainText(/Chaos/i);

  expect(q.consoleErrors).toEqual([]);
  expect(q.pageErrors).toEqual([]);
  expect(q.failedRequests).toEqual([]);
});

test('A, B & E: Central Roll Dice, Activity Log (no Copy Log), Trade player selection & numpad/keyboard input', async ({ page }) => {
  const q = attachQualityListeners(page);
  await page.goto('/?autostart=1&map=ipl-cricket-universe&seed=2026');

  // Central Roll Dice button is visible directly under dice
  const centerRollBtn = page.getByTestId('center-roll-btn');
  await expect(centerRollBtn).toBeVisible();

  // Copy Log button must be absent, Activity Log present
  await expect(page.getByRole('button', { name: /Copy Log/i })).toHaveCount(0);
  await expect(page.getByTestId('activity-log-panel')).toBeVisible();

  // Roll Dice
  await centerRollBtn.click();
  await expect(page.getByTestId('activity-log-entry').first()).toBeVisible();
  const logText = await page.getByTestId('activity-log-panel').innerText();
  expect(logText).toMatch(/rolled/i);

  // Open Trade Modal
  await page.getByRole('button', { name: /Trade/i }).first().click();
  await expect(page.getByText('Anytime Trading Hub')).toBeVisible();

  // Click a partner card
  const partnerBtns = page.locator('[data-testid^="trade-partner-btn-"]');
  const partnerCount = await partnerBtns.count();
  expect(partnerCount).toBeGreaterThanOrEqual(1);
  await partnerBtns.first().click();
  if (partnerCount > 1) {
    await partnerBtns.nth(1).click();
    await partnerBtns.first().click();
  }

  // Type cash using keyboard, clear with Backspace, test multi-digit & over-balance validation
  const offerCashInput = page.getByTestId('trade-offer-cash');
  await offerCashInput.click();
  await offerCashInput.press('Control+A');
  await offerCashInput.press('Backspace');
  await expect(offerCashInput).toHaveValue('');

  await offerCashInput.pressSequentially('250');
  await expect(offerCashInput).toHaveValue('250');

  // Test over-balance validation
  await offerCashInput.fill('999999');
  await expect(page.getByTestId('trade-offer-cash-error')).toBeVisible();
  await expect(page.getByTestId('trade-submit-btn')).toBeDisabled();

  // Fix back to valid amount & submit trade
  await offerCashInput.fill('100');
  await expect(page.getByTestId('trade-submit-btn')).toBeEnabled();
  await page.getByTestId('trade-submit-btn').click();
  await expect(page.getByTestId('trade-tab-pending')).toBeVisible();

  expect(q.consoleErrors).toEqual([]);
  expect(q.pageErrors).toEqual([]);
  expect(q.failedRequests).toEqual([]);
});

test('G: Real multiplayer room create/join, accidental reload reconnect, Rejoin Previous Game & voluntary leave', async ({ browser }) => {
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  const guestPage = await guestCtx.newPage();

  const hq = attachQualityListeners(hostPage);
  const gq = attachQualityListeners(guestPage);

  // Host creates room on IPL Cricket Universe
  await hostPage.goto('/');
  await hostPage.getByRole('button', { name: /Create Room/i }).click();
  await hostPage.getByTestId('map-card-ipl-cricket-universe').click();
  await hostPage.getByRole('button', { name: /Create Room & Open Lobby/i }).click();

  await expect(hostPage.getByRole('button', { name: /Copy Code/i })).toBeVisible();
  const roomCode = new URL(hostPage.url()).searchParams.get('room') ?? '';
  expect(roomCode.length).toBe(6);

  // Guest joins via room code
  await guestPage.goto(`/?room=${roomCode}`);
  await guestPage.getByPlaceholder(/Enter your name/i).fill('Virat');
  await guestPage.getByRole('button', { name: /Join Room/i }).click();
  await expect(guestPage.getByTestId('room-code-display')).toBeVisible();

  // Guest marks Ready, Host starts game
  await guestPage.getByRole('button', { name: /Ready/i }).click();
  await hostPage.getByRole('button', { name: /Start Game/i }).click();

  await expect(hostPage.getByTestId('activity-log-panel')).toBeVisible();
  await expect(guestPage.getByTestId('activity-log-panel')).toBeVisible();

  // Live synced multiplayer chat: Host sends message -> Guest receives it in real time
  await hostPage.getByTestId('chat-toggle-btn').click();
  await hostPage.getByTestId('chat-input').fill('Hello Virat from IPL table!');
  await hostPage.getByTestId('chat-send-btn').click();

  await guestPage.getByTestId('chat-toggle-btn').click();
  await expect(guestPage.getByTestId('chat-message-list')).toContainText('Hello Virat from IPL table!');

  // Simulate accidental reload by Guest -> chat history restored too
  await guestPage.reload();
  await expect(guestPage.getByTestId('activity-log-panel')).toBeVisible();
  await guestPage.getByTestId('chat-toggle-btn').click();
  await expect(guestPage.getByTestId('chat-message-list')).toContainText('Hello Virat from IPL table!');
  // Disconnect & Reconnect events logged
  await expect(hostPage.getByTestId('activity-log-panel')).toContainText(/reconnected/i);

  // Simulate voluntary Leave Game by Guest -> session cleared, no Rejoin Previous Game banner
  await guestPage.getByRole('button', { name: /Leave Game/i }).click();
  await guestPage.getByRole('button', { name: /Confirm Leave|Leave Match/i }).click();
  await expect(guestPage.getByRole('button', { name: /Create Room/i })).toBeVisible();
  await expect(guestPage.getByTestId('rejoin-previous-game')).toHaveCount(0);

  expect(hq.consoleErrors).toEqual([]);
  expect(hq.pageErrors).toEqual([]);
  expect(gq.consoleErrors).toEqual([]);
  expect(gq.pageErrors).toEqual([]);

  await hostCtx.close();
  await guestCtx.close();
});

test('H & I: All 6 maps load cleanly on desktop and mobile with no broken images or overflow', async ({ page }) => {
  const q = attachQualityListeners(page);
  const maps = ['metros', 'india', 'neotokyo', 'island', 'kmitians-only', 'ipl-cricket-universe'];

  for (const mapId of maps) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?autostart=1&map=${mapId}&seed=101`);
    await expect(page.locator(`[data-map-id="${mapId}"]`)).toBeVisible();

    // Check no broken visible images
    const brokenImages = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img'))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);
    });
    expect(brokenImages).toEqual([]);

    // Mobile viewport check (no horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  }

  expect(q.consoleErrors).toEqual([]);
  expect(q.pageErrors).toEqual([]);
  expect(q.failedRequests).toEqual([]);
});
