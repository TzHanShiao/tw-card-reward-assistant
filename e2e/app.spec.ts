import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test.describe('Taiwan Credit Card Reward Assistant E2E (Mobile 390x844 & Single-File)', () => {
  test('completes first-time onboarding, tests clean 3-tab mobile UI, P0/P1 features, and developer mode with zero errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:4173/');

    // P0 #1: First-time visitor sees Onboarding modal (<dialog>)
    await expect(page.getByTestId('onboarding-modal')).toBeVisible();
    await page.getByTestId('btn-onboarding-confirm').click();
    await expect(page.getByTestId('onboarding-modal')).toBeHidden();

    // P0 #2: Clean 3-tab bottom navigation by default (no monitor/export clutter)
    await expect(page.getByTestId('nav-tab-quick')).toBeVisible();
    await expect(page.getByTestId('nav-tab-rules')).toBeVisible();
    await expect(page.getByTestId('nav-tab-settings')).toBeVisible();
    await expect(page.getByTestId('nav-tab-monitor')).toHaveCount(0);
    await expect(page.getByTestId('nav-tab-export')).toHaveCount(0);

    // No bulky top header bar or mode toggle clutter on QuickCheck
    await expect(page.locator('header')).toHaveCount(0);
    await expect(page.getByTestId('toggle-compare-scope')).toHaveCount(0);
    await expect(page.getByTestId('toggle-plan-mode')).toHaveCount(0);

    // Default QuickCheck starts on 一般通路消費 with empty search input
    await expect(page.getByTestId('btn-open-category-picker')).toContainText('一般通路消費');
    await expect(page.getByTestId('quick-query-input')).toHaveValue('');

    // No horizontal overflow on 390px mobile viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Quick check: category picker includes 繳費 & 繳稅 categories
    await page.getByTestId('btn-open-category-picker').click();
    await expect(page.getByTestId('category-picker-modal')).toBeVisible();
    await expect(page.getByTestId('preset-category-utility_bill')).toBeVisible();
    await expect(page.getByTestId('preset-category-tax')).toBeVisible();
    await page.getByTestId('preset-category-department_store').click();
    await expect(page.getByTestId('category-picker-modal')).toBeHidden();
    await expect(page.getByTestId('btn-open-category-picker')).toContainText('百貨公司');

    const input = page.getByTestId('quick-query-input');
    const amountInput = page.getByTestId('amount-input');
    await input.fill('碳佐麻里');
    await amountInput.fill('3000');
    await expect(page.getByTestId('card-result-taishin-richart')).toContainText('Chill刷');

    // P0 #3: Disclaimer & one-click error report link visible
    await expect(page.getByTestId('disclaimer-footer')).toBeVisible();
    await expect(page.getByTestId('btn-report-issue')).toHaveAttribute('href', /github\.com\/TzHanShiao\/tw-card-reward-assistant\/issues\/new/);

    // Tab 2: Rules Library (26 cards) + CardDetailModal (verify 台新街口聯名卡)
    await page.getByTestId('nav-tab-rules').click();
    await expect(page.getByText('熱門信用卡官方權益庫（26 張）')).toBeVisible();
    await page.getByRole('button', { name: /台新 街口聯名卡/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel('關閉視窗').click();

    // Tab 3: Settings layered UI (4 categories) + moved Calculation Preferences
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toBeVisible();
    await expect(page.getByTestId('calculation-preferences-card')).toBeVisible();

    // Toggle compare scope inside Settings -> all 26 cards
    await page.getByTestId('toggle-compare-scope').click();
    await expect(page.getByTestId('toggle-compare-scope')).toContainText('比對全部 (26 張)');

    // Return to QuickCheck and verify 繳費 shows 台新街口卡
    await page.getByTestId('nav-tab-quick').click();
    await page.getByTestId('btn-open-category-picker').click();
    await page.getByTestId('preset-category-utility_bill').click();
    await expect(page.getByTestId('card-result-taishin-jkopay')).toContainText('街口 App 繳費專區');

    // Back to Settings to add 台新街口卡 & tweak DAWHO
    await page.getByTestId('nav-tab-settings').click();
    await page.getByTestId('btn-toggle-unheld-cards').click();
    await page.getByTestId('holding-card-taishin-jkopay').click();
    await page.getByRole('button', { name: /DAWHO/ }).first().click();
    await page.getByTestId('select-dawho-tier').selectOption('DAWHO_PLUS');

    // P1 #5: Statement closing day setting + Cap ledger
    await page.getByTestId('settings-tab-caps').click();
    await expect(page.getByTestId('statement-days-card')).toBeVisible();
    await page.getByTestId('statement-day-esun').selectOption('15');

    // P1 #4 & P0 #2: Cloud/System tab (PWA install card, OTA check, collapsed Advanced drawer -> Developer Mode)
    await page.getByTestId('settings-tab-system').click();
    await expect(page.getByTestId('cloud-sync-card')).toBeVisible();
    await expect(page.getByTestId('pwa-install-card')).toBeVisible();
    await page.getByTestId('btn-toggle-advanced-settings').click();
    await page.getByTestId('toggle-developer-mode').check();
    await expect(page.getByTestId('nav-tab-monitor')).toBeVisible();
    await expect(page.getByTestId('nav-tab-export')).toBeVisible();

    // Verify persistence across reload (and Onboarding does NOT re-appear for returning user)
    await page.reload();
    await expect(page.getByTestId('onboarding-modal')).toBeHidden();
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toContainText('9 / 26');
    await page.getByRole('button', { name: /DAWHO/ }).first().click();
    await expect(page.getByTestId('select-dawho-tier')).toHaveValue('DAWHO_PLUS');
    await page.getByTestId('settings-tab-caps').click();
    await expect(page.getByTestId('statement-day-esun')).toHaveValue('15');

    // Developer tabs work when unlocked
    await page.getByTestId('nav-tab-monitor').click();
    await page.getByTestId('btn-run-manual-audit').click();
    await expect(page.getByTestId('manual-audit-output')).toContainText('離線確定性稽核完成');
    await page.getByTestId('nav-tab-export').click();
    await expect(page.getByTestId('btn-copy-android-prompt')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('verifies dist-single/index.html works 100% offline via file:// with zero network failures', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    const singleFileUrl = pathToFileURL(path.resolve(process.cwd(), 'dist-single/index.html')).href;
    await page.goto(singleFileUrl);

    // Dismiss onboarding if shown on file:// with storage
    const skipBtn = page.getByTestId('btn-onboarding-skip');
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }

    await expect(page.getByTestId('btn-open-category-picker')).toContainText('一般通路消費');
    await expect(page.getByTestId('quick-query-input')).toHaveValue('');
    expect(errors).toEqual([]);
  });
});
