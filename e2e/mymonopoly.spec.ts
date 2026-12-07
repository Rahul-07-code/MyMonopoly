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
  if (!(await hostPage.getByTestId('chat-input').isVisible())) {
    await hostPage.getByTestId('chat-toggle-btn').click();
  }
  await hostPage.getByTestId('chat-input').fill('Hello Virat from IPL table!');
  await hostPage.getByTestId('chat-send-btn').click();

  if (!(await guestPage.getByTestId('chat-message-list').isVisible())) {
    await guestPage.getByTestId('chat-toggle-btn').click();
  }
  await expect(guestPage.getByTestId('chat-message-list')).toContainText('Hello Virat from IPL table!');

  // Simulate accidental reload by Guest -> chat history restored too
  await guestPage.reload();
  await expect(guestPage.getByTestId('activity-log-panel')).toBeVisible();
  if (!(await guestPage.getByTestId('chat-message-list').isVisible())) {
    await guestPage.getByTestId('chat-toggle-btn').click();
  }
  await expect(guestPage.getByTestId('chat-message-list')).toContainText('Hello Virat from IPL table!');
  // Disconnect & Reconnect events logged in center log, NOT duplicated in Table Chat
  await expect(hostPage.getByTestId('activity-log-panel')).toContainText(/reconnected/i);
  await expect(hostPage.getByTestId('chat-message-list')).not.toContainText(/joined the room|left the game|reconnected/i);

  // Simulate voluntary Leave Game by Guest -> session cleared, no Rejoin Previous Game banner
  await guestPage.getByRole('button', { name: /Leave Game/i }).click();
  await guestPage.getByRole('button', { name: /Confirm Leave|Leave Match/i }).click();
  await expect(guestPage.getByRole('button', { name: /Create Room/i })).toBeVisible();
  await expect(guestPage.getByTestId('rejoin-previous-game')).toHaveCount(0);
  await expect(hostPage.getByTestId('chat-message-list')).not.toContainText(/left the game/i);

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

function readPromMetric(body: string, name: string, labelMatch?: string): number {
  for (const line of body.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    if (!line.startsWith(name)) continue;
    if (labelMatch) {
      if (line.includes(labelMatch)) {
        const val = Number(line.split(/\s+/).pop());
        return Number.isFinite(val) ? val : 0;
      }
    } else if (line.startsWith(`${name} `)) {
      const val = Number(line.split(/\s+/).pop());
      return Number.isFinite(val) ? val : 0;
    }
  }
  return 0;
}

test('M: Two real browser sessions update Prometheus /metrics accurately without double-counting reconnects or leaking PII', async ({ browser, request }) => {
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  const guestPage = await guestCtx.newPage();

  const hq = attachQualityListeners(hostPage);
  const gq = attachQualityListeners(guestPage);

  try {
    const beforeRes = await request.get('/metrics');
    expect(beforeRes.status()).toBe(200);
    const beforeBody = await beforeRes.text();
    const beforeRooms = readPromMetric(beforeBody, 'mymonopoly_active_rooms');
    const beforePlayers = readPromMetric(beforeBody, 'mymonopoly_active_players');
    const beforeReconnectSuccess = readPromMetric(
      beforeBody,
      'mymonopoly_player_reconnections_total',
      'status="success"'
    );
    const beforeStarted = readPromMetric(
      beforeBody,
      'mymonopoly_games_started_total',
      'map_id="ipl-cricket-universe"'
    );
    const beforeDice = readPromMetric(
      beforeBody,
      'mymonopoly_dice_rolls_total',
      'map_id="ipl-cricket-universe"'
    );

    const beforeCompleted = readPromMetric(
      beforeBody,
      'mymonopoly_games_completed_total',
      'map_id="ipl-cricket-universe"'
    );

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
    await guestPage.getByPlaceholder(/Enter your name/i).fill('MonitoringGuestPII');
    await guestPage.getByRole('button', { name: /Join Room/i }).click();
    await expect(guestPage.getByTestId('room-code-display')).toBeVisible();

    // Both players active -> verify /metrics incremented active players (+2) and active rooms (+1)
    const lobbyMetricsRes = await request.get('/metrics');
    expect(lobbyMetricsRes.status()).toBe(200);
    const lobbyBody = await lobbyMetricsRes.text();
    expect(readPromMetric(lobbyBody, 'mymonopoly_active_players')).toBe(beforePlayers + 2);
    expect(readPromMetric(lobbyBody, 'mymonopoly_active_rooms')).toBe(beforeRooms + 1);
    expect(lobbyBody).not.toContain('MonitoringGuestPII');
    expect(lobbyBody).not.toContain(roomCode);

    // Start game
    await guestPage.getByRole('button', { name: /Ready/i }).click();
    await hostPage.getByRole('button', { name: /Start Game/i }).click();
    await expect(hostPage.getByTestId('activity-log-panel')).toBeVisible();
    await expect(guestPage.getByTestId('activity-log-panel')).toBeVisible();

    // Simulate real page reload by Guest (reconnect)
    await guestPage.reload();
    await expect(guestPage.getByTestId('activity-log-panel')).toBeVisible();
    await expect(hostPage.getByTestId('activity-log-panel')).toContainText(/reconnected/i);

    // Roll dice on whichever browser holds the current turn (`center-roll-btn` only renders for current roller)
    const hostCanRoll = await hostPage.getByTestId('center-roll-btn').isVisible();
    if (hostCanRoll) {
      await hostPage.getByTestId('center-roll-btn').click();
    } else {
      await guestPage.getByTestId('center-roll-btn').click();
    }
    await expect(hostPage.getByTestId('activity-log-panel')).toContainText(/rolled/i);

    // Check /metrics after reconnect + dice roll
    const liveMetricsRes = await request.get('/metrics');
    expect(liveMetricsRes.status()).toBe(200);
    const liveBody = await liveMetricsRes.text();
    expect(readPromMetric(liveBody, 'mymonopoly_active_players')).toBe(beforePlayers + 2);
    expect(
      readPromMetric(liveBody, 'mymonopoly_player_reconnections_total', 'status="success"')
    ).toBe(beforeReconnectSuccess + 1);
    expect(
      readPromMetric(liveBody, 'mymonopoly_games_started_total', 'map_id="ipl-cricket-universe"')
    ).toBe(beforeStarted + 1);
    expect(
      readPromMetric(liveBody, 'mymonopoly_dice_rolls_total', 'map_id="ipl-cricket-universe"')
    ).toBe(beforeDice + 1);
    expect(liveBody).not.toContain('MonitoringGuestPII');
    expect(liveBody).not.toContain(roomCode);

    // Guest forfeits cleanly -> match ends on Host screen and completion metric increments
    await guestPage.getByRole('button', { name: /Leave Game/i }).click();
    await guestPage.getByRole('button', { name: /Confirm Leave|Leave Match/i }).click();
    await expect(guestPage.getByRole('button', { name: /Create Room/i })).toBeVisible();

    const afterMetricsRes = await request.get('/metrics');
    expect(afterMetricsRes.status()).toBe(200);
    const afterBody = await afterMetricsRes.text();
    expect(
      readPromMetric(afterBody, 'mymonopoly_games_completed_total', 'map_id="ipl-cricket-universe"')
    ).toBe(beforeCompleted + 1);

    expect(hq.consoleErrors).toEqual([]);
    expect(hq.pageErrors).toEqual([]);
    expect(gq.consoleErrors).toEqual([]);
    expect(gq.pageErrors).toEqual([]);
  } finally {
    await hostCtx.close();
    await guestCtx.close();
  }
});

test('L: Desktop 3-column layout renders 100vh without clipping, keeps chat & properties visible, and preserves square board', async ({ page }) => {
  const q = attachQualityListeners(page);
  for (const vp of [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto('/?autostart=1&map=metros&seed=4242');

    // Full-viewport 100vh with zero scrolling
    const layoutMetrics = await page.evaluate(() => {
      const board = document.querySelector('[data-map-id="metros"]') as HTMLElement | null;
      const rect = board?.getBoundingClientRect();
      return {
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        boardRect: rect
          ? {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
            }
          : null,
      };
    });

    expect(layoutMetrics.scrollHeight).toBeLessThanOrEqual(layoutMetrics.innerHeight + 2);
    expect(layoutMetrics.scrollWidth).toBeLessThanOrEqual(layoutMetrics.innerWidth + 2);
    expect(layoutMetrics.boardRect).not.toBeNull();
    const br = layoutMetrics.boardRect!;
    expect(Math.abs(br.width - br.height)).toBeLessThanOrEqual(2);
    expect(br.top).toBeGreaterThanOrEqual(0);
    expect(br.bottom).toBeLessThanOrEqual(layoutMetrics.innerHeight + 1);
    expect(br.left).toBeGreaterThanOrEqual(0);
    expect(br.right).toBeLessThanOrEqual(layoutMetrics.innerWidth + 1);

    // Left sidebar always-open chat + Right sidebar Create Trade & My Properties + Center Hub visible simultaneously
    await expect(page.getByTestId('chat-input')).toBeVisible();
    await expect(page.getByTestId('chat-message-list')).toBeVisible();
    await expect(page.getByTestId('rightpanel-trade-btn')).toBeVisible();
    await expect(page.getByLabel('My Properties')).toBeVisible();
    await expect(page.getByTestId('center-roll-btn')).toBeVisible();
    await expect(page.getByTestId('activity-log-panel')).toBeVisible();

    // Verify all 4 corners + 4 sides sit 100% inside viewport without clipping, and tile artwork is unobstructed & bold
    const geometryCheck = await page.evaluate(() => {
      const tileIds = [0, 5, 10, 15, 20, 25, 30, 35];
      const cornerClipped = tileIds.some((id) => {
        const el = document.querySelector(`[data-testid="board-tile-${id}"]`);
        if (!el) return true;
        const r = el.getBoundingClientRect();
        return r.top < 0 || r.left < 0 || r.bottom > window.innerHeight + 1 || r.right > window.innerWidth + 1;
      });
      const propTile = document.querySelector('[data-testid="board-tile-1"]');
      const img = propTile?.querySelector('img') ?? null;
      const nameSpan = propTile?.querySelector('span[title]') ?? null;
      const imgOpacity = img ? getComputedStyle(img).opacity : '0';
      const imgRect = img?.getBoundingClientRect();
      const nameRect = nameSpan?.getBoundingClientRect();
      const nameWeight = nameSpan ? Number(getComputedStyle(nameSpan).fontWeight) : 0;
      const overlaps = Boolean(
        imgRect &&
          nameRect &&
          !(
            nameRect.bottom <= imgRect.top + 1 ||
            nameRect.top >= imgRect.bottom - 1 ||
            nameRect.right <= imgRect.left + 1 ||
            nameRect.left >= imgRect.right - 1
          )
      );
      const jailTile = document.querySelector('[data-testid="board-tile-10"]');
      const jailSvg = jailTile?.querySelector('[role="img"] svg') ?? null;
      const jailHasJailWord = /\bJail\b/i.test(jailTile?.textContent ?? '');
      return { cornerClipped, imgOpacity, nameWeight, overlaps, hasJailSvg: Boolean(jailSvg), jailHasJailWord };
    });

    expect(geometryCheck.cornerClipped).toBe(false);
    expect(geometryCheck.hasJailSvg).toBe(true);
    expect(geometryCheck.jailHasJailWord).toBe(false);
    expect(Number(geometryCheck.imgOpacity)).toBeGreaterThanOrEqual(0.95);
    expect(geometryCheck.nameWeight).toBeGreaterThanOrEqual(800);
    expect(geometryCheck.overlaps).toBe(false);

    // Confirm top-left sidebar room card height never jumps or flickers when hovering across tiles
    const cardBeforeHover = await page.getByTestId('left-room-card').boundingBox();
    expect(cardBeforeHover).not.toBeNull();
    await page.getByTestId('board-tile-1').hover();
    await page.getByTestId('board-tile-24').hover();
    const cardAfterHover = await page.getByTestId('left-room-card').boundingBox();
    expect(cardAfterHover).not.toBeNull();
    expect(Math.abs(cardAfterHover!.height - cardBeforeHover!.height)).toBeLessThanOrEqual(0.5);

    // Trigger dice roll and confirm board height stays strictly locked (no elongation/shift)
    await page.getByTestId('center-roll-btn').click();
    await expect(page.getByTestId('activity-log-panel')).toContainText(/rolled/i);
    const afterRollRect = await page.evaluate(() => {
      const board = document.querySelector('[data-map-id="metros"]') as HTMLElement | null;
      const r = board?.getBoundingClientRect();
      return r ? { width: r.width, height: r.height } : null;
    });
    expect(afterRollRect).not.toBeNull();
    expect(Math.abs(afterRollRect!.height - br.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterRollRect!.width - afterRollRect!.height)).toBeLessThanOrEqual(2);
  }

  expect(q.consoleErrors).toEqual([]);
  expect(q.pageErrors).toEqual([]);
  expect(q.failedRequests).toEqual([]);
});
