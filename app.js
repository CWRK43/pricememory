'use strict';

/* PriceMemory — personal price memory.
   Pure logic first (unit-tested in Node), browser UI below.
   No network requests, no dependencies; data lives in localStorage. */

var UNITS = {
  g:   { factor: 1,    dimension: 'mass',   baseUnit: 'g',   standardPer: 'kg' },
  kg:  { factor: 1000, dimension: 'mass',   baseUnit: 'g',   standardPer: 'kg' },
  ml:  { factor: 1,    dimension: 'volume', baseUnit: 'ml',  standardPer: 'L' },
  L:   { factor: 1000, dimension: 'volume', baseUnit: 'ml',  standardPer: 'L' },
  pcs: { factor: 1,    dimension: 'count',  baseUnit: 'pcs', standardPer: 'pc' }
};

function isFiniteNumber(v) { return typeof v === 'number' && isFinite(v); }

var MAX_PRICE = 1e12;
var MAX_AMOUNT = 1e12;
var MAX_UNIT_PRICE = 1e15;
var MAX_IMPORT_ENTRIES = 20000;

/** Strip control / bidi-override characters that could spoof the UI. */
function cleanText(value, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  var cleaned = value
    .replace(/[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .trim();
  // Slice by code point so a surrogate pair is never split in half.
  return Array.from(cleaned).slice(0, maxLength).join('').trim();
}

/** Accept numbers and numeric strings (form data); reject booleans/objects. */
function numericValue(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return NaN;
}

/** Strict calendar date check: 2026-02-31 is invalid, not 2026-03-03. */
function isValidISODate(value) {
  if (typeof value !== 'string') return false;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  var year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  var days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days;
}

/** A currency symbol/code from storage or import: short, no markup/spoofing. */
function sanitizeCurrency(value) {
  var cleaned = cleanText(value, 8);
  if (!cleaned || /[\s<>&"'`]/.test(cleaned)) return null;
  return cleaned;
}

/** Normalize an amount+unit to base units (g, ml, or pcs). Returns null if invalid. */
function normalizeQuantity(amount, unit) {
  var def = UNITS[unit];
  if (!def || !isFiniteNumber(amount) || amount <= 0) return null;
  var baseAmount = amount * def.factor;
  if (!isFiniteNumber(baseAmount) || baseAmount <= 0) return null;
  return {
    baseAmount: baseAmount,
    dimension: def.dimension,
    baseUnit: def.baseUnit,
    standardPer: def.standardPer
  };
}

/**
 * Standardized unit price: per kg (mass), per L (volume), or per piece (count).
 * e.g. 500 g for $9.00 -> { value: 18, per: 'kg', dimension: 'mass' }
 */
function standardUnitPrice(entry) {
  if (!entry || !isFiniteNumber(entry.price) || entry.price < 0) return null;
  var q = normalizeQuantity(entry.amount, entry.unit);
  if (!q) return null;
  var standardBase = q.dimension === 'count' ? 1 : 1000; // 1 pc, or 1000 g / 1000 ml
  var value = (entry.price / q.baseAmount) * standardBase;
  if (!isFiniteNumber(value)) return null;
  return {
    value: value,
    per: q.standardPer,
    dimension: q.dimension
  };
}

/** Price per 100 g / 100 ml (handy for small packages); per piece for count. */
function pricePer100(entry) {
  if (!entry || !isFiniteNumber(entry.price) || entry.price < 0) return null;
  var q = normalizeQuantity(entry.amount, entry.unit);
  if (!q) return null;
  if (q.dimension === 'count') {
    var perPiece = entry.price / q.baseAmount;
    return isFiniteNumber(perPiece) ? { value: perPiece, per: 'pc', dimension: q.dimension } : null;
  }
  var per100 = (entry.price / q.baseAmount) * 100;
  if (!isFiniteNumber(per100)) return null;
  return {
    value: per100,
    per: q.dimension === 'mass' ? '100 g' : '100 ml',
    dimension: q.dimension
  };
}

function percentChange(oldValue, newValue) {
  if (!isFiniteNumber(oldValue) || !isFiniteNumber(newValue) || oldValue === 0) return null;
  var pct = ((newValue - oldValue) / oldValue) * 100;
  return isFiniteNumber(pct) ? pct : null;
}

/** Identity of a product: name + brand, case/space/unicode-normalization
 *  insensitive. Separators inside a name/brand are escaped so that
 *  ("a|b", "c") and ("a", "b|c") can never collide into one product. */
function productKey(name, brand) {
  function part(v) {
    return String(v || '').normalize('NFC').trim().toLowerCase()
      .replace(/\s+/g, ' ').replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
  }
  return part(name) + '|' + part(brand);
}

function entryTime(entry) {
  var t = Date.parse(entry && entry.date ? entry.date : '');
  return isNaN(t) ? 0 : t;
}

/** Chronological copy (oldest first); ties broken by creation time. */
function sortEntriesChronological(entries) {
  return (entries || []).slice().sort(function (a, b) {
    var d = entryTime(a) - entryTime(b);
    if (d !== 0) return d;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}

/**
 * Shrinkflation: compared with the previous purchase of the same
 * product+brand, the package got smaller while the price stayed
 * the same or rose. Returns one alert per occurrence.
 */
function detectShrinkflation(entries) {
  var sorted = sortEntriesChronological(entries);
  var alerts = [];
  for (var i = 1; i < sorted.length; i++) {
    var prev = sorted[i - 1];
    var cur = sorted[i];
    var prevQ = normalizeQuantity(prev.amount, prev.unit);
    var curQ = normalizeQuantity(cur.amount, cur.unit);
    if (!prevQ || !curQ || prevQ.dimension !== curQ.dimension) continue;
    var eps = 1e-9;
    if (curQ.baseAmount < prevQ.baseAmount - eps && cur.price >= prev.price - eps) {
      var prevUnit = standardUnitPrice(prev);
      var curUnit = standardUnitPrice(cur);
      alerts.push({
        date: cur.date,
        previousDate: prev.date,
        previousAmount: prev.amount,
        previousUnit: prev.unit,
        amount: cur.amount,
        unit: cur.unit,
        previousPrice: prev.price,
        price: cur.price,
        sizeChangePct: percentChange(prevQ.baseAmount, curQ.baseAmount),
        previousUnitPrice: prevUnit ? prevUnit.value : null,
        unitPrice: curUnit ? curUnit.value : null,
        per: curUnit ? curUnit.per : null,
        unitPriceChangePct: prevUnit && curUnit ? percentChange(prevUnit.value, curUnit.value) : null
      });
    }
  }
  return alerts;
}

/** Group entries into products with latest/previous, change, and alerts. */
function groupProducts(entries) {
  var map = new Map();
  (entries || []).forEach(function (entry) {
    var key = productKey(entry.name, entry.brand);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  });
  var groups = [];
  map.forEach(function (list, key) {
    var sorted = sortEntriesChronological(list);
    var latest = sorted[sorted.length - 1];
    var previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
    var latestUnit = standardUnitPrice(latest);
    var previousUnit = previous ? standardUnitPrice(previous) : null;
    var comparable = latestUnit && previousUnit && latestUnit.dimension === previousUnit.dimension;
    groups.push({
      key: key,
      name: latest.name,
      brand: latest.brand || '',
      entries: sorted,
      latest: latest,
      previous: previous,
      latestUnitPrice: latestUnit,
      previousUnitPrice: previousUnit,
      // Unit-price change vs previous purchase (fair even if pack size changed).
      changePct: comparable ? percentChange(previousUnit.value, latestUnit.value) : null,
      alerts: detectShrinkflation(sorted)
    });
  });
  return groups;
}

/**
 * Personal basket inflation.
 * Basket = one standard unit (1 kg / 1 L / 1 pc) of each included product.
 * Compares the basket priced at each product's earliest unit price vs its
 * latest unit price. If selectedKeys is non-empty, only those products are
 * used; otherwise every product with >= 2 purchases is used automatically.
 * Products with a single purchase cannot show change and are excluded
 * (reported in `excluded`).
 */
function basketInflation(entries, selectedKeys) {
  var groups = groupProducts(entries);
  var selected = Array.isArray(selectedKeys) ? selectedKeys.filter(Boolean) : [];
  var mode = selected.length > 0 ? 'selected' : 'auto';
  var candidates = mode === 'selected'
    ? groups.filter(function (g) { return selected.indexOf(g.key) !== -1; })
    : groups.filter(function (g) { return g.entries.length >= 2; });

  var items = [];
  var excluded = [];
  var excludedDetails = [];
  var earliestTotal = 0;
  var latestTotal = 0;

  candidates.forEach(function (g) {
    if (g.entries.length < 2) {
      excluded.push(g.key);
      excludedDetails.push({ key: g.key, reason: 'single-purchase' });
      return;
    }
    var first = standardUnitPrice(g.entries[0]);
    var last = standardUnitPrice(g.entries[g.entries.length - 1]);
    if (!first || !last || first.dimension !== last.dimension) {
      excluded.push(g.key);
      excludedDetails.push({ key: g.key, reason: 'dimension-mismatch' });
      return;
    }
    earliestTotal += first.value;
    latestTotal += last.value;
    items.push({
      key: g.key,
      name: g.name,
      brand: g.brand,
      per: last.per,
      earliestUnitPrice: first.value,
      latestUnitPrice: last.value,
      changePct: percentChange(first.value, last.value),
      earliestDate: g.entries[0].date,
      latestDate: g.entries[g.entries.length - 1].date
    });
  });

  items.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return {
    mode: mode,
    items: items,
    excluded: excluded,
    excludedDetails: excludedDetails,
    count: items.length,
    earliestTotal: items.length ? earliestTotal : null,
    latestTotal: items.length ? latestTotal : null,
    changePct: items.length ? percentChange(earliestTotal, latestTotal) : null
  };
}

function filterProducts(groups, query) {
  var q = String(query || '').normalize('NFC').trim().toLowerCase();
  if (!q) return groups.slice();
  function has(v) { return String(v || '').normalize('NFC').toLowerCase().indexOf(q) !== -1; }
  return groups.filter(function (g) {
    if (has(g.name) || has(g.brand)) return true;
    return g.entries.some(function (e) { return has(e.store); });
  });
}

function sortProducts(groups, mode) {
  var list = groups.slice();
  function byRecent(a, b) {
    var d = entryTime(b.latest) - entryTime(a.latest);
    return d !== 0 ? d : a.name.localeCompare(b.name);
  }
  if (mode === 'name') {
    list.sort(function (a, b) { return a.name.localeCompare(b.name) || byRecent(a, b); });
  } else if (mode === 'increase' || mode === 'decrease') {
    var dir = mode === 'increase' ? -1 : 1;
    list.sort(function (a, b) {
      if (a.changePct === null && b.changePct === null) return byRecent(a, b);
      if (a.changePct === null) return 1;  // no comparison -> last
      if (b.changePct === null) return -1;
      return dir * (a.changePct - b.changePct) || byRecent(a, b);
    });
  } else {
    list.sort(byRecent);
  }
  return list;
}

/** Validate/normalize an untrusted entry (form or import). Returns entry or null. */
function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  var name = cleanText(raw.name, 80);
  var brand = cleanText(raw.brand, 60);
  var store = cleanText(raw.store, 60);
  if (name === null || brand === null || store === null || !name) return null;
  var price = numericValue(raw.price);
  var amount = numericValue(raw.amount);
  var unit = typeof raw.unit === 'string' ? raw.unit : '';
  if (!isFiniteNumber(price) || price <= 0 || price > MAX_PRICE) return null;
  var roundedPrice = Math.round(price * 100) / 100;
  // A price that rounds to 0.00 would poison every unit-price comparison.
  if (!isFiniteNumber(roundedPrice) || roundedPrice < 0.01) return null;
  if (!isFiniteNumber(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  if (!normalizeQuantity(amount, unit)) return null;
  var unitPrice = standardUnitPrice({ price: roundedPrice, amount: amount, unit: unit });
  if (!unitPrice || unitPrice.value <= 0 || unitPrice.value > MAX_UNIT_PRICE) return null;
  if (!isValidISODate(raw.date)) return null;
  var id = cleanText(raw.id, 80);
  var createdAt = numericValue(raw.createdAt);
  return {
    id: id ? id : null,
    name: name,
    brand: brand,
    price: roundedPrice,
    amount: amount,
    unit: unit,
    store: store,
    date: raw.date,
    createdAt: isFiniteNumber(createdAt) && createdAt >= 0 && createdAt <= 4102444800000
      ? createdAt : 0
  };
}

/** Keep only basket keys that still match a product; de-duplicate. */
function pruneBasketKeys(entries, basketKeys) {
  var known = new Set(groupProducts(entries || []).map(function (g) { return g.key; }));
  var seen = new Set();
  return (Array.isArray(basketKeys) ? basketKeys : []).filter(function (key) {
    if (typeof key !== 'string' || !known.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Validate an imported payload and merge it with existing data.
 * De-duplicates by entry id (so re-importing your own backup is safe),
 * unions the basket selection, and sanitizes the currency.
 * Returns null for a malformed payload, { error: 'too-many' } when the
 * file holds more entries than a personal price memory should accept.
 */
function prepareImport(data, existingEntries, existingBasketKeys, idFactory, nowMs) {
  var rawEntries = Array.isArray(data) ? data : (data && data.entries);
  if (!Array.isArray(rawEntries)) return null;
  if (rawEntries.length > MAX_IMPORT_ENTRIES) return { error: 'too-many' };
  var existing = Array.isArray(existingEntries) ? existingEntries : [];
  var existingIds = new Set(existing.map(function (e) { return e.id; }));
  var entriesToAdd = [];
  var skipped = 0;
  rawEntries.forEach(function (raw) {
    var entry = sanitizeEntry(raw);
    if (!entry) { skipped++; return; }
    if (!entry.id) entry.id = idFactory();
    if (existingIds.has(entry.id)) { skipped++; return; }
    existingIds.add(entry.id);
    if (!entry.createdAt) entry.createdAt = (nowMs || 0) + entriesToAdd.length;
    entriesToAdd.push(entry);
  });
  var importedKeys = (!Array.isArray(data) && data && Array.isArray(data.basketKeys))
    ? data.basketKeys.slice(0, MAX_IMPORT_ENTRIES) : [];
  var mergedKeys = (Array.isArray(existingBasketKeys) ? existingBasketKeys : []).concat(importedKeys);
  return {
    entriesToAdd: entriesToAdd,
    added: entriesToAdd.length,
    skipped: skipped,
    basketKeys: pruneBasketKeys(existing.concat(entriesToAdd), mergedKeys),
    currency: (!Array.isArray(data) && data && data.settings)
      ? sanitizeCurrency(data.settings.currency) : null
  };
}

function formatMoney(value, currency) {
  if (!isFiniteNumber(value)) return '—';
  var cur = sanitizeCurrency(currency) || '$';
  var sign = value < 0 ? '-' : '';
  var abs = Math.abs(value).toFixed(2);
  // Group thousands manually (deterministic, no locale surprises).
  var dot = abs.indexOf('.');
  var intPart = dot === -1 ? abs : abs.slice(0, dot);
  if (intPart.length > 4 && intPart.indexOf('e') === -1) {
    abs = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dot === -1 ? '' : abs.slice(dot));
  }
  // Letter codes (CHF, kr) read better before the amount with a space.
  if (/^[A-Za-z]{2,}$/.test(cur)) return sign + cur + ' ' + abs;
  return sign + cur + abs;
}

function formatPct(pct) {
  if (!isFiniteNumber(pct)) return '—';
  var sign = pct > 0 ? '+' : '';
  if (Math.abs(pct) >= 10000) return sign + pct.toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
  return sign + pct.toFixed(1) + '%';
}

function formatAmount(amount, unit) {
  if (!isFiniteNumber(amount)) return '? ' + unit;
  var rounded = Math.round(amount * 1000) / 1000;
  // Tiny amounts (e.g. 0.0004 g of saffron) must not display as "0 g".
  var n = rounded === 0 && amount !== 0
    ? String(parseFloat(amount.toPrecision(3)))
    : String(rounded);
  return n + ' ' + unit;
}

/** Fictional demo purchases (clearly labelled in the UI), dated relative to today. */
function makeSampleData(now) {
  var base = now instanceof Date ? now : new Date();
  function daysAgo(d) {
    var t = new Date(base.getFullYear(), base.getMonth(), base.getDate() - d);
    var m = String(t.getMonth() + 1).padStart(2, '0');
    var day = String(t.getDate()).padStart(2, '0');
    return t.getFullYear() + '-' + m + '-' + day;
  }
  var rows = [
    ['Coffee beans', 'Acme', 8.99, 500, 'g', 'Corner Market', 180],
    ['Coffee beans', 'Acme', 9.49, 500, 'g', 'Corner Market', 90],
    ['Coffee beans', 'Acme', 9.49, 450, 'g', 'Corner Market', 7],
    ['Milk', 'Meadow', 1.29, 1, 'L', 'Corner Market', 180],
    ['Milk', 'Meadow', 1.39, 1, 'L', 'Corner Market', 90],
    ['Milk', 'Meadow', 1.45, 1, 'L', 'Corner Market', 7],
    ['Rice', 'Golden', 2.49, 1, 'kg', 'Big Store', 170],
    ['Rice', 'Golden', 10.99, 5, 'kg', 'Big Store', 80],
    ['Rice', 'Golden', 2.79, 1, 'kg', 'Corner Market', 6],
    ['Eggs', 'Farm', 3.60, 12, 'pcs', 'Corner Market', 160],
    ['Eggs', 'Farm', 3.60, 10, 'pcs', 'Corner Market', 60],
    ['Eggs', 'Farm', 4.20, 12, 'pcs', 'Corner Market', 5],
    ['Olive oil', 'Verde', 9.99, 750, 'ml', 'Big Store', 175],
    ['Olive oil', 'Verde', 11.49, 750, 'ml', 'Big Store', 20],
    ['Pasta', 'Roma', 1.19, 500, 'g', 'Big Store', 150],
    ['Pasta', 'Roma', 1.09, 500, 'g', 'Big Store', 15]
  ];
  return rows.map(function (r, i) {
    return {
      id: 'demo-' + (i + 1),
      name: r[0], brand: r[1], price: r[2], amount: r[3], unit: r[4],
      store: r[5], date: daysAgo(r[6]), createdAt: i + 1
    };
  });
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Chartable unit-price points: latest dimension only, never mixed. */
function chartPoints(group) {
  var allPoints = group.entries.map(function (e) {
    var u = standardUnitPrice(e);
    return u ? { date: e.date, time: entryTime(e), value: u.value, per: u.per, dimension: u.dimension } : null;
  }).filter(Boolean);
  var latestDimension = allPoints.length ? allPoints[allPoints.length - 1].dimension : null;
  return allPoints.filter(function (p) { return p.dimension === latestDimension; });
}

/** Inline SVG line chart of a product's standard unit price over time. */
function buildChartSVG(group, currency) {
  var points = chartPoints(group);
  if (points.length < 2) return '';

  var W = 320, H = 124, padL = 8, padR = 8, padT = 18, padB = 22;
  var values = points.map(function (p) { return p.value; });
  var min = Math.min.apply(null, values);
  var max = Math.max.apply(null, values);
  var span = max - min;
  var t0 = points[0].time;
  var t1 = points[points.length - 1].time;
  var tSpan = t1 - t0;

  function x(p, i) {
    if (tSpan === 0) return padL + (i / (points.length - 1)) * (W - padL - padR);
    return padL + ((p.time - t0) / tSpan) * (W - padL - padR);
  }
  function y(v) {
    if (span === 0) return padT + (H - padT - padB) / 2;
    return padT + (1 - (v - min) / span) * (H - padT - padB);
  }

  var coords = points.map(function (p, i) { return x(p, i).toFixed(1) + ',' + y(p.value).toFixed(1); });
  var dots = points.map(function (p, i) {
    return '<circle cx="' + x(p, i).toFixed(1) + '" cy="' + y(p.value).toFixed(1) +
      '" r="3.5" fill="#14532d"><title>' + escapeHtml(p.date) + ': ' +
      escapeHtml(formatMoney(p.value, currency)) + '/' + escapeHtml(p.per) + '</title></circle>';
  }).join('');
  var per = points[points.length - 1].per;
  var label = 'Unit price of ' + group.name + ' over time, from ' +
    formatMoney(points[0].value, currency) + ' per ' + per + ' on ' + points[0].date +
    ' to ' + formatMoney(points[points.length - 1].value, currency) + ' per ' + per +
    ' on ' + points[points.length - 1].date + '.';

  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + escapeHtml(label) + '">' +
    '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" stroke="#d7e0d2" stroke-width="1"/>' +
    '<polyline fill="none" stroke="#14532d" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + coords.join(' ') + '"/>' +
    dots +
    '<text x="' + padL + '" y="12" font-size="10" fill="#5b6b5e">max ' + escapeHtml(formatMoney(max, currency)) + '/' + escapeHtml(per) + '</text>' +
    '<text x="' + (W - padR) + '" y="12" font-size="10" fill="#5b6b5e" text-anchor="end">min ' + escapeHtml(formatMoney(min, currency)) + '/' + escapeHtml(per) + '</text>' +
    '<text x="' + padL + '" y="' + (H - 6) + '" font-size="10" fill="#5b6b5e">' + escapeHtml(points[0].date) + '</text>' +
    '<text x="' + (W - padR) + '" y="' + (H - 6) + '" font-size="10" fill="#5b6b5e" text-anchor="end">' + escapeHtml(points[points.length - 1].date) + '</text>' +
    '</svg>';
}

/* ------------------------------------------------------------------ */
/* Browser UI (skipped under Node, where only the logic above is used) */
/* ------------------------------------------------------------------ */

if (typeof document !== 'undefined') {
  var ENTRIES_KEY = 'pricememory.entries.v1';
  var SETTINGS_KEY = 'pricememory.settings.v1';
  var BASKET_KEY = 'pricememory.basket.v1';

  var state = {
    entries: loadJSON(ENTRIES_KEY, []),
    settings: loadJSON(SETTINGS_KEY, { currency: '$' }),
    basketKeys: loadJSON(BASKET_KEY, []),
    expanded: new Set(),
    deferredInstall: null
  };
  if (!Array.isArray(state.entries)) state.entries = [];
  state.entries = state.entries.map(sanitizeEntry).filter(Boolean);
  state.entries.forEach(function (e) { if (!e.id) e.id = makeId(); });
  if (!state.settings || !sanitizeCurrency(state.settings.currency)) state.settings = { currency: '$' };
  else state.settings = { currency: sanitizeCurrency(state.settings.currency) };
  // Drop stale basket keys (product deleted entry-by-entry, old format, …)
  // so the basket cannot get stuck in "selected" mode with nothing selected.
  state.basketKeys = pruneBasketKeys(state.entries, state.basketKeys);

  var els = {};
  ['status', 'currency', 'install-btn', 'install-hint', 'stat-products', 'stat-purchases',
   'stat-basket', 'stat-shrink', 'add-form', 'form-error', 'basket-result', 'basket-auto',
   'search', 'sort', 'product-list', 'empty-state', 'no-results',
   'export-btn', 'import-file', 'sample-btn', 'clear-btn', 'f-date'
  ].forEach(function (id) { els[id] = document.getElementById(id); });

  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (err) { return false; }
  }
  function saveAll() {
    var okEntries = saveJSON(ENTRIES_KEY, state.entries);
    var okSettings = saveJSON(SETTINGS_KEY, state.settings);
    var okBasket = saveJSON(BASKET_KEY, state.basketKeys);
    return okEntries && okSettings && okBasket;
  }
  /** Save, then announce success — or honestly warn that nothing was saved. */
  function persistAndAnnounce(successMsg) {
    if (saveAll()) announce(successMsg);
    else announce('Shown here, but NOT saved: browser storage is unavailable or full. Export a JSON backup now so you do not lose this data.');
  }
  function makeId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function currency() { return state.settings.currency || '$'; }
  function announce(msg) { els.status.textContent = msg; }
  function todayISO() {
    var t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') +
      '-' + String(t.getDate()).padStart(2, '0');
  }
  function arrow(pct) {
    if (!isFiniteNumber(pct) || Math.abs(pct) < 0.05) return '→';
    return pct > 0 ? '▲' : '▼';
  }
  function pctClass(pct) {
    if (!isFiniteNumber(pct) || Math.abs(pct) < 0.05) return 'flat';
    return pct > 0 ? 'up' : 'down';
  }

  function render() {
    var groups = groupProducts(state.entries);
    var basket = basketInflation(state.entries, state.basketKeys);
    var alertCount = groups.reduce(function (n, g) { return n + g.alerts.length; }, 0);

    els['stat-products'].textContent = String(groups.length);
    els['stat-purchases'].textContent = String(state.entries.length);
    els['stat-shrink'].textContent = String(alertCount);
    els['stat-basket'].textContent = basket.changePct === null ? '—' : formatPct(basket.changePct);
    els['stat-basket'].className = 'stat-value ' + pctClass(basket.changePct);

    renderBasket(basket);
    renderList(groups);
  }

  function renderBasket(basket) {
    var box = els['basket-result'];
    if (basket.count === 0) {
      var why = basket.excludedDetails.some(function (d) { return d.reason === 'dimension-mismatch'; })
        ? 'The products available so far changed quantity type (for example grams to millilitres), so their earliest and latest unit prices cannot be compared.'
        : (basket.mode === 'selected'
          ? 'Your selected basket products need at least two purchases each before inflation can be computed.'
          : 'Add at least two purchases of the same product and your basket inflation will appear here.');
      box.innerHTML = '<p class="muted">' + why + '</p>';
      return;
    }
    var modeLabel = basket.mode === 'selected'
      ? 'your selected basket (' + basket.count + (basket.count === 1 ? ' product' : ' products') + ')'
      : 'automatic basket (' + basket.count + (basket.count === 1 ? ' product' : ' products') + ' bought at least twice)';
    var rows = basket.items.map(function (it) {
      return '<tr><td dir="auto">' + escapeHtml(it.name) +
        (it.brand ? ' <span class="muted">(' + escapeHtml(it.brand) + ')</span>' : '') +
        '</td><td class="num">' + escapeHtml(formatMoney(it.earliestUnitPrice, currency())) + '/' + escapeHtml(it.per) +
        '</td><td class="num">' + escapeHtml(formatMoney(it.latestUnitPrice, currency())) + '/' + escapeHtml(it.per) +
        '</td><td class="num ' + pctClass(it.changePct) + '">' + arrow(it.changePct) + ' ' + formatPct(it.changePct) + '</td></tr>';
    }).join('');
    box.innerHTML =
      '<p class="basket-headline">Basket inflation: <strong class="' + pctClass(basket.changePct) + '">' +
      arrow(basket.changePct) + ' ' + formatPct(basket.changePct) + '</strong></p>' +
      '<p class="muted">The same fixed basket cost ' + escapeHtml(formatMoney(basket.earliestTotal, currency())) +
      ' at earliest unit prices and ' + escapeHtml(formatMoney(basket.latestTotal, currency())) +
      ' at latest unit prices — ' + escapeHtml(modeLabel) + '.</p>' +
      '<div class="table-wrap"><table class="basket-table"><thead><tr><th scope="col">Product</th>' +
      '<th scope="col" class="num">Earliest</th><th scope="col" class="num">Latest</th>' +
      '<th scope="col" class="num">Change</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      excludedNote(basket);
  }

  function excludedNote(basket) {
    if (!basket.excludedDetails.length) return '';
    var single = basket.excludedDetails.filter(function (d) { return d.reason === 'single-purchase'; }).length;
    var mismatch = basket.excludedDetails.length - single;
    var parts = [];
    if (single) parts.push(single + ' with only one purchase recorded');
    if (mismatch) parts.push(mismatch + ' whose quantity type changed (earliest vs. latest not comparable)');
    return '<p class="muted small">Excluded from this basket: ' + parts.join('; ') + '.</p>';
  }

  function shrinkAlertHtml(alert) {
    var pricePhrase = alert.price > alert.previousPrice
      ? 'while the price rose from ' + formatMoney(alert.previousPrice, currency()) +
        ' to ' + formatMoney(alert.price, currency())
      : 'while the price stayed ' + formatMoney(alert.price, currency());
    // No role="alert": the list re-renders on every search keystroke, and a
    // live region here would re-announce every historical alert each time.
    return '<div class="shrink-alert"><strong>⚠ Shrinkflation alert</strong> (' +
      escapeHtml(alert.date) + '): package shrank from ' +
      escapeHtml(formatAmount(alert.previousAmount, alert.previousUnit)) + ' to ' +
      escapeHtml(formatAmount(alert.amount, alert.unit)) + ' (' + formatPct(alert.sizeChangePct) + ') ' +
      escapeHtml(pricePhrase) + '. Unit price: ' +
      escapeHtml(formatMoney(alert.previousUnitPrice, currency())) + '/' + escapeHtml(alert.per) + ' → ' +
      escapeHtml(formatMoney(alert.unitPrice, currency())) + '/' + escapeHtml(alert.per) +
      ' (' + formatPct(alert.unitPriceChangePct) + ').</div>';
  }

  function productHtml(g) {
    var latest = g.latest;
    var unit = g.latestUnitPrice;
    var per100 = pricePer100(latest);
    var changeHtml;
    if (g.changePct === null) {
      changeHtml = '<div class="change flat">' + (g.entries.length < 2
        ? 'First recorded purchase'
        : 'Unit price not comparable with the previous purchase (quantity type changed)') + '</div>';
    } else {
      changeHtml = '<div class="change ' + pctClass(g.changePct) + '">' + arrow(g.changePct) + ' ' +
        formatPct(g.changePct) + ' <span class="vs">unit price vs previous purchase</span></div>';
    }
    var expanded = state.expanded.has(g.key);
    var historyRows = g.entries.slice().reverse().map(function (e) {
      var u = standardUnitPrice(e);
      return '<li><span class="h-date">' + escapeHtml(e.date) + '</span>' +
        '<strong>' + escapeHtml(formatMoney(e.price, currency())) + '</strong>' +
        '<span>' + escapeHtml(formatAmount(e.amount, e.unit)) + '</span>' +
        (u ? '<span class="h-unit">' + escapeHtml(formatMoney(u.value, currency())) + '/' + escapeHtml(u.per) + '</span>' : '') +
        (e.store ? '<span class="h-store" dir="auto">' + escapeHtml(e.store) + '</span>' : '') +
        '<button type="button" class="link-btn danger-link" data-action="delete-entry" data-id="' +
        escapeHtml(e.id) + '" aria-label="Delete purchase of ' + escapeHtml(g.name) + ' on ' + escapeHtml(e.date) + '">Delete</button></li>';
    }).join('');
    var chart = buildChartSVG(g, currency());
    var chartCount = chartPoints(g).length;

    return '<article class="product">' +
      '<div class="product-top"><div>' +
        '<h3 dir="auto">' + escapeHtml(g.name) + '</h3>' +
        (g.brand ? '<p class="brand-line" dir="auto">' + escapeHtml(g.brand) + '</p>' : '') +
        '<p class="brand-line">Latest: ' + escapeHtml(formatAmount(latest.amount, latest.unit)) +
        ' · ' + escapeHtml(latest.date) +
        (latest.store ? ' · <span dir="auto">' + escapeHtml(latest.store) + '</span>' : '') + '</p>' +
      '</div><div class="price-block">' +
        '<div class="latest-price">' + escapeHtml(formatMoney(latest.price, currency())) + '</div>' +
        (unit ? '<div class="unit-price">' + escapeHtml(formatMoney(unit.value, currency())) + ' / ' + escapeHtml(unit.per) +
          (per100 && per100.per !== unit.per && per100.per !== 'pc'
            ? ' · ' + escapeHtml(formatMoney(per100.value, currency())) + ' / ' + escapeHtml(per100.per) : '') +
          '</div>' : '') +
      '</div></div>' +
      changeHtml +
      g.alerts.map(shrinkAlertHtml).join('') +
      (chart ? '<div class="chart-wrap"><h4>Unit price over time</h4>' + chart +
        '<p class="chart-caption">' + (chartCount === g.entries.length
          ? g.entries.length + ' purchases'
          : chartCount + ' of ' + g.entries.length + ' purchases (same quantity type as the latest)') +
        ' · standard unit price per ' + escapeHtml(unit ? unit.per : '') + '</p></div>' : '') +
      '<div class="product-actions">' +
        '<label class="basket-check"><input type="checkbox" data-action="basket" data-key="' +
          escapeHtml(g.key) + '"' + (state.basketKeys.indexOf(g.key) !== -1 ? ' checked' : '') +
          '> In basket</label>' +
        '<button type="button" class="link-btn" data-action="toggle-history" data-key="' + escapeHtml(g.key) +
          '" aria-expanded="' + expanded + '">' + (expanded ? 'Hide history' : 'History (' + g.entries.length + ')') + '</button>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="link-btn danger-link" data-action="delete-product" data-key="' +
          escapeHtml(g.key) + '">Delete product</button>' +
      '</div>' +
      (expanded ? '<div class="history"><h4>Purchase history</h4><ul>' + historyRows + '</ul></div>' : '') +
      '</article>';
  }

  function renderList(groups) {
    groups = groups || groupProducts(state.entries);
    var visible = sortProducts(filterProducts(groups, els.search.value), els.sort.value);
    els['product-list'].innerHTML = visible.map(productHtml).join('');
    els['empty-state'].hidden = state.entries.length !== 0;
    els['no-results'].hidden = !(state.entries.length > 0 && visible.length === 0);
  }

  /* --- events --- */

  function ensureCurrencyOption() {
    // A currency code arriving via import may not be in the preset list.
    if (![].some.call(els.currency.options, function (o) { return o.value === currency(); })) {
      var opt = document.createElement('option');
      opt.value = currency();
      opt.textContent = currency();
      els.currency.appendChild(opt);
    }
    els.currency.value = currency();
  }
  function refocus(selector) {
    var el = els['product-list'].querySelector(selector);
    if (el) el.focus();
  }

  els['f-date'].value = todayISO();
  els['f-date'].max = todayISO();
  ensureCurrencyOption();
  els.currency.addEventListener('change', function () {
    state.settings.currency = els.currency.value;
    render();
    persistAndAnnounce('Currency set to ' + els.currency.value + '.');
  });

  els['add-form'].addEventListener('submit', function (ev) {
    ev.preventDefault();
    var fd = new FormData(els['add-form']);
    if (typeof fd.get('date') === 'string' && fd.get('date') > todayISO()) {
      els['form-error'].textContent = 'That date is in the future. PriceMemory records purchases you have already made — check the year.';
      els['form-error'].hidden = false;
      return;
    }
    var entry = sanitizeEntry({
      name: fd.get('name'), brand: fd.get('brand'), price: fd.get('price'),
      amount: fd.get('amount'), unit: fd.get('unit'), store: fd.get('store'),
      date: fd.get('date')
    });
    if (!entry) {
      els['form-error'].textContent = 'Please fill in product name, a price above 0, a quantity above 0 with its unit, and a valid date.';
      els['form-error'].hidden = false;
      return;
    }
    els['form-error'].hidden = true;
    entry.id = makeId();
    entry.createdAt = Date.now();
    state.entries.push(entry);
    render();
    persistAndAnnounce('Saved ' + entry.name + ' — ' + formatMoney(entry.price, currency()) +
      ' for ' + formatAmount(entry.amount, entry.unit) + '.');
    ['f-name', 'f-brand', 'f-price', 'f-amount', 'f-store'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    els['f-date'].value = todayISO();
    document.getElementById('f-name').focus();
  });

  els.search.addEventListener('input', function () { renderList(); });
  els.sort.addEventListener('change', function () { renderList(); });

  els['product-list'].addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-action]');
    if (!btn) return;
    var action = btn.getAttribute('data-action');
    if (action === 'toggle-history') {
      var key = btn.getAttribute('data-key');
      if (state.expanded.has(key)) state.expanded.delete(key); else state.expanded.add(key);
      renderList();
      refocus('[data-action="toggle-history"][data-key="' + CSS.escape(key) + '"]');
    } else if (action === 'delete-entry') {
      var id = btn.getAttribute('data-id');
      var entry = state.entries.find(function (e) { return e.id === id; });
      if (entry && window.confirm('Delete this purchase of ' + entry.name + ' on ' + entry.date + '?')) {
        state.entries = state.entries.filter(function (e) { return e.id !== id; });
        state.basketKeys = pruneBasketKeys(state.entries, state.basketKeys);
        render();
        persistAndAnnounce('Purchase deleted.');
        els.status.focus();
      }
    } else if (action === 'delete-product') {
      var pkey = btn.getAttribute('data-key');
      var group = groupProducts(state.entries).find(function (g) { return g.key === pkey; });
      if (group && window.confirm('Delete ' + group.name + ' and all ' + group.entries.length + ' purchase(s)?')) {
        state.entries = state.entries.filter(function (e) { return productKey(e.name, e.brand) !== pkey; });
        state.basketKeys = pruneBasketKeys(state.entries, state.basketKeys);
        render();
        persistAndAnnounce(group.name + ' deleted.');
        els.status.focus();
      }
    }
  });

  els['product-list'].addEventListener('change', function (ev) {
    var box = ev.target.closest('[data-action="basket"]');
    if (!box) return;
    var key = box.getAttribute('data-key');
    if (box.checked) {
      if (state.basketKeys.indexOf(key) === -1) state.basketKeys.push(key);
    } else {
      state.basketKeys = state.basketKeys.filter(function (k) { return k !== key; });
    }
    render();
    refocus('[data-action="basket"][data-key="' + CSS.escape(key) + '"]');
    persistAndAnnounce(state.basketKeys.length
      ? 'Basket updated: ' + state.basketKeys.length + ' product(s) selected.'
      : 'Basket selection cleared; using the automatic basket.');
  });

  els['basket-auto'].addEventListener('click', function () {
    state.basketKeys = [];
    render();
    persistAndAnnounce('Using the automatic basket (products bought at least twice).');
  });

  els['export-btn'].addEventListener('click', function () {
    var payload = {
      app: 'PriceMemory', version: 1, exportedAt: new Date().toISOString(),
      settings: state.settings, basketKeys: state.basketKeys, entries: state.entries
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'pricememory-export-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    announce('Exported ' + state.entries.length + ' purchase(s) as JSON.');
  });

  els['import-file'].addEventListener('change', function () {
    var file = els['import-file'].files && els['import-file'].files[0];
    els['import-file'].value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      announce('Import failed: that file is larger than 10 MB, far bigger than a PriceMemory backup should be.');
      return;
    }
    file.text().then(function (text) {
      var prepared = prepareImport(JSON.parse(text), state.entries, state.basketKeys, makeId, Date.now());
      if (!prepared) throw new Error('No entries array found.');
      if (prepared.error === 'too-many') {
        announce('Import failed: that file contains more than ' + MAX_IMPORT_ENTRIES + ' purchases.');
        return;
      }
      state.entries = state.entries.concat(prepared.entriesToAdd);
      state.basketKeys = prepared.basketKeys;
      if (prepared.currency) {
        state.settings.currency = prepared.currency;
        ensureCurrencyOption();
      }
      render();
      persistAndAnnounce('Import complete: ' + prepared.added + ' purchase(s) added, ' +
        prepared.skipped + ' skipped (invalid or already present).');
    }).catch(function () {
      announce('Import failed: that file is not a valid PriceMemory JSON export.');
    });
  });

  els['sample-btn'].addEventListener('click', function () {
    var demo = makeSampleData(new Date());
    var existingIds = new Set(state.entries.map(function (e) { return e.id; }));
    var fresh = demo.filter(function (e) { return !existingIds.has(e.id); });
    if (fresh.length === 0) {
      announce('Demo data is already loaded.');
      return;
    }
    state.entries = state.entries.concat(fresh);
    render();
    persistAndAnnounce('Demo data loaded: ' + fresh.length + ' fictional sample purchases added. Delete them any time.');
  });

  els['clear-btn'].addEventListener('click', function () {
    if (!state.entries.length && !state.basketKeys.length) { announce('There is no data to clear.'); return; }
    if (window.confirm('Delete ALL ' + state.entries.length + ' purchase(s), your basket selection, and your currency setting from this device? This cannot be undone. Export first if you want a backup.')) {
      state.entries = [];
      state.basketKeys = [];
      state.settings = { currency: '$' };
      state.expanded.clear();
      var removed = true;
      [ENTRIES_KEY, SETTINGS_KEY, BASKET_KEY].forEach(function (key) {
        try { localStorage.removeItem(key); } catch (err) { removed = false; }
      });
      ensureCurrencyOption();
      render();
      announce(removed
        ? 'All data cleared from this device.'
        : 'Data cleared here, but browser storage could not be updated; it may reappear on reload.');
      els.status.focus();
    }
  });

  /* --- install prompt --- */
  var isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  // The menu instruction only exists on mobile browsers; on desktop the
  // install button / address-bar icon is the route (no dead instruction).
  var isMobileBrowser = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isStandalone && isMobileBrowser) els['install-hint'].hidden = false;

  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    state.deferredInstall = ev;
    els['install-btn'].hidden = false;
    els['install-hint'].hidden = true;
  });
  els['install-btn'].addEventListener('click', function () {
    if (!state.deferredInstall) return;
    state.deferredInstall.prompt();
    state.deferredInstall.userChoice.then(function (choice) {
      if (choice.outcome === 'accepted') announce('PriceMemory installed. It now works offline.');
      state.deferredInstall = null;
      els['install-btn'].hidden = true;
      if (!isStandalone && isMobileBrowser) els['install-hint'].hidden = false;
    });
  });
  window.addEventListener('appinstalled', function () {
    els['install-btn'].hidden = true;
    els['install-hint'].hidden = true;
    announce('PriceMemory installed. It now works offline.');
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {
        /* Offline support is progressive enhancement; the app still works. */
      });
    });
  }

  render();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    UNITS: UNITS,
    normalizeQuantity: normalizeQuantity,
    standardUnitPrice: standardUnitPrice,
    pricePer100: pricePer100,
    percentChange: percentChange,
    productKey: productKey,
    sortEntriesChronological: sortEntriesChronological,
    detectShrinkflation: detectShrinkflation,
    groupProducts: groupProducts,
    basketInflation: basketInflation,
    filterProducts: filterProducts,
    sortProducts: sortProducts,
    sanitizeEntry: sanitizeEntry,
    formatMoney: formatMoney,
    formatPct: formatPct,
    formatAmount: formatAmount,
    makeSampleData: makeSampleData,
    buildChartSVG: buildChartSVG,
    chartPoints: chartPoints,
    escapeHtml: escapeHtml,
    cleanText: cleanText,
    isValidISODate: isValidISODate,
    sanitizeCurrency: sanitizeCurrency,
    pruneBasketKeys: pruneBasketKeys,
    prepareImport: prepareImport,
    MAX_IMPORT_ENTRIES: MAX_IMPORT_ENTRIES
  };
}
