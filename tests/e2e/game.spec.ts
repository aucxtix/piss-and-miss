import { expect, test } from '@playwright/test';

test.describe('PISS & MISS End-to-End Browser Suite', () => {
  test('Full campaign gameplay loop: menu, world map, aim, miss, restart, pause, win, reload save, mute', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith('http://127.0.0.1')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');
    await expect(page.getByText('PISS & MISS')).toBeVisible();
    await expect(page.getByText('100% FREE ARCADE')).toBeVisible();

    // Check World Map & Level Select
    await page.getByTestId('menu-worlds-btn').click();
    await expect(page.getByTestId('world-card-1')).toBeVisible();
    await expect(page.getByTestId('world-card-10')).toBeDisabled();
    await page.getByTestId('world-card-1').click();
    await expect(page.getByTestId('level-card-1')).toBeVisible();
    await page.getByTestId('level-card-1').click();

    // Verify Phaser Canvas & HUD on Level 1
    const canvas = page.locator('[data-testid="phaser-container"] canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(400);
    expect(box!.height).toBeGreaterThan(250);

    await expect(page.getByTestId('hud-level-title')).toContainText('Pehla Nishana');
    await expect(page.getByTestId('hud-shots-left')).toHaveText('8/8');
    await expect(page.getByTestId('voice-subtitle')).toBeVisible();

    // Test aiming direction change
    const beforeAngle = await page.getByTestId('hud-angle').textContent();
    await page.getByLabel('Aim Left').click();
    const afterAngle = await page.getByTestId('hud-angle').textContent();
    expect(afterAngle).not.toBe(beforeAngle);

    // Test firing a short miss shot via pointer charge button (bounces cleanly on ground!)
    const fireBtn = page.getByTestId('fire-charge-btn');
    await fireBtn.dispatchEvent('pointerdown');
    await page.waitForTimeout(90);
    await fireBtn.dispatchEvent('pointerup');
    await expect(page.getByTestId('hud-shots-left')).toHaveText('7/8', { timeout: 6000 });

    // Test Restart resets shots back to 8/8
    await page.getByTestId('hud-restart-btn').click();
    await expect(page.getByTestId('hud-shots-left')).toHaveText('8/8');

    // Test Pause & Resume
    await page.getByTestId('hud-pause-btn').click();
    await expect(page.getByTestId('pause-modal')).toBeVisible();
    await page.getByTestId('pause-resume-btn').click();
    await expect(page.getByTestId('pause-modal')).toBeHidden();

    // Test Mute toggle
    await page.getByTestId('hud-mute-btn').click();
    await page.getByTestId('hud-mute-btn').click();

    // Aim to 45° and charge ~320ms (pressure ~33%) to hit Level 1 Target!
    await page.getByLabel('Aim Up').click();
    await page.getByLabel('Aim Up').click();
    await page.keyboard.down('Space');
    await page.waitForTimeout(320);
    await page.keyboard.up('Space');

    // Wait for either Level Complete modal (hit) or shot completion; retry fine-tuned if slight FPS jitter occurred
    const modal = page.getByTestId('level-complete-modal');
    try {
      await expect(modal).toBeVisible({ timeout: 5000 });
    } catch {
      // One backup sweep if headless SwiftShader frame timing slightly shifted charge %
      await page.keyboard.down('Space');
      await page.waitForTimeout(335);
      await page.keyboard.up('Space');
      await expect(modal).toBeVisible({ timeout: 6000 });
    }

    // Advance to Level 2
    await page.getByTestId('next-level-btn').click();
    await expect(page.getByTestId('hud-level-title')).toContainText('Thoda Door Bhai');

    // Reload browser and verify LocalStorage saved unlockedLevel >= 2
    await page.reload();
    await expect(page.getByTestId('menu-play-btn')).toContainText('Play Level 2');

    // Filter out benign offline font warnings if any, assert zero app console errors & zero 404s
    const appErrors = consoleErrors.filter(
      (e) => !e.includes('fonts.googleapis.com') && !e.includes('fonts.gstatic.com')
    );
    expect(failedResponses).toEqual([]);
    expect(appErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile viewport (390x844) renders responsive controls without clipping and supports touch aiming', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByTestId('menu-play-btn').click();

    const canvas = page.locator('[data-testid="phaser-container"] canvas');
    await expect(canvas).toBeVisible();

    const slider = page.getByLabel('Touch Aim Angle');
    await expect(slider).toBeVisible();
    await slider.fill('55');
    await expect(page.getByText('Aim: 55°')).toBeVisible();

    const fireBtn = page.getByTestId('fire-charge-btn');
    await expect(fireBtn).toBeVisible();
    const fireBox = await fireBtn.boundingBox();
    expect(fireBox).not.toBeNull();
    expect(fireBox!.x).toBeGreaterThanOrEqual(0);
    expect(fireBox!.x + fireBox!.width).toBeLessThanOrEqual(390);
    expect(fireBox!.y + fireBox!.height).toBeLessThanOrEqual(844);

    // Fire a touch shot on mobile
    await fireBtn.dispatchEvent('pointerdown');
    await page.waitForTimeout(220);
    await fireBtn.dispatchEvent('pointerup');
    await expect(page.getByTestId('hud-shots-left')).toHaveText('7/8', { timeout: 6000 });
  });

  test('Bonus modes, Achievements, Stats, Settings & No-Shop policy verification', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('menu-achievements-btn').click();
    await expect(page.getByText('Zero Pay-to-Win')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await page.getByTestId('menu-progress-btn').click();
    await expect(page.getByText('Player Career & Progress')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await page.getByTestId('menu-settings-btn').click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await page.getByTestId('settings-mute-toggle').click();
    await page.getByTestId('settings-quality-low').click();
    await page.getByTestId('settings-res-0.75').click();
    await expect(page.getByText('Active: low')).toBeVisible();
    await expect(page.getByText('Active: 0.75x')).toBeVisible();
    await page.getByTestId('settings-quality-high').click();
    await page.getByTestId('settings-res-2').click();
    await expect(page.getByText('Active: high')).toBeVisible();
    await expect(page.getByText('Active: 2x')).toBeVisible();
    await page.getByLabel('Close settings').click();

    await page.getByTestId('menu-play-btn').click();
    const canvasAttrs = await page.locator('[data-testid="phaser-container"] canvas').evaluate((el) => ({
      width: (el as HTMLCanvasElement).width,
      height: (el as HTMLCanvasElement).height,
    }));
    expect(canvasAttrs.width).toBeGreaterThanOrEqual(2500);
    await page.getByTestId('hud-pause-btn').click();
    await page.getByTestId('pause-exit-btn').click();

    await page.getByTestId('mode-daily-btn').click();
    await expect(page.getByText('DAILY CHALLENGE', { exact: true })).toBeVisible();
    await page.getByTestId('hud-pause-btn').click();
    await page.getByTestId('pause-exit-btn').click();

    await page.getByTestId('mode-endless-btn').click();
    await expect(page.getByText('ENDLESS WAVE 1', { exact: true })).toBeVisible();
  });

  test('Hitting the Sun turns Day into Night Mode and awards +250 bonus', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('menu-play-btn').click();

    // Aim to 45° and charge ~96% pressure (~1200ms) to extinguish the Sun!
    await page.getByLabel('Aim Up').click();
    await page.getByLabel('Aim Up').click();
    await page.keyboard.down('Space');
    await page.waitForTimeout(1200);
    await page.keyboard.up('Space');

    await expect(page.getByTestId('hud-night-badge')).toBeVisible({ timeout: 6000 });
    await expect(page.getByTestId('hud-night-badge')).toContainText('Night');
    // Passes through Trick Ring (+200) and extinguishes the Sun (+250) = 450!
    await expect(page.getByTestId('hud-score')).toHaveText('450', { timeout: 6000 });
  });
});
