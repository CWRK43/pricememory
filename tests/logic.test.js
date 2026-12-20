'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pm = require('../app.js');

function entry(overrides) {
  return Object.assign({
    id: 'x', name: 'Coffee beans', brand: 'Acme', price: 9,
    amount: 500, unit: 'g', store: '', date: '2026-01-01', createdAt: 1
  }, overrides || {});
}
function approx(actual, expected, eps = 1e-9) {
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~= ${expected}`);
}

/* --- unit normalization --- */

test('normalizeQuantity converts kg/L to base g/ml', () => {
  assert.deepEqual(pm.normalizeQuantity(1.5, 'kg'),
    { baseAmount: 1500, dimension: 'mass', baseUnit: 'g', standardPer: 'kg' });
  assert.equal(pm.normalizeQuantity(0.75, 'L').baseAmount, 750);
  assert.equal(pm.normalizeQuantity(250, 'ml').baseAmount, 250);
  assert.equal(pm.normalizeQuantity(12, 'pcs').dimension, 'count');
});

test('normalizeQuantity rejects invalid input', () => {
  assert.equal(pm.normalizeQuantity(0, 'g'), null);
  assert.equal(pm.normalizeQuantity(-5, 'g'), null);
  assert.equal(pm.normalizeQuantity(5, 'oz'), null);
  assert.equal(pm.normalizeQuantity('5', 'g'), null);
  assert.equal(pm.normalizeQuantity(NaN, 'g'), null);
});

test('standardUnitPrice: per kg, per L, per pc', () => {
  // 500 g for $9 -> $18/kg
  approx(pm.standardUnitPrice(entry()).value, 18);
  assert.equal(pm.standardUnitPrice(entry()).per, 'kg');
  // 750 ml for $9.99 -> $13.32/L
  const oil = pm.standardUnitPrice(entry({ price: 9.99, amount: 750, unit: 'ml' }));
  approx(oil.value, 13.32); assert.equal(oil.per, 'L');
  // 12 pcs for $3.60 -> $0.30/pc
  const eggs = pm.standardUnitPrice(entry({ price: 3.60, amount: 12, unit: 'pcs' }));
  approx(eggs.value, 0.30); assert.equal(eggs.per, 'pc');
  // Same product in kg gives the same unit price as in g.
  approx(pm.standardUnitPrice(entry({ price: 18, amount: 1, unit: 'kg' })).value, 18);
  assert.equal(pm.standardUnitPrice(entry({ price: -1 })), null);
});

test('pricePer100: per 100 g / 100 ml', () => {
  approx(pm.pricePer100(entry()).value, 1.8);
  assert.equal(pm.pricePer100(entry()).per, '100 g');
  const milk = pm.pricePer100(entry({ price: 1.45, amount: 1, unit: 'L' }));
  approx(milk.value, 0.145); assert.equal(milk.per, '100 ml');
});

/* --- shrinkflation --- */

test('shrinkflation: smaller pack, same price', () => {
  const alerts = pm.detectShrinkflation([
    entry({ price: 9.49, amount: 500, date: '2026-01-01' }),
    entry({ price: 9.49, amount: 450, date: '2026-03-01', createdAt: 2 })
  ]);
  assert.equal(alerts.length, 1);
  approx(alerts[0].sizeChangePct, -10);
  approx(alerts[0].previousUnitPrice, 18.98);
  approx(alerts[0].unitPrice, 9.49 / 0.45);
  approx(alerts[0].unitPriceChangePct, (9.49 / 0.45 - 18.98) / 18.98 * 100);
});

test('shrinkflation: smaller pack, higher price (unit change g->kg aware)', () => {
  const alerts = pm.detectShrinkflation([
    entry({ price: 18, amount: 1, unit: 'kg', date: '2026-01-01' }),
    entry({ price: 18.50, amount: 900, unit: 'g', date: '2026-02-01', createdAt: 2 })
  ]);
  assert.equal(alerts.length, 1);
  approx(alerts[0].sizeChangePct, -10);
});

test('no shrinkflation: smaller pack but cheaper, same size, or bigger pack', () => {
  assert.equal(pm.detectShrinkflation([
    entry({ price: 9.49, amount: 500, date: '2026-01-01' }),
    entry({ price: 8.49, amount: 450, date: '2026-02-01', createdAt: 2 })
  ]).length, 0);
  assert.equal(pm.detectShrinkflation([
    entry({ price: 9, amount: 500, date: '2026-01-01' }),
    entry({ price: 10, amount: 500, date: '2026-02-01', createdAt: 2 })
  ]).length, 0);
  assert.equal(pm.detectShrinkflation([
    entry({ price: 9, amount: 450, date: '2026-01-01' }),
    entry({ price: 9, amount: 500, date: '2026-02-01', createdAt: 2 })
  ]).length, 0);
  // Dimension change (g -> ml) is not comparable, never flagged.
  assert.equal(pm.detectShrinkflation([
    entry({ price: 9, amount: 500, unit: 'g', date: '2026-01-01' }),
    entry({ price: 9, amount: 400, unit: 'ml', date: '2026-02-01', createdAt: 2 })
  ]).length, 0);
});

test('shrinkflation detection is chronological regardless of input order', () => {
  const alerts = pm.detectShrinkflation([
    entry({ price: 9.49, amount: 450, date: '2026-03-01', createdAt: 2 }),
    entry({ price: 9.49, amount: 500, date: '2026-01-01', createdAt: 1 })
  ]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].previousAmount, 500);
});

/* --- grouping / change --- */

test('groupProducts: key is name+brand, change is unit-price based', () => {
  const groups = pm.groupProducts([
    entry({ price: 8.99, amount: 500, date: '2026-01-01' }),
    entry({ price: 9.49, amount: 450, date: '2026-03-01', createdAt: 2 }),
    entry({ name: ' coffee  beans ', brand: 'ACME', price: 9.49, amount: 500, date: '2026-02-01', createdAt: 3 }),
    entry({ brand: 'Other', price: 7, date: '2026-02-01', createdAt: 4 })
  ]);
  assert.equal(groups.length, 2);
  const acme = groups.find(g => g.brand.toLowerCase() === 'acme');
  assert.equal(acme.entries.length, 3);
  assert.equal(acme.latest.amount, 450);
  // Previous purchase was 500 g @ 9.49 ($18.98/kg); latest 450 g @ 9.49.
  approx(acme.changePct, (9.49 / 0.45 - 18.98) / 18.98 * 100);
  assert.equal(acme.alerts.length, 1);
});

/* --- basket inflation --- */

const basketEntries = [
  entry({ name: 'Milk', brand: '', price: 1.00, amount: 1, unit: 'L', date: '2026-01-01' }),
  entry({ name: 'Milk', brand: '', price: 1.20, amount: 1, unit: 'L', date: '2026-06-01', createdAt: 2 }),
  entry({ name: 'Rice', brand: '', price: 2.00, amount: 1, unit: 'kg', date: '2026-01-01', createdAt: 3 }),
  entry({ name: 'Rice', brand: '', price: 2.20, amount: 1, unit: 'kg', date: '2026-06-01', createdAt: 4 }),
  entry({ name: 'Saffron', brand: '', price: 5.00, amount: 1, unit: 'g', date: '2026-06-01', createdAt: 5 })
];

test('basketInflation auto mode: fixed basket, earliest vs latest unit prices', () => {
  const b = pm.basketInflation(basketEntries, []);
  assert.equal(b.mode, 'auto');
  assert.equal(b.count, 2); // Saffron bought once -> excluded from auto basket
  approx(b.earliestTotal, 3.00);
  approx(b.latestTotal, 3.40);
  approx(b.changePct, (3.40 - 3.00) / 3.00 * 100);
});

test('basketInflation selected mode, incl. single-purchase exclusion', () => {
  const milkOnly = pm.basketInflation(basketEntries, [pm.productKey('Milk', '')]);
  assert.equal(milkOnly.mode, 'selected');
  assert.equal(milkOnly.count, 1);
  approx(milkOnly.changePct, 20);

  const withSaffron = pm.basketInflation(basketEntries,
    [pm.productKey('Milk', ''), pm.productKey('Saffron', '')]);
  assert.equal(withSaffron.count, 1);
  assert.deepEqual(withSaffron.excluded, [pm.productKey('Saffron', '')]);
});

test('basketInflation with no comparable products is null, not NaN', () => {
  const b = pm.basketInflation([entry()], []);
  assert.equal(b.count, 0);
  assert.equal(b.changePct, null);
  assert.equal(pm.basketInflation([], []).changePct, null);
});

test('basket uses unit prices, so pack-size changes do not distort it', () => {
  // Same shelf price, pack shrinks 500 g -> 400 g: basket must rise 25%.
  const b = pm.basketInflation([
    entry({ price: 10, amount: 500, date: '2026-01-01' }),
    entry({ price: 10, amount: 400, date: '2026-06-01', createdAt: 2 })
  ], []);
  approx(b.changePct, 25);
});

/* --- search / sort / sanitize / formatting / sample / chart --- */

test('filterProducts matches name, brand, and store', () => {
  const groups = pm.groupProducts([
    entry({ store: 'Corner Market' }),
    entry({ name: 'Milk', brand: 'Meadow', store: 'Big Store', createdAt: 2 })
  ]);
  assert.equal(pm.filterProducts(groups, 'acme').length, 1);
  assert.equal(pm.filterProducts(groups, 'big store').length, 1);
  assert.equal(pm.filterProducts(groups, 'milk').length, 1);
  assert.equal(pm.filterProducts(groups, '').length, 2);
  assert.equal(pm.filterProducts(groups, 'zzz').length, 0);
});

test('sortProducts by biggest increase puts uncomparable products last', () => {
  const groups = pm.groupProducts([
    entry({ name: 'Up', price: 10, date: '2026-01-01' }),
    entry({ name: 'Up', price: 15, date: '2026-02-01', createdAt: 2 }),
    entry({ name: 'Down', price: 10, date: '2026-01-01', createdAt: 3 }),
    entry({ name: 'Down', price: 9, date: '2026-02-01', createdAt: 4 }),
    entry({ name: 'Once', brand: '', price: 10, date: '2026-03-01', createdAt: 5 })
  ]);
  assert.deepEqual(pm.sortProducts(groups, 'increase').map(g => g.name), ['Up', 'Down', 'Once']);
  assert.deepEqual(pm.sortProducts(groups, 'decrease').map(g => g.name), ['Down', 'Up', 'Once']);
  assert.deepEqual(pm.sortProducts(groups, 'name').map(g => g.name), ['Down', 'Once', 'Up']);
  assert.equal(pm.sortProducts(groups, 'recent')[0].name, 'Once');
});

test('sanitizeEntry validates and normalizes untrusted data', () => {
  const ok = pm.sanitizeEntry({ name: ' Milk ', price: '1.456', amount: '1', unit: 'L', date: '2026-01-02' });
  assert.equal(ok.name, 'Milk');
  assert.equal(ok.price, 1.46);
  assert.equal(ok.brand, '');
  assert.equal(pm.sanitizeEntry({ name: '', price: 1, amount: 1, unit: 'L', date: '2026-01-02' }), null);
  assert.equal(pm.sanitizeEntry({ name: 'Milk', price: 0, amount: 1, unit: 'L', date: '2026-01-02' }), null);
  assert.equal(pm.sanitizeEntry({ name: 'Milk', price: 1, amount: 1, unit: 'oz', date: '2026-01-02' }), null);
  assert.equal(pm.sanitizeEntry({ name: 'Milk', price: 1, amount: 1, unit: 'L', date: 'not-a-date' }), null);
  assert.equal(pm.sanitizeEntry(null), null);
});

test('formatMoney / formatPct', () => {
  assert.equal(pm.formatMoney(9.5, '$'), '$9.50');
  assert.equal(pm.formatMoney(9.5, 'CHF'), 'CHF 9.50');
  assert.equal(pm.formatMoney(-2, '€'), '-€2.00');
  assert.equal(pm.formatPct(11.111), '+11.1%');
  assert.equal(pm.formatPct(-10), '-10.0%');
  assert.equal(pm.formatPct(null), '—');
});

test('sample data is valid, labelled demo-*, and contains shrinkflation', () => {
  const demo = pm.makeSampleData(new Date(2026, 5, 15));
  assert.ok(demo.length >= 12);
  assert.ok(demo.every(e => e.id.startsWith('demo-') && pm.sanitizeEntry(e)));
  const groups = pm.groupProducts(demo);
  const alerts = groups.reduce((n, g) => n + g.alerts.length, 0);
  assert.equal(alerts, 2); // coffee 500->450 g, eggs 12->10 pcs
  const basket = pm.basketInflation(demo, []);
  assert.ok(basket.count >= 5 && basket.changePct > 0);
});

test('buildChartSVG renders a polyline with accessible label; empty for <2 points', () => {
  const groups = pm.groupProducts([
    entry({ price: 9, date: '2026-01-01' }),
    entry({ price: 10, date: '2026-03-01', createdAt: 2 })
  ]);
  const svg = pm.buildChartSVG(groups[0], '$');
  assert.match(svg, /<polyline/);
  assert.match(svg, /role="img"/);
  assert.match(svg, /aria-label="Unit price of Coffee beans/);
  const single = pm.groupProducts([entry()]);
  assert.equal(pm.buildChartSVG(single[0], '$'), '');
});

test('buildChartSVG never mixes dimensions (g vs ml) on one chart', () => {
  const groups = pm.groupProducts([
    entry({ price: 9, amount: 500, unit: 'g', date: '2026-01-01' }),
    entry({ price: 9, amount: 500, unit: 'ml', date: '2026-02-01', createdAt: 2 })
  ]);
  // Only one point in the latest dimension -> no chart rather than a bogus line.
  assert.equal(pm.buildChartSVG(groups[0], '$'), '');
});

test('escapeHtml neutralizes markup in user-entered names', () => {
  assert.equal(pm.escapeHtml('<img src=x onerror="1">'),
    '&lt;img src=x onerror=&quot;1&quot;&gt;');
});

/* --- regression tests from the pre-release audit --- */

test('productKey cannot collide across the name/brand boundary', () => {
  assert.notEqual(pm.productKey('a|b', 'c'), pm.productKey('a', 'b|c'));
  assert.notEqual(pm.productKey('a\\', '|b'), pm.productKey('a', 'b'));
  const groups = pm.groupProducts([
    entry({ name: 'a|b', brand: 'c' }),
    entry({ name: 'a', brand: 'b|c', createdAt: 2 })
  ]);
  assert.equal(groups.length, 2);
  // Unicode normalization: composed and decomposed forms are one product.
  assert.equal(pm.productKey('Café', ''), pm.productKey('Café', ''));
  assert.equal(pm.filterProducts(pm.groupProducts([entry({ name: 'Café' })]), 'café').length, 1);
});

test('sanitizeEntry rejects impossible calendar dates', () => {
  const base = { name: 'Milk', price: 1, amount: 1, unit: 'L' };
  assert.equal(pm.sanitizeEntry({ ...base, date: '2026-02-31' }), null);
  assert.equal(pm.sanitizeEntry({ ...base, date: '2026-02-29' }), null); // 2026 not leap
  assert.ok(pm.sanitizeEntry({ ...base, date: '2024-02-29' }));         // 2024 leap
  assert.equal(pm.sanitizeEntry({ ...base, date: '2026-04-31' }), null);
  assert.equal(pm.sanitizeEntry({ ...base, date: '2026-13-01' }), null);
});

test('sanitizeEntry rejects prices that round to zero or overflow', () => {
  const base = { name: 'Milk', amount: 1, unit: 'L', date: '2026-01-01' };
  assert.equal(pm.sanitizeEntry({ ...base, price: 0.004 }), null);
  assert.equal(pm.sanitizeEntry({ ...base, price: 1e308 }), null);
  assert.equal(pm.sanitizeEntry({ ...base, price: Infinity }), null);
  assert.equal(pm.sanitizeEntry({ ...base, price: true }), null);
  assert.equal(pm.sanitizeEntry({ ...base, price: 1, amount: 1e308, unit: 'kg' }), null);
  assert.equal(pm.sanitizeEntry({ name: 'Saffron', price: 1e12, amount: 1e-9, unit: 'g', date: '2026-01-01' }), null);
});

test('unit-price math never yields Infinity/NaN coordinates', () => {
  assert.equal(pm.standardUnitPrice({ price: 1e308, amount: 1e-308, unit: 'g' }), null);
  assert.equal(pm.normalizeQuantity(1e308, 'kg'), null);
  assert.equal(pm.percentChange(1e-308, 1e308), null);
  const groups = pm.groupProducts([
    entry({ price: 1e308, amount: 1e-308, date: '2026-01-01' }),
    entry({ price: 1, amount: 1, date: '2026-02-01', createdAt: 2 })
  ]);
  assert.ok(!pm.buildChartSVG(groups[0], '$').includes('NaN'));
});

test('sanitizeEntry rejects non-string text and strips bidi spoofing', () => {
  assert.equal(pm.sanitizeEntry({ name: {}, price: 1, amount: 1, unit: 'g', date: '2026-01-01' }), null);
  assert.equal(pm.sanitizeEntry({ name: 'Milk', brand: 42, price: 1, amount: 1, unit: 'g', date: '2026-01-01' }), null);
  const spoof = pm.sanitizeEntry({ name: 'Milk\u202Egnp', price: 1, amount: 1, unit: 'g', date: '2026-01-01' });
  assert.ok(spoof && !spoof.name.includes('\u202E'));
  // ZWNJ (needed by Persian/Arabic names) is preserved.
  const fa = pm.sanitizeEntry({ name: 'می‌خواهم', price: 1, amount: 1, unit: 'g', date: '2026-01-01' });
  assert.ok(fa.name.includes('\u200C'));
});

test('basket reports why products were excluded', () => {
  const b = pm.basketInflation([
    entry({ name: 'Odd', brand: '', price: 1, amount: 1, unit: 'kg', date: '2026-01-01' }),
    entry({ name: 'Odd', brand: '', price: 1, amount: 1, unit: 'L', date: '2026-02-01', createdAt: 2 }),
    entry({ name: 'Once', brand: '', price: 1, amount: 1, unit: 'kg', date: '2026-01-01', createdAt: 3 })
  ], [pm.productKey('Odd', ''), pm.productKey('Once', '')]);
  assert.deepEqual(b.excludedDetails.map(d => d.reason).sort(),
    ['dimension-mismatch', 'single-purchase']);
});

test('prepareImport merges basket selection and currency, de-duplicates by id', () => {
  const existing = [entry({ id: 'keep-1' })];
  const payload = {
    app: 'PriceMemory', version: 1,
    settings: { currency: '€' },
    basketKeys: [pm.productKey('Coffee beans', 'Acme'), pm.productKey('Ghost', ''), 42],
    entries: [
      entry({ id: 'keep-1' }),                                   // duplicate -> skipped
      entry({ id: 'new-1', price: 10, date: '2026-02-01', createdAt: 2 }),
      { name: 'Broken', price: -1, amount: 1, unit: 'g', date: '2026-01-01' } // invalid
    ]
  };
  const prepared = pm.prepareImport(payload, existing, [], () => 'gen-1', 1000);
  assert.equal(prepared.added, 1);
  assert.equal(prepared.skipped, 2);
  assert.equal(prepared.currency, '€');
  // Ghost key pruned, real basket selection restored.
  assert.deepEqual(prepared.basketKeys, [pm.productKey('Coffee beans', 'Acme')]);
  // Re-importing the same backup adds nothing.
  const again = pm.prepareImport(payload, existing.concat(prepared.entriesToAdd),
    prepared.basketKeys, () => 'gen-2', 2000);
  assert.equal(again.added, 0);
});

test('prepareImport rejects malformed, oversized, and spoofed payloads', () => {
  assert.equal(pm.prepareImport(null, [], [], () => 'x', 0), null);
  assert.equal(pm.prepareImport({ entries: 'nope' }, [], [], () => 'x', 0), null);
  const huge = { entries: Array.from({ length: pm.MAX_IMPORT_ENTRIES + 1 }, () => entry()) };
  assert.equal(pm.prepareImport(huge, [], [], () => 'x', 0).error, 'too-many');
  const spoof = pm.prepareImport(
    { entries: [], settings: { currency: '<svg onload=1>' } }, [], [], () => 'x', 0);
  assert.equal(spoof.currency, null);
});

test('pruneBasketKeys drops stale and duplicate keys', () => {
  const entries = [entry()];
  assert.deepEqual(
    pm.pruneBasketKeys(entries, [pm.productKey('Coffee beans', 'Acme'),
      pm.productKey('Coffee beans', 'Acme'), 'gone|', null]),
    [pm.productKey('Coffee beans', 'Acme')]);
});

test('formatting stays readable for tiny and large values', () => {
  assert.equal(pm.formatAmount(0.0004, 'g'), '0.0004 g');
  assert.equal(pm.formatMoney(1234567.89, '$'), '$1,234,567.89');
  assert.equal(pm.formatMoney(9.5, '<b>'), '$9.50'); // spoofed currency falls back
  assert.ok(pm.formatPct(123456.7).includes('123,456'));
});

test('chartPoints only counts same-dimension purchases', () => {
  const groups = pm.groupProducts([
    entry({ price: 9, amount: 500, unit: 'g', date: '2026-01-01' }),
    entry({ price: 9, amount: 500, unit: 'ml', date: '2026-02-01', createdAt: 2 }),
    entry({ price: 10, amount: 500, unit: 'ml', date: '2026-03-01', createdAt: 3 })
  ]);
  assert.equal(pm.chartPoints(groups[0]).length, 2);
  assert.match(pm.buildChartSVG(groups[0], '$'), /<polyline/);
});
