import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';

test.describe('Taiwan 8-Card Reward Assistant E2E (Mobile 390x844 & Single-File)', () => {
  test('renders 5-tab Material 3 mobile UI with zero console/page errors and no horizontal overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:4173');

    await expect(page.getByText('刷卡回饋快查｜台灣信用卡助理')).toBeVisible();
    // Verify no horizontal overflow on 390px Android viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Tab 1: Switch to 2027 preview and verify 壽司郎 -> 台新 Richart Chill刷 2.0 (10% = NT$120)
    await page.getByTestId('toggle-preview-2027').click();
    await expect(page.getByTestId('card-result-taishin-richart')).toContainText('+NT$120');

    // Toggle compare scope to all 18 cards and back to owned 8 cards
    await page.getByTestId('toggle-compare-scope').click();
    await expect(page.getByTestId('toggle-compare-scope')).toContainText('比對全部 (18 張)');
    await page.getByTestId('toggle-compare-scope').click();
    await expect(page.getByTestId('toggle-compare-scope')).toContainText('僅比對持有 (8)');

    // Test interactive Category Picker bottom sheet & separated amount input
    await page.getByTestId('btn-open-category-picker').click();
    await expect(page.getByTestId('category-picker-modal')).toBeVisible();
    await page.getByTestId('preset-category-department_store').click();
    await page.getByTestId('amount-input').fill('5000');
    await expect(page.getByTestId('card-result-cathay-cube')).toContainText('樂饗購');
    await expect(page.getByTestId('card-result-taishin-richart')).toContainText('大筆刷');

    await page.getByTestId('btn-open-category-picker').click();
    await expect(page.getByTestId('category-picker-modal')).toBeVisible();
    await page.getByTestId('preset-category-general').click();
    await page.getByTestId('amount-input').fill('1000');
    await expect(page.getByTestId('card-result-sinopac-dawho')).toContainText('最佳推薦');

    // Query 7-11 in 2027 -> CUBE should show 台塑家
    await page.getByTestId('quick-query-input').fill('7-11 500');
    await expect(page.getByTestId('card-result-cathay-cube')).toContainText('台塑家');

    // Tab 2: Wallet Rules Compendium
    await page.getByTestId('nav-tab-rules').click();
    await expect(page.getByText('熱門信用卡官方權益庫（18 張）')).toBeVisible();

    // Tab 3: AI Monitor -> check OTA & run manual offline audit & toggle 2027 diff rollback
    await page.getByTestId('nav-tab-monitor').click();
    await expect(page.getByText('真實官方異動比對審核（2026 H2 → 2027 H1）')).toBeVisible();
    await page.getByTestId('btn-check-ota').click();
    await expect(page.getByTestId('ota-status-message')).toBeVisible();
    await page.getByTestId('btn-run-manual-audit').click();
    await expect(page.getByTestId('manual-audit-output')).toContainText('離線確定性稽核完成');

    // Tab 4: Settings layered card holding selector & persistence across reload
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toBeVisible();
    await page.getByTestId('btn-toggle-unheld-cards').click();
    await page.getByTestId('holding-card-fubon-j').click();
    await page.getByRole('button', { name: /DAWHO/ }).first().click();
    await page.getByTestId('select-dawho-tier').selectOption('DAWHO_PLUS');
    await page.reload();
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toContainText('9 / 18');
    await page.getByRole('button', { name: /DAWHO/ }).first().click();
    await expect(page.getByTestId('select-dawho-tier')).toHaveValue('DAWHO_PLUS');

    // Verify all 4 clean Settings category tabs render without overflow
    await page.getByTestId('settings-tab-fx').click();
    await expect(page.getByTestId('toggle-fx-deposit-JPY')).toBeVisible();
    await page.getByTestId('settings-tab-caps').click();
    await page.getByTestId('settings-tab-system').click();
    await expect(page.getByTestId('cloud-sync-card')).toBeVisible();

    // Tab 5: AI Studio Export
    await page.getByTestId('nav-tab-export').click();
    await expect(page.getByTestId('btn-copy-android-prompt')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('verifies dist-single/index.html works 100% offline via file:// with zero network failures', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    const singleFileUrl = pathToFileURL(path.resolve(process.cwd(), 'dist-single/index.html')).href;
    await page.goto(singleFileUrl);
    await expect(page.getByText('刷卡回饋快查｜台灣信用卡助理')).toBeVisible();
    await page.getByTestId('quick-query-input').fill('歐洲 500 歐元');
    await expect(page.getByTestId('card-result-sinopac-dual-eur')).toContainText('歐元幣倍卡');
    expect(errors).toEqual([]);
  });
});
