'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const pm = require('../app.js');

const root = path.join(__dirname, '..');

/* --- translation coverage --- */

test('en and fa dictionaries have exactly the same keys, none empty', () => {
  const enKeys = Object.keys(pm.I18N.en).sort();
  const faKeys = Object.keys(pm.I18N.fa).sort();
  assert.deepEqual(faKeys, enKeys);
  for (const lang of ['en', 'fa']) {
    for (const key of enKeys) {
      assert.equal(typeof pm.I18N[lang][key], 'string', `${lang}.${key}`);
      assert.ok(pm.I18N[lang][key].trim().length > 0, `${lang}.${key} is empty`);
    }
  }
});

test('placeholders match between en and fa for every key', () => {
  const placeholders = (s) => (s.match(/\{[a-zA-Z]+\}/g) || []).sort();
  for (const key of Object.keys(pm.I18N.en)) {
    assert.deepEqual(placeholders(pm.I18N.fa[key]), placeholders(pm.I18N.en[key]),
      `placeholder mismatch in ${key}`);
  }
});

test('Persian strings contain no leftover English (except PriceMemory / JSON)', () => {
  for (const [key, value] of Object.entries(pm.I18N.fa)) {
    const stripped = value
      .replace(/PriceMemory/g, '')
      .replace(/JSON/g, '')
      .replace(/\{[a-zA-Z]+\}/g, '');
    assert.ok(!/[A-Za-z]/.test(stripped), `fa.${key} has Latin text: ${value}`);
    assert.ok(/[\u0600-\u06FF]/.test(value), `fa.${key} has no Persian text`);
  }
  for (const [unit, label] of Object.entries(pm.UNIT_LABELS.fa)) {
    assert.ok(!/[A-Za-z]/.test(label), `fa unit ${unit} not translated`);
  }
  assert.deepEqual(Object.keys(pm.UNIT_LABELS.fa).sort(),
    Object.keys(pm.UNIT_LABELS.en).sort());
});

test('every data-i18n key in index.html exists in both dictionaries', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-placeholder|-aria)?="([a-zA-Z]+)"/g)]
    .map((m) => m[1]);
  assert.ok(keys.length >= 40, `expected many i18n hooks, got ${keys.length}`);
  for (const key of new Set(keys)) {
    assert.ok(key in pm.I18N.en, `index.html key ${key} missing in en`);
    assert.ok(key in pm.I18N.fa, `index.html key ${key} missing in fa`);
  }
  // Visible language switcher with both options.
  assert.match(html, /<select id="language"/);
  assert.match(html, /<option value="en">EN<\/option>/);
  assert.match(html, /<option value="fa">فارسی<\/option>/);
});

test('storage keys for user data are unchanged; language has its own key', () => {
  const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.ok(src.includes("'pricememory.entries.v1'"));
  assert.ok(src.includes("'pricememory.settings.v1'"));
  assert.ok(src.includes("'pricememory.basket.v1'"));
  assert.ok(src.includes("'pricememory.language.v1'"));
});

test('detectLanguage: stored choice wins, fa* browser -> fa, else en', () => {
  assert.equal(pm.detectLanguage('fa', 'en-US'), 'fa');
  assert.equal(pm.detectLanguage('en', 'fa-IR'), 'en');
  assert.equal(pm.detectLanguage(null, 'fa-IR'), 'fa');
  assert.equal(pm.detectLanguage(null, 'fa'), 'fa');
  assert.equal(pm.detectLanguage('de', 'fa-IR'), 'fa'); // invalid stored ignored
  assert.equal(pm.detectLanguage(null, 'en-GB'), 'en');
  assert.equal(pm.detectLanguage(null, ''), 'en');
  assert.equal(pm.detectLanguage(null, undefined), 'en');
});

test('translate substitutes placeholders and falls back safely', () => {
  assert.equal(pm.translate('fa', 'saved', { name: 'شیر', price: '۱', amount: '۲' }),
    'شیر ثبت شد — ۱ برای ۲.');
  assert.equal(pm.translate('xx', 'statProducts'), 'Products');
  assert.equal(pm.translate('fa', 'no-such-key'), 'no-such-key');
});

/* --- localized formatting --- */

test('Persian money / percent / amount / count use fa-IR digits', () => {
  assert.equal(pm.formatMoney(9.5, '$', 'fa'), '۹٫۵۰ $');
  assert.equal(pm.formatMoney(1234567.89, 'CHF', 'fa'), '۱٬۲۳۴٬۵۶۷٫۸۹ CHF');
  assert.equal(pm.formatMoney(-2, '€', 'fa'), '\u200e\u2212۲٫۰۰ €'); // Intl fa-IR minus
  assert.equal(pm.formatPct(11.111, 'fa'), '+۱۱٫۱٪');
  assert.equal(pm.formatPct(-10, 'fa'), '\u2212۱۰٫۰٪');
  assert.equal(pm.formatAmount(500, 'g', 'fa'), '۵۰۰ گرم');
  assert.equal(pm.formatAmount(1.5, 'kg', 'fa'), '۱٫۵ کیلوگرم');
  assert.equal(pm.formatAmount(0.0004, 'g', 'fa'), '۰٫۰۰۰۴ گرم');
  assert.equal(pm.formatAmount(12, 'pcs', 'fa'), '۱۲ عدد');
  assert.equal(pm.formatCount(16, 'fa'), '۱۶');
  // English formatting is untouched.
  assert.equal(pm.formatMoney(9.5, '$', 'en'), '$9.50');
  assert.equal(pm.formatMoney(9.5, '$'), '$9.50');
  assert.equal(pm.formatPct(11.111, 'en'), '+11.1%');
  assert.equal(pm.formatAmount(500, 'g', 'en'), '500 g');
  assert.equal(pm.formatCount(16, 'en'), '16');
});

test('Persian dates use the Persian calendar; English keeps ISO', () => {
  const fa = pm.formatDate('2026-01-01', 'fa');
  assert.match(fa, /[۰-۹]/);
  assert.ok(!/2026/.test(fa), `expected Persian calendar date, got ${fa}`);
  assert.equal(pm.formatDate('2026-01-01', 'en'), '2026-01-01');
  assert.equal(pm.formatDate('2026-01-01'), '2026-01-01');
  assert.equal(pm.formatDate('not-a-date', 'fa'), 'not-a-date');
});

test('unit labels localize without changing stored unit codes', () => {
  assert.equal(pm.unitLabel('kg', 'fa'), 'کیلوگرم');
  assert.equal(pm.unitLabel('100 ml', 'fa'), '۱۰۰ میلی‌لیتر');
  assert.equal(pm.unitLabel('pc', 'fa'), 'عدد');
  assert.equal(pm.unitLabel('kg', 'en'), 'kg');
  assert.equal(pm.unitLabel('oz', 'fa'), 'oz'); // unknown passes through
});

/* --- demo data in both languages --- */

test('demo data is Persian in fa, English in en, same ids and math', () => {
  const en = pm.makeSampleData(new Date(2026, 5, 15), 'en');
  const fa = pm.makeSampleData(new Date(2026, 5, 15), 'fa');
  assert.deepEqual(fa.map((e) => e.id), en.map((e) => e.id));
  assert.deepEqual(fa.map((e) => [e.price, e.amount, e.unit, e.date]),
    en.map((e) => [e.price, e.amount, e.unit, e.date]));
  assert.ok(fa.every((e) => pm.sanitizeEntry(e)));
  assert.ok(fa.every((e) => /[\u0600-\u06FF]/.test(e.name + e.brand + e.store)));
  assert.ok(!fa.some((e) => /[A-Za-z]/.test(e.name + e.brand + e.store)));
  const alerts = pm.groupProducts(fa).reduce((n, g) => n + g.alerts.length, 0);
  assert.equal(alerts, 2);
  assert.ok(pm.basketInflation(fa, [], 'fa').changePct > 0);
});

test('demoDisplayText re-labels demo entries, never user entries', () => {
  const enDemo = pm.makeSampleData(new Date(2026, 5, 15), 'en')[0];
  assert.deepEqual(pm.demoDisplayText(enDemo, 'fa'),
    { name: 'دانهٔ قهوه', brand: 'آکمه', store: 'فروشگاه سر کوچه' });
  const faDemo = pm.makeSampleData(new Date(2026, 5, 15), 'fa')[3];
  assert.deepEqual(pm.demoDisplayText(faDemo, 'en'),
    { name: 'Milk', brand: 'Meadow', store: 'Corner Market' });
  assert.equal(pm.demoDisplayText({ id: 'user-1', name: 'Milk' }, 'fa'), null);
  assert.equal(pm.demoDisplayText({ id: 'demo-999' }, 'fa'), null);
  assert.equal(pm.demoDisplayText(null, 'fa'), null);
});

/* --- chart --- */

test('chart is localized and stays LTR in Persian', () => {
  const groups = pm.groupProducts(pm.makeSampleData(new Date(2026, 5, 15), 'en'));
  const coffee = groups.find((g) => g.name === 'Coffee beans');
  const svgFa = pm.buildChartSVG(coffee, '$', 'fa');
  assert.match(svgFa, /direction="ltr"/);
  assert.match(svgFa, /بیشینه/);
  assert.match(svgFa, /کمینه/);
  assert.ok(!/Unit price|max |min /.test(svgFa), 'English left in fa chart');
  assert.match(svgFa, /[۰-۹]/);
  const svgEn = pm.buildChartSVG(coffee, '$', 'en');
  assert.match(svgEn, /aria-label="Unit price of Coffee beans/);
  assert.match(svgEn, /max \$/);
});

/* --- browser smoke test with a stub DOM --- */

function stubElement() {
  return {
    textContent: '', innerHTML: '', hidden: false, value: '', className: '',
    options: [{ value: '$' }, { value: '€' }],
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    setAttribute() {}, getAttribute() { return null; },
    focus() {}, querySelector() { return null; }
  };
}

function loadApp({ storage, navigatorLanguage }) {
  const elements = {};
  const document = {
    documentElement: { lang: '', dir: '' },
    title: '',
    getElementById(id) {
      if (!elements[id]) elements[id] = stubElement();
      return elements[id];
    },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  elements.search = stubElement(); elements.search.value = '';
  elements.sort = stubElement(); elements.sort.value = 'recent';
  const sandbox = {
    console,
    document,
    navigator: { language: navigatorLanguage, userAgent: 'Node', platform: '', maxTouchPoints: 0 },
    localStorage: {
      getItem: (k) => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: (k) => { delete storage[k]; }
    },
    window: {
      matchMedia: () => ({ matches: false }),
      addEventListener() {},
      location: { protocol: 'https:' }
    }
  };
  sandbox.window.navigator = sandbox.navigator;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sandbox);
  return { elements, document, storage };
}

test('fa browser: RTL Persian UI, demo re-labelled, user data untouched', () => {
  const demoEn = pm.makeSampleData(new Date(), 'en');
  const userEntry = {
    id: 'user-1', name: 'My Tea', brand: '', price: 4, amount: 250,
    unit: 'g', store: 'Shop', date: '2026-01-02', createdAt: 99
  };
  const entriesJson = JSON.stringify(demoEn.concat([userEntry]));
  const storage = {
    'pricememory.entries.v1': entriesJson,
    'pricememory.settings.v1': JSON.stringify({ currency: '€' }),
    'pricememory.basket.v1': JSON.stringify([pm.productKey('Milk', 'Meadow')])
  };
  const { elements, document } = loadApp({ storage, navigatorLanguage: 'fa-IR' });

  assert.equal(document.documentElement.lang, 'fa');
  assert.equal(document.documentElement.dir, 'rtl');
  assert.match(document.title, /حافظهٔ شخصی/);
  const list = elements['product-list'].innerHTML;
  assert.ok(list.includes('دانهٔ قهوه'), 'demo coffee shown in Persian');
  assert.ok(list.includes('شیر'), 'demo milk shown in Persian');
  assert.ok(!list.includes('Coffee beans'), 'no English demo name left');
  assert.ok(list.includes('My Tea'), 'user entry shown exactly as entered');
  assert.ok(list.includes('هشدار کوچک‌شدن بسته'), 'shrinkflation alert in Persian');
  assert.ok(!list.includes('Shrinkflation alert'));
  assert.match(elements['stat-purchases'].textContent, /[۰-۹]/);
  const basket = elements['basket-result'].innerHTML;
  assert.ok(basket.includes('تورم سبد'), 'basket headline in Persian');
  assert.ok(basket.includes('شیر'), 'basket demo name in Persian');
  assert.ok(!basket.includes('Milk'));
  // Rendering in Persian must not rewrite stored user data.
  assert.equal(storage['pricememory.entries.v1'], entriesJson);
  assert.equal(storage['pricememory.settings.v1'], JSON.stringify({ currency: '€' }));
  assert.equal(storage['pricememory.basket.v1'],
    JSON.stringify([pm.productKey('Milk', 'Meadow')]));

  // Switching to English: LTR, English demo labels, language key saved,
  // user data still byte-identical.
  elements.language.value = 'en';
  elements.language.listeners.change();
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.documentElement.dir, 'ltr');
  assert.ok(elements['product-list'].innerHTML.includes('Coffee beans'));
  assert.equal(storage['pricememory.language.v1'], '"en"');
  assert.equal(storage['pricememory.entries.v1'], entriesJson);
  assert.equal(storage['pricememory.settings.v1'], JSON.stringify({ currency: '€' }));
});

test('en browser with stored fa choice starts in Persian', () => {
  const storage = { 'pricememory.language.v1': '"fa"' };
  const { document } = loadApp({ storage, navigatorLanguage: 'en-US' });
  assert.equal(document.documentElement.lang, 'fa');
  assert.equal(document.documentElement.dir, 'rtl');
});
