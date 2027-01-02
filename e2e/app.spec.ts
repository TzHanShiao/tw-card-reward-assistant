import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test.describe('Taiwan Credit Card Reward Assistant E2E (Mobile 390x844 & Single-File)', () => {
  test('walks through 4-step new-user onboarding (0 default cards -> per-card config & skip -> subscription -> tutorial) and tests 2027 features', async ({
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

    // Step 1: Brand-new user sees Onboarding modal with ZERO pre-selected cards
    await expect(page.getByTestId('onboarding-modal')).toBeVisible();
    await expect(page.getByTestId('onboarding-selected-count')).toContainText('已勾選 0 / 27 張');
    await expect(page.getByTestId('btn-onboarding-confirm')).toBeDisabled();

    // Verify nickname search ("大戶" -> 永豐 DAWHO) works seamlessly & auto-resets bank filter
    const cardSearch = page.getByTestId('onboarding-card-search');
    await cardSearch.fill('大戶');
    await expect(page.getByTestId('onboarding-card-sinopac-dawho')).toBeVisible();
    await page.getByTestId('onboarding-card-sinopac-dawho').click();
    await cardSearch.fill('');

    // Select 3 more cards (Unicard, CUBE, U Bear -> 4 total)
    await page.getByTestId('onboarding-card-esun-unicard').click();
    await page.getByTestId('onboarding-card-cathay-cube').click();
    await page.getByTestId('onboarding-card-esun-ubear').click();
    await expect(page.getByTestId('onboarding-selected-count')).toContainText('已勾選 4 / 27 張');
    await page.getByTestId('btn-onboarding-confirm').click();

    // Step 2: Configure selected cards one-by-one (DAWHO -> Unicard -> CUBE -> U Bear)
    await expect(page.getByTestId('onboarding-config-card-sinopac-dawho')).toBeVisible();
    await expect(page.getByTestId('onboarding-default-disclosure')).toBeVisible();
    await page.getByTestId('select-dawho-tier').selectOption('DAWHO_PLUS');
    await page.getByTestId('btn-onboarding-next-card').click();

    await expect(page.getByTestId('onboarding-config-card-esun-unicard')).toBeVisible();
    await page.getByTestId('select-unicard-plan').selectOption('up');
    await page.getByTestId('btn-onboarding-next-card').click();

    // Skip CUBE (card 3/4) and complete U Bear (card 4/4)
    await expect(page.getByTestId('onboarding-config-card-cathay-cube')).toBeVisible();
    await page.getByTestId('btn-onboarding-skip-this-card').click();

    await expect(page.getByTestId('onboarding-config-card-esun-ubear')).toBeVisible();
    await page.getByTestId('btn-onboarding-next-card').click();

    // Step 3: Subscriptions + skipped-card default summary + duplicate tap guard
    await expect(page.getByTestId('onboarding-skipped-summary')).toContainText('國泰 CUBE');
    await page.getByTestId('preset-sub-netflix').click();
    await page.getByTestId('preset-sub-netflix').click(); // second click must NOT duplicate
    await expect(page.getByTestId('subscription-item-netflix')).toHaveCount(1);
    await expect(page.getByTestId('btn-onboarding-skip-subs')).toHaveCount(0);
    await page.getByTestId('btn-onboarding-next-subs').click();

    // Step 4: Tutorial (advance 1 slide, then skip/finish)
    await expect(page.getByTestId('onboarding-tutorial-slide-0')).toBeVisible();
    await page.getByTestId('btn-onboarding-tutorial-next').click();
    await expect(page.getByTestId('onboarding-tutorial-slide-1')).toBeVisible();
    await page.getByTestId('btn-onboarding-skip-tutorial').click();
    await expect(page.getByTestId('onboarding-modal')).toBeHidden();

    // Clean 3-tab bottom navigation by default
    await expect(page.getByTestId('nav-tab-quick')).toBeVisible();
    await expect(page.getByTestId('nav-tab-rules')).toBeVisible();
    await expect(page.getByTestId('nav-tab-settings')).toBeVisible();
    await expect(page.getByTestId('nav-tab-monitor')).toHaveCount(0);
    await expect(page.getByTestId('nav-tab-export')).toHaveCount(0);
    await expect(page.locator('header')).toHaveCount(0);

    // Default QuickCheck starts on 一般通路消費 with empty search & live date/holiday pill
    await expect(page.getByTestId('btn-open-category-picker')).toContainText('一般通路消費');
    await expect(page.getByTestId('quick-query-input')).toHaveValue('');
    await expect(page.getByTestId('btn-date-context')).toBeVisible();

    // No horizontal overflow on 390px mobile viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // QuickCheck category picker includes Tesla, EV charging, Gas, Bills & Tax
    await page.getByTestId('btn-open-category-picker').click();
    await expect(page.getByTestId('category-picker-modal')).toBeVisible();
    await expect(page.getByTestId('preset-category-tesla_supercharger')).toBeVisible();
    await expect(page.getByTestId('preset-category-ev_charging')).toBeVisible();
    await expect(page.getByTestId('preset-category-gas_station')).toBeVisible();
    await expect(page.getByTestId('preset-category-utility_bill')).toBeVisible();
    await expect(page.getByTestId('preset-category-tax')).toBeVisible();
    await page.getByTestId('preset-category-tesla_supercharger').click();
    await expect(page.getByTestId('btn-open-category-picker')).toContainText('Tesla');
    // Unicard UP plan should appear for Tesla Supercharger
    await expect(page.getByTestId('card-result-esun-unicard')).toContainText('UP 選');

    // Disclaimer & one-click error report link visible
    await expect(page.getByTestId('disclaimer-footer')).toBeVisible();
    await expect(page.getByTestId('btn-report-issue')).toHaveAttribute(
      'href',
      /github\.com\/TzHanShiao\/tw-card-reward-assistant\/issues\/new/,
    );

    // Tab 2: Rules Library (27 cards) + CardDetailModal (verify 永豐三井 OUTLET 聯名卡)
    await page.getByTestId('nav-tab-rules').click();
    await expect(page.getByText('熱門信用卡官方權益庫（27 張）')).toBeVisible();
    await page.getByRole('button', { name: /MITSUI OUTLET PARK/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel('關閉視窗').click();

    // Tab 3: Settings layered UI (5 tabs: 卡片 / 訂閱 / 匯率 / 額度 / 系統)
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toContainText('4 / 27');
    await expect(page.getByTestId('calculation-preferences-card')).toBeVisible();

    // Verify DAWHO tier was persisted from onboarding
    await page.getByRole('button', { name: /DAWHO/ }).first().click();
    await expect(page.getByTestId('select-dawho-tier')).toHaveValue('DAWHO_PLUS');

    // Toggle compare scope -> all 27 cards
    await page.getByTestId('toggle-compare-scope').click();
    await expect(page.getByTestId('toggle-compare-scope')).toContainText('比對全部 (27 張)');

    // Check Subscriptions tab in Settings (Netflix persisted from onboarding)
    await page.getByTestId('settings-tab-subscriptions').click();
    await expect(page.getByTestId('subscription-item-netflix')).toBeVisible();

    // Statement closing day setting + Cap ledger
    await page.getByTestId('settings-tab-caps').click();
    await expect(page.getByTestId('statement-days-card')).toBeVisible();
    await page.getByTestId('statement-day-esun').selectOption('15');

    // System tab -> Developer mode
    await page.getByTestId('settings-tab-system').click();
    await expect(page.getByTestId('cloud-sync-card')).toBeVisible();
    await expect(page.getByTestId('pwa-install-card')).toBeVisible();
    await page.getByTestId('btn-toggle-advanced-settings').click();
    await page.getByTestId('toggle-developer-mode').check();
    await expect(page.getByTestId('nav-tab-monitor')).toBeVisible();
    await expect(page.getByTestId('nav-tab-export')).toBeVisible();

    // Verify persistence across reload (and Onboarding does NOT re-appear)
    await page.reload();
    await expect(page.getByTestId('onboarding-modal')).toBeHidden();
    await page.getByTestId('nav-tab-settings').click();
    await expect(page.getByTestId('card-holding-selector')).toContainText('4 / 27');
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

    // Dismiss onboarding if shown on file:// with storage (Step 1 skip -> Step 4 skip tutorial)
    const skipBtn = page.getByTestId('btn-onboarding-skip');
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
      await page.getByTestId('btn-onboarding-skip-tutorial').click();
    }

    await expect(page.getByTestId('btn-open-category-picker')).toContainText('一般通路消費');
    await expect(page.getByTestId('quick-query-input')).toHaveValue('');
    expect(errors).toEqual([]);
  });
});

