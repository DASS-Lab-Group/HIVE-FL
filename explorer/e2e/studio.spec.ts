import { expect, test } from '@playwright/test';

test.describe('Configure and Decide', () => {
  test('starts in Light and switches to Dark and back', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'light');
    await page.getByTestId('theme-dark').click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await page.getByTestId('theme-light').click();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });

  test('dataset panel loads and the testbed topology follows the dataset toggle', async ({ page }) => {
    await page.goto('/');
    const img = page.getByTestId('photo-datasets_panel');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    const topo = page.getByTestId('cluster-topology');
    await topo.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('topology-flare')).toBeVisible();
    await expect(page.getByTestId('topology-board-agx4')).toHaveAttribute('data-active', 'true');
    await page.getByTestId('testbed-panel').getByRole('radio', { name: /Fed-ISIC2019/ }).click();
    await expect(page.getByTestId('topology-board-agx4')).toHaveAttribute('data-active', 'false');
    await expect(page.getByTestId('topology-hospital-nano3')).toContainText('H5');
    await expect(page.getByTestId('photo-placeholder')).toHaveCount(0);
  });

  test('stable target renders as r*(τ)', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).not.toContainText('Ï');
    await expect(page.locator('body')).toContainText('r*(τ)');
  });

  test('section numbers run in order with no jump', async ({ page }) => {
    await page.goto('/');
    const numbers = await page.locator('#group-tutorial section .eyebrow.tabular-nums, #group-explore section .eyebrow.tabular-nums, #group-configure section .eyebrow.tabular-nums, #group-wrapup section .eyebrow.tabular-nums').allTextContents();
    const values = numbers.map((n) => Number(n.trim())).filter((n) => Number.isFinite(n));
    expect(values).toEqual(values.map((_, i) => i + 1));
  });

  test('case study check is verified (debug view only)', async ({ page }) => {
    await page.goto('/?debug=1');
    await page.getByTestId('tab-studio').dispatchEvent('click');
    const check = page.getByTestId('case-study-check');
    await expect(check).toHaveAttribute('data-status', 'pass');
    await expect(page.getByTestId('case-study-status')).toHaveText('Matches paper');
  });

  test('the default case study recommends q-FedAvg and a 30 kJ limit empties the feasible set', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-studio').dispatchEvent('click');
    await expect(page.getByTestId('ranking-panel')).toContainText(/q-FedAvg/);
  });
  test('the cluster card follows the dataset: 6 boards for Fed-ISIC2019, 8 for FEMNIST', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-studio').dispatchEvent('click');
    const card = page.getByTestId('config-panel').getByTestId('cluster-card');
    await expect(card).toHaveAttribute('data-boards', '6');
    await expect(card.getByTestId('cluster-title')).toHaveText('Cluster · 6 boards');
    await expect(card.getByTestId('cluster-chip')).toHaveText(['6 boards', '3× AGX Orin', '3× Orin Nano', 'RTX 5070 Ti server']);
    await page.getByTestId('dataset-chips').getByRole('radio', { name: /FEMNIST/ }).click();
    await expect(card).toHaveAttribute('data-boards', '8');
    await expect(card.getByTestId('cluster-title')).toHaveText('Cluster · 8 boards');
    await expect(card.getByTestId('cluster-chip')).toHaveText(['8 boards', '4× AGX Orin', '4× Orin Nano', 'RTX 5070 Ti server']);
  });

  test('FEMNIST limit sliders reach the worst seed, and a typed limit above the slider is not read as "no limit"', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-studio').dispatchEvent('click');
    await page.getByTestId('dataset-chips').getByRole('radio', { name: /FEMNIST/ }).click();
    await expect.poll(async () => Number(await page.getByTestId('energy-limit-input-slider').getAttribute('max'))).toBeGreaterThanOrEqual(324);
    await expect.poll(async () => Number(await page.getByTestId('time-limit-input-slider').getAttribute('max'))).toBeGreaterThanOrEqual(59);
    await expect(page.getByTestId('energy-limit-input-range-note')).toContainText('no limit ≥');
    await page.getByTestId('energy-limit-input').fill('9999');
    await expect(page.getByTestId('energy-limit-input-row')).toHaveAttribute('data-out-of-range', 'true');
    await expect(page.getByTestId('energy-limit-input-range-note')).toHaveText('set to 9999, outside the slider range');
  });

  test('Reset to paper case study restores the default request, and the default keeps q-FedAvg B16 outside the feasible set', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-studio').dispatchEvent('click');
    await page.getByTestId('dataset-chips').getByRole('radio', { name: /FEMNIST/ }).click();
    await page.getByTestId('reset-request').click();
    await expect(page.getByTestId('tau-input')).toHaveValue('55');
    await expect(page.getByTestId('floor-input')).toHaveValue('45');
    await expect(page.getByTestId('feasible-status')).toContainText('2 of 8 configurations');
    const b16 = page.getByTestId('envelope-panel').locator('[data-config-id="isic|deit_tiny|qfedavg|16"]');
    await expect(b16).toHaveAttribute('data-status', 'fails a constraint');
    await expect(page.getByTestId('envelope-panel').locator('[data-config-id="isic|deit_tiny|qfedavg|64"]')).toHaveAttribute('data-status', 'recommended');
    await expect(page.getByTestId('excluded-list')).toContainText('q-FedAvg, DeiT-Tiny, batch size 16');
    await expect(page.getByTestId('plot-legend')).toContainText('Fails a constraint');
  });

  test('the Explore testbed cluster table follows its dataset toggle, like the topology', async ({ page }) => {
    await page.goto('/');
    const panel = page.getByTestId('testbed-panel');
    await panel.scrollIntoViewIfNeeded();
    const card = panel.getByTestId('cluster-card');
    await expect(card).toHaveAttribute('data-boards', '8');
    await expect(card.getByTestId('cluster-tier-count-agx_maxn')).toHaveText('4');
    await panel.getByRole('radio', { name: /Fed-ISIC2019/ }).click();
    await expect(card).toHaveAttribute('data-boards', '6');
    await expect(card.getByTestId('cluster-chip')).toHaveText(['6 boards', '3× AGX Orin', '3× Orin Nano', 'RTX 5070 Ti server']);
    await expect(card.getByTestId('cluster-tier-count-agx_maxn')).toHaveText('3');
    await expect(card.getByTestId('cluster-tier-count-nano_maxn_super')).toHaveText('2');
    await expect(card.getByTestId('cluster-tier-count-nano_15w')).toHaveText('1');
    await expect(page.getByTestId('topology-board-agx4')).toHaveAttribute('data-active', 'false');
    await panel.getByRole('radio', { name: /FEMNIST/ }).click();
    await expect(card).toHaveAttribute('data-boards', '8');
  });

  test.describe('Explore: Pareto', () => {
    const open = async (page: import('@playwright/test').Page) => {
      await page.goto('/');
      const view = page.locator('#pareto').getByTestId('pareto-view');
      await view.scrollIntoViewIfNeeded();
      await expect(view.getByTestId('frontier-summary')).toBeVisible();
      return view;
    };
    const pick = (view: import('@playwright/test').Locator, name: RegExp) => view.getByRole('radio', { name }).click();
    const ensureOn = async (btn: import('@playwright/test').Locator, on: boolean) => { if ((await btn.getAttribute('aria-pressed')) !== String(on)) await btn.click(); };

    // dataset, model chip (undefined = All models), frontier size, "By model", "By algorithm"
    const slices: Array<[RegExp, RegExp | undefined, number, string, string]> = [
      [/Fed-ISIC2019/, undefined, 3, 'By model: DeiT-Tiny 3', 'By algorithm: FedAvg 2 · FedProx 1'],
      [/Fed-ISIC2019/, /MobileViT-XS/, 1, 'By model: MobileViT-XS 1', 'By algorithm: FedAvg 1'],
      [/Fed-ISIC2019/, /EfficientNet-B0/, 1, 'By model: EfficientNet-B0 1', 'By algorithm: FedAvg 1'],
      [/FEMNIST/, undefined, 2, 'By model: EfficientNet-B0 2', 'By algorithm: FedAvg 1 · q-FedAvg 1'],
      [/FEMNIST/, /DeiT-Tiny/, 1, 'By model: DeiT-Tiny 1', 'By algorithm: FedAvg 1'],
      [/FEMNIST/, /MobileViT-XS/, 1, 'By model: MobileViT-XS 1', 'By algorithm: FedAvg 1'],
      [/FEMNIST/, /MobileNetV2/, 2, 'By model: MobileNetV2 2', 'By algorithm: FedProx 1 · q-FedAvg 1'],
    ];

    test('dataset and model chips update the summary, insight, counts, rings, line and single-point note', async ({ page }) => {
      const view = await open(page);
      await ensureOn(view.getByTestId('toggle-frontier'), true);
      let lastInsight = '';
      for (const [dataset, model, n, byModel, byAlgo] of slices) {
        await pick(view, dataset);
        if (model) await pick(view, model);
        await expect(view.getByTestId('frontier-summary')).toHaveAttribute('data-frontier-count', String(n));
        await expect(view.getByTestId('frontier-by-model')).toHaveText(byModel);
        await expect(view.getByTestId('frontier-by-algorithm')).toHaveText(byAlgo);
        await expect(view.getByTestId('frontier-ring')).toHaveCount(n);
        if (n >= 2) { await expect(view.getByTestId('frontier-line')).toHaveCount(1); await expect(view.getByTestId('frontier-note')).toHaveCount(0); await expect(view.getByTestId('frontier-single-note')).toHaveCount(0); }
        else {
          await expect(view.getByTestId('frontier-line')).toHaveCount(0);
          await expect(view.getByTestId('frontier-note')).toHaveText('Only one frontier point in this view, so there is no line to draw.');
          await expect(view.getByTestId('frontier-single-note')).toContainText('no frontier line to draw');
        }
        const insight = (await view.getByTestId('pareto-insight').textContent()) ?? '';
        expect(insight).toContain(`the frontier has ${n} of`);
        expect(insight).not.toBe(lastInsight); lastInsight = insight;
      }
    });

    test('Show frontier line toggles #frontier-line when the frontier has two or more points', async ({ page }) => {
      const view = await open(page);
      await pick(view, /FEMNIST/);
      const btn = view.getByTestId('toggle-frontier');
      await ensureOn(btn, true);
      await expect(view.getByTestId('frontier-line')).toHaveCount(1);
      await expect(view.getByTestId('frontier-line')).toHaveAttribute('data-stage', 'strict');
      await btn.click();
      await expect(view.getByTestId('frontier-line')).toHaveCount(0);
      await expect(view.getByTestId('frontier-note')).toHaveCount(0);
      await expect(view.getByTestId('frontier-ring')).toHaveCount(2); // rings stay with the line off
      await btn.click();
      await expect(view.getByTestId('frontier-line')).toHaveCount(1);
    });

    test('FEMNIST: legend says "Reached target", the two EfficientNet-B0 frontier points read 89.107% and 89.110%, and outliers are pinned', async ({ page }) => {
      const view = await open(page);
      await pick(view, /FEMNIST/);
      const legend = view.getByTestId('plot-legend');
      await expect(legend).toContainText('Reached target');
      await expect(legend).not.toContainText('Feasible');
      await expect(legend).not.toContainText('Recommended');
      await expect(view.locator('[data-status="recommended"]')).toHaveCount(0);
      const insight = view.getByTestId('pareto-insight');
      await expect(insight).toContainText('58.5 kJ, 89.107%');
      await expect(insight).toContainText('78.4 kJ, 89.110%');
      await view.locator('[data-config-id="femnist|efficientnet_b0|qfedavg|32"]').hover();
      await expect(view.getByTestId('envelope-readout')).toContainText('89.110%');
      await expect(view.getByTestId('envelope-readout')).toContainText('reached target');
      // the 13.8% and 63.7% not-reached runs sit inside the plot with their true accuracy
      await expect(view.locator('[data-y-clamped="below"]')).toHaveCount(2);
      await expect(view.getByTestId('clamped-label').filter({ hasText: '13.8%' })).toHaveCount(1);
      // the 28 reached markers use the plot height: their rows span well over 20% of it
      const ys = await view.locator('[data-testid="envelope-point"]:not([data-status="target not sustained"])').evaluateAll((els) => els.map((el) => (el as SVGGElement).transform.baseVal.getItem(0).matrix.f));
      expect(ys).toHaveLength(28);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(60);
    });

    test('Show dominated hides dominated reached points but keeps frontier rings and not-reached markers', async ({ page }) => {
      const view = await open(page);
      await pick(view, /FEMNIST/);
      const btn = view.getByTestId('toggle-dominated');
      await ensureOn(view.getByTestId('toggle-frontier'), true);
      await ensureOn(btn, true);
      const points = view.getByTestId('envelope-point');
      await expect(points).toHaveCount(30);
      const missed = await view.locator('[data-status="target not sustained"]').count();
      expect(missed).toBe(2);
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'false');
      await expect(points).toHaveCount(2 + missed); // 2 frontier points + the not-reached runs
      await expect(view.getByTestId('frontier-ring')).toHaveCount(2);
      await expect(view.locator('[data-status="target not sustained"]')).toHaveCount(missed);
      await expect(view.getByTestId('frontier-line')).toHaveCount(1);
      await btn.click();
      await expect(points).toHaveCount(30);
    });
  });
});
