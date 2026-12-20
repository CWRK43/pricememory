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

/* ------------------------------------------------------------------ */
/* Internationalization (English / Persian).                           */
/* The UI language is a display preference only: it never changes     */
/* stored entries, basket keys, or the currency setting.              */
/* ------------------------------------------------------------------ */

var SUPPORTED_LANGUAGES = ['en', 'fa'];

var I18N = {
  en: {
    metaTitle: 'PriceMemory — your personal price memory',
    metaDescription: 'PriceMemory — record product prices over time, compare unit prices, spot shrinkflation, and track your personal basket inflation. All data stays on your device.',
    skipLink: 'Skip to main content',
    tagline: 'Remember what things used to cost.',
    languageLabel: 'Language',
    languageAria: 'Interface language',
    languageSet: 'Language set to English.',
    currencyLabel: 'Currency',
    currencyAria: 'Currency symbol or code',
    currencySet: 'Currency set to {currency}.',
    installBtn: 'Install app',
    installHint: 'To install: open your browser menu and choose “Add to Home Screen” or “Install app”. PriceMemory then works offline, like a native app.',
    installed: 'PriceMemory installed. It now works offline.',
    statsAria: 'Summary',
    statProducts: 'Products',
    statPurchases: 'Purchases',
    statBasket: 'Basket inflation',
    statShrink: 'Shrinkflation alerts',
    addHeading: 'Add a purchase',
    productName: 'Product name *',
    productNamePlaceholder: 'e.g. Coffee beans',
    brand: 'Brand',
    brandPlaceholder: 'e.g. Acme',
    optional: '(optional)',
    pricePaid: 'Price paid *',
    pricePlaceholder: '8.99',
    quantityAmount: 'Quantity amount *',
    amountPlaceholder: '500',
    quantityUnit: 'Quantity unit *',
    unitG: 'g (grams)',
    unitKg: 'kg (kilograms)',
    unitMl: 'ml (millilitres)',
    unitL: 'L (litres)',
    unitPcs: 'pcs (pieces)',
    store: 'Store',
    storePlaceholder: 'e.g. Corner Market',
    dateLabel: 'Date *',
    savePurchase: 'Save purchase',
    futureDateError: 'That date is in the future. PriceMemory records purchases you have already made — check the year.',
    formError: 'Please fill in product name, a price above 0, a quantity above 0 with its unit, and a valid date.',
    saved: 'Saved {name} — {price} for {amount}.',
    basketHeading: 'Your basket inflation',
    basketExplain: 'A fixed basket of one standard unit (1 kg, 1 L, or 1 piece) of each product, priced at its earliest vs. latest unit price. Tick “In basket” on products to choose your own basket; with nothing ticked, every product bought at least twice is used.',
    basketAutoBtn: 'Use automatic basket',
    basketWhyDimension: 'The products available so far changed quantity type (for example grams to millilitres), so their earliest and latest unit prices cannot be compared.',
    basketWhySelected: 'Your selected basket products need at least two purchases each before inflation can be computed.',
    basketWhyAuto: 'Add at least two purchases of the same product and your basket inflation will appear here.',
    basketHeadline: 'Basket inflation:',
    basketSummary: 'The same fixed basket cost {earliest} at earliest unit prices and {latest} at latest unit prices — {mode}.',
    basketModeSelectedOne: 'your selected basket ({count} product)',
    basketModeSelectedMany: 'your selected basket ({count} products)',
    basketModeAutoOne: 'automatic basket ({count} product bought at least twice)',
    basketModeAutoMany: 'automatic basket ({count} products bought at least twice)',
    tableProduct: 'Product',
    tableEarliest: 'Earliest',
    tableLatest: 'Latest',
    tableChange: 'Change',
    excludedNote: 'Excluded from this basket: {parts}.',
    excludedSingle: '{count} with only one purchase recorded',
    excludedMismatch: '{count} whose quantity type changed (earliest vs. latest not comparable)',
    productsHeading: 'Products',
    searchLabel: 'Search products',
    searchPlaceholder: 'Search name, brand, or store…',
    sortLabel: 'Sort by',
    sortRecent: 'Most recent',
    sortIncrease: 'Biggest unit-price increase',
    sortDecrease: 'Biggest unit-price decrease',
    sortName: 'Name (A–Z)',
    emptyState: 'No purchases yet. Add your first purchase above, or load the clearly labelled demo data below to explore.',
    noResults: 'No products match your search.',
    dataHeading: 'Your data',
    dataExplain: 'Everything is stored only in this browser on this device (localStorage). Nothing is sent anywhere. Export a backup before clearing browser data.',
    exportBtn: 'Export JSON',
    importBtn: 'Import JSON',
    sampleBtn: 'Load demo data',
    clearBtn: 'Clear all data',
    demoNote: 'Demo data is fictional sample purchases, added only when you press the button. You can delete them like any other entry, or clear all data.',
    footer: 'PriceMemory · On-device only · Works offline after first load · No accounts, no store APIs, no tracking.',
    storageWarning: 'Shown here, but NOT saved: browser storage is unavailable or full. Export a JSON backup now so you do not lose this data.',
    shrinkTitle: '⚠ Shrinkflation alert',
    shrinkBody: '({date}): package shrank from {previousAmount} to {amount} ({sizeChange}) {pricePhrase}. Unit price: {previousUnitPrice} → {unitPrice} ({unitPriceChange}).',
    shrinkPriceRose: 'while the price rose from {previousPrice} to {price}',
    shrinkPriceStayed: 'while the price stayed {price}',
    firstPurchase: 'First recorded purchase',
    notComparable: 'Unit price not comparable with the previous purchase (quantity type changed)',
    changeVsPrevious: 'unit price vs previous purchase',
    latestLine: 'Latest: {amount} · {date}',
    chartHeading: 'Unit price over time',
    chartCaptionAll: '{count} purchases · standard unit price per {per}',
    chartCaptionSome: '{count} of {total} purchases (same quantity type as the latest) · standard unit price per {per}',
    chartAria: 'Unit price of {name} over time, from {from} per {per} on {fromDate} to {to} per {per} on {toDate}.',
    chartMax: 'max {value}',
    chartMin: 'min {value}',
    inBasket: 'In basket',
    hideHistory: 'Hide history',
    showHistory: 'History ({count})',
    deleteProduct: 'Delete product',
    historyHeading: 'Purchase history',
    deleteEntry: 'Delete',
    deleteEntryAria: 'Delete purchase of {name} on {date}',
    deleteEntryConfirm: 'Delete this purchase of {name} on {date}?',
    purchaseDeleted: 'Purchase deleted.',
    deleteProductConfirm: 'Delete {name} and all {count} purchase(s)?',
    productDeleted: '{name} deleted.',
    basketUpdated: 'Basket updated: {count} product(s) selected.',
    basketCleared: 'Basket selection cleared; using the automatic basket.',
    basketAutoMsg: 'Using the automatic basket (products bought at least twice).',
    exported: 'Exported {count} purchase(s) as JSON.',
    importTooLarge: 'Import failed: that file is larger than 10 MB, far bigger than a PriceMemory backup should be.',
    importTooMany: 'Import failed: that file contains more than {max} purchases.',
    importComplete: 'Import complete: {added} purchase(s) added, {skipped} skipped (invalid or already present).',
    importInvalid: 'Import failed: that file is not a valid PriceMemory JSON export.',
    demoAlready: 'Demo data is already loaded.',
    demoLoaded: 'Demo data loaded: {count} fictional sample purchases added. Delete them any time.',
    noDataToClear: 'There is no data to clear.',
    clearConfirm: 'Delete ALL {count} purchase(s), your basket selection, and your currency setting from this device? Your language choice is kept. This cannot be undone. Export first if you want a backup.',
    cleared: 'All data cleared from this device.',
    clearedStorageFail: 'Data cleared here, but browser storage could not be updated; it may reappear on reload.'
  },
  fa: {
    metaTitle: 'PriceMemory — حافظهٔ شخصی قیمت‌های شما',
    metaDescription: 'PriceMemory — قیمت کالاها را در طول زمان ثبت کنید، قیمت واحد را مقایسه کنید، کوچک‌شدن بسته‌ها را ببینید و تورم سبد شخصی‌تان را دنبال کنید. همهٔ داده‌ها روی دستگاه شما می‌ماند.',
    skipLink: 'پرش به محتوای اصلی',
    tagline: 'به یاد بیاورید هر چیز قبلاً چقدر می‌ارزید.',
    languageLabel: 'زبان',
    languageAria: 'زبان رابط کاربری',
    languageSet: 'زبان رابط فارسی شد.',
    currencyLabel: 'ارز',
    currencyAria: 'نماد یا کد ارز',
    currencySet: 'ارز روی {currency} تنظیم شد.',
    installBtn: 'نصب برنامه',
    installHint: 'برای نصب: منوی مرورگر را باز کنید و «افزودن به صفحهٔ اصلی» یا «نصب برنامه» را انتخاب کنید. بعد از آن PriceMemory آفلاین و مثل یک برنامهٔ بومی کار می‌کند.',
    installed: 'PriceMemory نصب شد. حالا آفلاین هم کار می‌کند.',
    statsAria: 'خلاصه',
    statProducts: 'محصول‌ها',
    statPurchases: 'خریدها',
    statBasket: 'تورم سبد',
    statShrink: 'هشدارهای کوچک‌شدن بسته',
    addHeading: 'افزودن خرید',
    productName: 'نام محصول *',
    productNamePlaceholder: 'مثلاً دانهٔ قهوه',
    brand: 'برند',
    brandPlaceholder: 'مثلاً آکمه',
    optional: '(اختیاری)',
    pricePaid: 'قیمت پرداختی *',
    pricePlaceholder: '۸٫۹۹',
    quantityAmount: 'مقدار *',
    amountPlaceholder: '۵۰۰',
    quantityUnit: 'واحد مقدار *',
    unitG: 'گرم',
    unitKg: 'کیلوگرم',
    unitMl: 'میلی‌لیتر',
    unitL: 'لیتر',
    unitPcs: 'عدد',
    store: 'فروشگاه',
    storePlaceholder: 'مثلاً فروشگاه سر کوچه',
    dateLabel: 'تاریخ *',
    savePurchase: 'ثبت خرید',
    futureDateError: 'این تاریخ در آینده است. PriceMemory خریدهایی را ثبت می‌کند که انجام داده‌اید؛ سال را بررسی کنید.',
    formError: 'نام محصول، قیمتی بیشتر از صفر، مقداری بیشتر از صفر همراه با واحدش و تاریخی معتبر وارد کنید.',
    saved: '{name} ثبت شد — {price} برای {amount}.',
    basketHeading: 'تورم سبد شما',
    basketExplain: 'سبدی ثابت از یک واحد استاندارد (۱ کیلوگرم، ۱ لیتر یا ۱ عدد) از هر محصول، با قیمت واحدِ نخستین خرید در برابر تازه‌ترین خرید. برای انتخاب سبد خودتان، روی محصول‌ها گزینهٔ «در سبد» را بزنید؛ اگر هیچ‌کدام انتخاب نشده باشد، همهٔ محصول‌هایی که دست‌کم دو بار خریده شده‌اند به کار می‌روند.',
    basketAutoBtn: 'استفاده از سبد خودکار',
    basketWhyDimension: 'محصول‌های موجود تاکنون نوع مقدارشان عوض شده است (مثلاً از گرم به میلی‌لیتر)، پس قیمت واحد نخستین و تازه‌ترین خریدشان قابل مقایسه نیست.',
    basketWhySelected: 'محصول‌های انتخاب‌شده برای سبد، پیش از محاسبهٔ تورم، هرکدام به دست‌کم دو خرید نیاز دارند.',
    basketWhyAuto: 'دست‌کم دو خرید از یک محصول ثبت کنید تا تورم سبدتان اینجا نمایش داده شود.',
    basketHeadline: 'تورم سبد:',
    basketSummary: 'همان سبد ثابت با قیمت‌های واحد نخستین {earliest} و با قیمت‌های واحد تازه‌ترین {latest} هزینه دارد — {mode}.',
    basketModeSelectedOne: 'سبد انتخابی شما ({count} محصول)',
    basketModeSelectedMany: 'سبد انتخابی شما ({count} محصول)',
    basketModeAutoOne: 'سبد خودکار ({count} محصول که دست‌کم دو بار خریده شده است)',
    basketModeAutoMany: 'سبد خودکار ({count} محصول که دست‌کم دو بار خریده شده‌اند)',
    tableProduct: 'محصول',
    tableEarliest: 'نخستین',
    tableLatest: 'تازه‌ترین',
    tableChange: 'تغییر',
    excludedNote: 'از این سبد کنار گذاشته شد: {parts}.',
    excludedSingle: '{count} محصول با فقط یک خرید ثبت‌شده',
    excludedMismatch: '{count} محصول که نوع مقدارشان عوض شده است (نخستین و تازه‌ترین قابل مقایسه نیستند)',
    productsHeading: 'محصول‌ها',
    searchLabel: 'جست‌وجوی محصول‌ها',
    searchPlaceholder: 'نام، برند یا فروشگاه را جست‌وجو کنید…',
    sortLabel: 'مرتب‌سازی بر اساس',
    sortRecent: 'تازه‌ترین',
    sortIncrease: 'بیشترین افزایش قیمت واحد',
    sortDecrease: 'بیشترین کاهش قیمت واحد',
    sortName: 'نام (الف تا ی)',
    emptyState: 'هنوز خریدی ثبت نشده است. نخستین خریدتان را بالا اضافه کنید، یا برای آشنایی دادهٔ نمایشیِ مشخص‌شده در پایین را بارگذاری کنید.',
    noResults: 'هیچ محصولی با جست‌وجوی شما هم‌خوان نیست.',
    dataHeading: 'داده‌های شما',
    dataExplain: 'همه‌چیز فقط در همین مرورگر و روی همین دستگاه ذخیره می‌شود. هیچ داده‌ای به جایی فرستاده نمی‌شود. پیش از پاک‌کردن داده‌های مرورگر، یک نسخهٔ پشتیبان خروجی بگیرید.',
    exportBtn: 'خروجی JSON',
    importBtn: 'وارد کردن JSON',
    sampleBtn: 'بارگذاری دادهٔ نمایشی',
    clearBtn: 'پاک‌کردن همهٔ داده‌ها',
    demoNote: 'دادهٔ نمایشی خریدهای نمونهٔ ساختگی است و فقط وقتی دکمه را می‌زنید افزوده می‌شود. می‌توانید آن‌ها را مثل هر ثبت دیگری حذف کنید، یا همهٔ داده‌ها را پاک کنید.',
    footer: 'PriceMemory · فقط روی دستگاه · پس از نخستین بارگذاری آفلاین کار می‌کند · بدون حساب کاربری، بدون واسط برنامه‌نویسی فروشگاه، بدون ردیابی.',
    storageWarning: 'اینجا نمایش داده شد، اما ذخیره نشد: حافظهٔ مرورگر در دسترس نیست یا پر است. همین حالا یک نسخهٔ پشتیبان JSON خروجی بگیرید تا این داده‌ها را از دست ندهید.',
    shrinkTitle: '⚠ هشدار کوچک‌شدن بسته',
    shrinkBody: '({date}): بسته از {previousAmount} به {amount} کوچک شد ({sizeChange})، {pricePhrase}. قیمت واحد: {previousUnitPrice} ← {unitPrice} ({unitPriceChange}).',
    shrinkPriceRose: 'درحالی‌که قیمت از {previousPrice} به {price} افزایش یافت',
    shrinkPriceStayed: 'درحالی‌که قیمت همان {price} ماند',
    firstPurchase: 'نخستین خرید ثبت‌شده',
    notComparable: 'قیمت واحد با خرید قبلی قابل مقایسه نیست (نوع مقدار عوض شده است)',
    changeVsPrevious: 'قیمت واحد نسبت به خرید قبلی',
    latestLine: 'تازه‌ترین: {amount} · {date}',
    chartHeading: 'قیمت واحد در طول زمان',
    chartCaptionAll: '{count} خرید · قیمت واحد استاندارد به ازای هر {per}',
    chartCaptionSome: '{count} خرید از {total} خرید (با همان نوع مقدارِ تازه‌ترین خرید) · قیمت واحد استاندارد به ازای هر {per}',
    chartAria: 'قیمت واحد {name} در طول زمان، از {from} به ازای هر {per} در {fromDate} تا {to} به ازای هر {per} در {toDate}.',
    chartMax: 'بیشینه {value}',
    chartMin: 'کمینه {value}',
    inBasket: 'در سبد',
    hideHistory: 'پنهان‌کردن سابقه',
    showHistory: 'سابقه ({count})',
    deleteProduct: 'حذف محصول',
    historyHeading: 'سابقهٔ خرید',
    deleteEntry: 'حذف',
    deleteEntryAria: 'حذف خرید {name} در {date}',
    deleteEntryConfirm: 'این خرید {name} در {date} حذف شود؟',
    purchaseDeleted: 'خرید حذف شد.',
    deleteProductConfirm: '{name} و هر {count} خرید آن حذف شود؟',
    productDeleted: '{name} حذف شد.',
    basketUpdated: 'سبد به‌روز شد: {count} محصول انتخاب شده است.',
    basketCleared: 'انتخاب سبد پاک شد؛ از سبد خودکار استفاده می‌شود.',
    basketAutoMsg: 'از سبد خودکار استفاده می‌شود (محصول‌هایی که دست‌کم دو بار خریده شده‌اند).',
    exported: '{count} خرید به صورت JSON خروجی گرفته شد.',
    importTooLarge: 'وارد کردن ناموفق بود: این فایل از ۱۰ مگابایت بزرگ‌تر است؛ بسیار بزرگ‌تر از آن‌که نسخهٔ پشتیبان PriceMemory باشد.',
    importTooMany: 'وارد کردن ناموفق بود: این فایل بیش از {max} خرید دارد.',
    importComplete: 'وارد کردن کامل شد: {added} خرید افزوده شد و {skipped} خرید رد شد (نامعتبر یا از پیش موجود).',
    importInvalid: 'وارد کردن ناموفق بود: این فایل خروجی معتبر JSON از PriceMemory نیست.',
    demoAlready: 'دادهٔ نمایشی از پیش بارگذاری شده است.',
    demoLoaded: 'دادهٔ نمایشی بارگذاری شد: {count} خرید نمونهٔ ساختگی افزوده شد. هر وقت خواستید حذفشان کنید.',
    noDataToClear: 'داده‌ای برای پاک‌کردن وجود ندارد.',
    clearConfirm: 'همهٔ {count} خرید، انتخاب سبد و تنظیم ارز از این دستگاه حذف شود؟ انتخاب زبان شما نگه داشته می‌شود. این کار برگشت‌پذیر نیست. اگر نسخهٔ پشتیبان می‌خواهید، اول خروجی بگیرید.',
    cleared: 'همهٔ داده‌ها از این دستگاه پاک شد.',
    clearedStorageFail: 'داده‌ها اینجا پاک شد، اما حافظهٔ مرورگر به‌روز نشد؛ ممکن است پس از بارگذاری دوباره برگردند.'
  }
};

/** Localized unit / per-unit labels. Storage always keeps g/kg/ml/L/pcs. */
var UNIT_LABELS = {
  en: { g: 'g', kg: 'kg', ml: 'ml', L: 'L', pcs: 'pcs', pc: 'pc', '100 g': '100 g', '100 ml': '100 ml' },
  fa: { g: 'گرم', kg: 'کیلوگرم', ml: 'میلی‌لیتر', L: 'لیتر', pcs: 'عدد', pc: 'عدد', '100 g': '۱۰۰ گرم', '100 ml': '۱۰۰ میلی‌لیتر' }
};

function normalizeLanguage(value) {
  return SUPPORTED_LANGUAGES.indexOf(value) !== -1 ? value : null;
}

/** Stored choice wins; otherwise fa* browser language -> Persian, else English. */
function detectLanguage(stored, navigatorLanguage) {
  var saved = normalizeLanguage(stored);
  if (saved) return saved;
  return /^fa($|[-_])/i.test(String(navigatorLanguage || '')) ? 'fa' : 'en';
}

function translate(lang, key, params) {
  var dict = I18N[normalizeLanguage(lang) || 'en'];
  var text = dict[key] !== undefined ? dict[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
  if (params) {
    Object.keys(params).forEach(function (name) {
      text = text.split('{' + name + '}').join(String(params[name]));
    });
  }
  return text;
}

function unitLabel(unit, lang) {
  var dict = UNIT_LABELS[normalizeLanguage(lang) || 'en'];
  return dict[unit] !== undefined ? dict[unit] : String(unit == null ? '' : unit);
}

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
function basketInflation(entries, selectedKeys, locale) {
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

  items.sort(function (a, b) { return a.name.localeCompare(b.name, locale || 'en'); });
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

function sortProducts(groups, mode, locale) {
  var list = groups.slice();
  var loc = locale || 'en';
  function byRecent(a, b) {
    var d = entryTime(b.latest) - entryTime(a.latest);
    return d !== 0 ? d : a.name.localeCompare(b.name, loc);
  }
  if (mode === 'name') {
    list.sort(function (a, b) { return a.name.localeCompare(b.name, loc) || byRecent(a, b); });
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

/** Persian display number (fa-IR digits/grouping/decimal), or null. */
function faNumber(value, options) {
  try {
    return new Intl.NumberFormat('fa-IR', options || {}).format(value);
  } catch (err) { return null; }
}

function formatCount(value, lang) {
  if (!isFiniteNumber(value)) return '—';
  if (normalizeLanguage(lang) === 'fa') {
    var fa = faNumber(value, { maximumFractionDigits: 0 });
    if (fa !== null) return fa;
  }
  return String(value);
}

/** Display date: Persian calendar in fa, ISO date unchanged in en. */
function formatDate(isoDate, lang) {
  if (!isValidISODate(isoDate)) return String(isoDate == null ? '' : isoDate);
  if (normalizeLanguage(lang) !== 'fa') return isoDate;
  var parts = isoDate.split('-');
  var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  try {
    return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'UTC' }).format(d);
  } catch (err) { return isoDate; }
}

function formatMoney(value, currency, lang) {
  if (!isFiniteNumber(value)) return '—';
  var cur = sanitizeCurrency(currency) || '$';
  if (normalizeLanguage(lang) === 'fa') {
    var fa = faNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    // Amount first, then the symbol/code: reads naturally right-to-left.
    if (fa !== null) return fa + ' ' + cur;
  }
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

function formatPct(pct, lang) {
  if (!isFiniteNumber(pct)) return '—';
  if (normalizeLanguage(lang) === 'fa') {
    var fa = faNumber(Math.abs(pct), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (fa !== null) return (pct > 0 ? '+' : pct < 0 ? '\u2212' : '') + fa + '٪';
  }
  var sign = pct > 0 ? '+' : '';
  if (Math.abs(pct) >= 10000) return sign + pct.toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
  return sign + pct.toFixed(1) + '%';
}

function formatAmount(amount, unit, lang) {
  var label = unitLabel(unit, lang);
  if (!isFiniteNumber(amount)) return '? ' + label;
  var rounded = Math.round(amount * 1000) / 1000;
  // Tiny amounts (e.g. 0.0004 g of saffron) must not display as "0 g".
  var numeric = rounded === 0 && amount !== 0
    ? parseFloat(amount.toPrecision(3))
    : rounded;
  if (normalizeLanguage(lang) === 'fa') {
    var fa = faNumber(numeric, { maximumFractionDigits: 10 });
    if (fa !== null) return fa + ' ' + label;
  }
  return String(numeric) + ' ' + label;
}

/**
 * Fictional demo purchases (clearly labelled in the UI), dated relative to
 * today. Names are stored in the language active when the demo is loaded;
 * demoDisplayText() re-labels them for display if the language later
 * changes, without ever rewriting the stored entries.
 */
var DEMO_ROWS = [
  // [product index, price, amount, unit, store index, days ago]
  [0, 8.99, 500, 'g', 0, 180], [0, 9.49, 500, 'g', 0, 90], [0, 9.49, 450, 'g', 0, 7],
  [1, 1.29, 1, 'L', 0, 180], [1, 1.39, 1, 'L', 0, 90], [1, 1.45, 1, 'L', 0, 7],
  [2, 2.49, 1, 'kg', 1, 170], [2, 10.99, 5, 'kg', 1, 80], [2, 2.79, 1, 'kg', 0, 6],
  [3, 3.60, 12, 'pcs', 0, 160], [3, 3.60, 10, 'pcs', 0, 60], [3, 4.20, 12, 'pcs', 0, 5],
  [4, 9.99, 750, 'ml', 1, 175], [4, 11.49, 750, 'ml', 1, 20],
  [5, 1.19, 500, 'g', 1, 150], [5, 1.09, 500, 'g', 1, 15]
];
var DEMO_TEXT = {
  en: {
    products: [['Coffee beans', 'Acme'], ['Milk', 'Meadow'], ['Rice', 'Golden'],
               ['Eggs', 'Farm'], ['Olive oil', 'Verde'], ['Pasta', 'Roma']],
    stores: ['Corner Market', 'Big Store']
  },
  fa: {
    products: [['دانهٔ قهوه', 'آکمه'], ['شیر', 'مرتع'], ['برنج', 'طلایی'],
               ['تخم‌مرغ', 'مزرعه'], ['روغن زیتون', 'ورده'], ['پاستا', 'روما']],
    stores: ['فروشگاه سر کوچه', 'فروشگاه بزرگ']
  }
};

function makeSampleData(now, lang) {
  var base = now instanceof Date ? now : new Date();
  var text = DEMO_TEXT[normalizeLanguage(lang) || 'en'];
  function daysAgo(d) {
    var t = new Date(base.getFullYear(), base.getMonth(), base.getDate() - d);
    var m = String(t.getMonth() + 1).padStart(2, '0');
    var day = String(t.getDate()).padStart(2, '0');
    return t.getFullYear() + '-' + m + '-' + day;
  }
  return DEMO_ROWS.map(function (r, i) {
    return {
      id: 'demo-' + (i + 1),
      name: text.products[r[0]][0], brand: text.products[r[0]][1],
      price: r[1], amount: r[2], unit: r[3],
      store: text.stores[r[4]], date: daysAgo(r[5]), createdAt: i + 1
    };
  });
}

/**
 * Display name/brand/store for a demo entry in `lang`, or null for real
 * user entries (whose text is always shown exactly as entered).
 */
function demoDisplayText(entry, lang) {
  if (!entry || typeof entry.id !== 'string') return null;
  var m = /^demo-(\d+)$/.exec(entry.id);
  if (!m) return null;
  var row = DEMO_ROWS[Number(m[1]) - 1];
  if (!row) return null;
  var text = DEMO_TEXT[normalizeLanguage(lang) || 'en'];
  return {
    name: text.products[row[0]][0],
    brand: text.products[row[0]][1],
    store: text.stores[row[4]]
  };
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
function buildChartSVG(group, currency, lang) {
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
  var per = points[points.length - 1].per;
  var perText = unitLabel(per, lang);
  var dots = points.map(function (p, i) {
    return '<circle cx="' + x(p, i).toFixed(1) + '" cy="' + y(p.value).toFixed(1) +
      '" r="3.5" fill="#14532d"><title>' + escapeHtml(formatDate(p.date, lang)) + ': ' +
      escapeHtml(formatMoney(p.value, currency, lang)) + '/' + escapeHtml(unitLabel(p.per, lang)) + '</title></circle>';
  }).join('');
  var label = translate(lang, 'chartAria', {
    name: group.name,
    from: formatMoney(points[0].value, currency, lang),
    to: formatMoney(points[points.length - 1].value, currency, lang),
    per: perText,
    fromDate: formatDate(points[0].date, lang),
    toDate: formatDate(points[points.length - 1].date, lang)
  });

  // direction="ltr": the time axis always runs left-to-right, even inside
  // the right-to-left Persian layout, so geometry/labels never mirror.
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" direction="ltr" role="img" aria-label="' + escapeHtml(label) + '">' +
    '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" stroke="#d7e0d2" stroke-width="1"/>' +
    '<polyline fill="none" stroke="#14532d" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + coords.join(' ') + '"/>' +
    dots +
    '<text x="' + padL + '" y="12" font-size="10" fill="#5b6b5e">' + escapeHtml(translate(lang, 'chartMax', { value: formatMoney(max, currency, lang) + '/' + perText })) + '</text>' +
    '<text x="' + (W - padR) + '" y="12" font-size="10" fill="#5b6b5e" text-anchor="end">' + escapeHtml(translate(lang, 'chartMin', { value: formatMoney(min, currency, lang) + '/' + perText })) + '</text>' +
    '<text x="' + padL + '" y="' + (H - 6) + '" font-size="10" fill="#5b6b5e">' + escapeHtml(formatDate(points[0].date, lang)) + '</text>' +
    '<text x="' + (W - padR) + '" y="' + (H - 6) + '" font-size="10" fill="#5b6b5e" text-anchor="end">' + escapeHtml(formatDate(points[points.length - 1].date, lang)) + '</text>' +
    '</svg>';
}

/* ------------------------------------------------------------------ */
/* Browser UI (skipped under Node, where only the logic above is used) */
/* ------------------------------------------------------------------ */

if (typeof document !== 'undefined') {
  var ENTRIES_KEY = 'pricememory.entries.v1';
  var SETTINGS_KEY = 'pricememory.settings.v1';
  var BASKET_KEY = 'pricememory.basket.v1';
  // Separate key: choosing a language never touches purchases, basket,
  // or currency data, and clearing data keeps the language choice.
  var LANGUAGE_KEY = 'pricememory.language.v1';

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
  ['status', 'language', 'currency', 'install-btn', 'install-hint', 'stat-products', 'stat-purchases',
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
    else announce(t('storageWarning'));
  }
  function makeId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function currency() { return state.settings.currency || '$'; }
  function announce(msg) { els.status.textContent = msg; }

  /* --- language --- */
  state.lang = detectLanguage(loadJSON(LANGUAGE_KEY, null), navigator.language);
  function t(key, params) { return translate(state.lang, key, params); }
  function money(v) { return formatMoney(v, currency(), state.lang); }
  function pct(v) { return formatPct(v, state.lang); }
  function amountText(a, u) { return formatAmount(a, u, state.lang); }
  function dateText(d) { return formatDate(d, state.lang); }
  function countText(n) { return formatCount(n, state.lang); }
  function perText(per) { return unitLabel(per, state.lang); }

  /** Demo entries are re-labelled for display; stored data is untouched. */
  function displayEntry(entry) {
    var demo = demoDisplayText(entry, state.lang);
    if (!demo) return entry;
    var copy = Object.assign({}, entry);
    copy.name = demo.name; copy.brand = demo.brand; copy.store = demo.store;
    return copy;
  }
  function displayGroup(group) {
    var entries = group.entries.map(displayEntry);
    var latest = entries[entries.length - 1];
    return Object.assign({}, group, {
      entries: entries, latest: latest,
      name: latest.name, brand: latest.brand || ''
    });
  }

  /** Apply lang/dir and every static string in the shell. */
  function applyLanguage() {
    var lang = state.lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.title = t('metaTitle');
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', t('metaDescription'));
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    if (els.language) els.language.value = lang;
  }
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
    var basket = basketInflation(state.entries, state.basketKeys, state.lang);
    var alertCount = groups.reduce(function (n, g) { return n + g.alerts.length; }, 0);

    els['stat-products'].textContent = countText(groups.length);
    els['stat-purchases'].textContent = countText(state.entries.length);
    els['stat-shrink'].textContent = countText(alertCount);
    els['stat-basket'].textContent = basket.changePct === null ? '—' : pct(basket.changePct);
    els['stat-basket'].className = 'stat-value ' + pctClass(basket.changePct);

    renderBasket(basket, groups);
    renderList(groups);
  }

  function renderBasket(basket, groups) {
    var box = els['basket-result'];
    if (basket.count === 0) {
      var why = basket.excludedDetails.some(function (d) { return d.reason === 'dimension-mismatch'; })
        ? t('basketWhyDimension')
        : (basket.mode === 'selected' ? t('basketWhySelected') : t('basketWhyAuto'));
      box.innerHTML = '<p class="muted">' + escapeHtml(why) + '</p>';
      return;
    }
    var modeKey = basket.mode === 'selected'
      ? (basket.count === 1 ? 'basketModeSelectedOne' : 'basketModeSelectedMany')
      : (basket.count === 1 ? 'basketModeAutoOne' : 'basketModeAutoMany');
    var modeLabel = t(modeKey, { count: countText(basket.count) });
    var displayByKey = {};
    (groups || []).forEach(function (g) { displayByKey[g.key] = displayGroup(g); });
    var sortedItems = basket.items.slice().sort(function (a, b) {
      var an = (displayByKey[a.key] || a).name;
      var bn = (displayByKey[b.key] || b).name;
      return an.localeCompare(bn, state.lang);
    });
    var rows = sortedItems.map(function (it) {
      var shown = displayByKey[it.key] || it;
      return '<tr><td dir="auto">' + escapeHtml(shown.name) +
        (shown.brand ? ' <span class="muted">(' + escapeHtml(shown.brand) + ')</span>' : '') +
        '</td><td class="num">' + escapeHtml(money(it.earliestUnitPrice)) + '/' + escapeHtml(perText(it.per)) +
        '</td><td class="num">' + escapeHtml(money(it.latestUnitPrice)) + '/' + escapeHtml(perText(it.per)) +
        '</td><td class="num ' + pctClass(it.changePct) + '">' + arrow(it.changePct) + ' ' + escapeHtml(pct(it.changePct)) + '</td></tr>';
    }).join('');
    box.innerHTML =
      '<p class="basket-headline">' + escapeHtml(t('basketHeadline')) + ' <strong class="' + pctClass(basket.changePct) + '">' +
      arrow(basket.changePct) + ' ' + escapeHtml(pct(basket.changePct)) + '</strong></p>' +
      '<p class="muted">' + escapeHtml(t('basketSummary', {
        earliest: money(basket.earliestTotal),
        latest: money(basket.latestTotal),
        mode: modeLabel
      })) + '</p>' +
      '<div class="table-wrap"><table class="basket-table"><thead><tr><th scope="col">' + escapeHtml(t('tableProduct')) + '</th>' +
      '<th scope="col" class="num">' + escapeHtml(t('tableEarliest')) + '</th><th scope="col" class="num">' + escapeHtml(t('tableLatest')) + '</th>' +
      '<th scope="col" class="num">' + escapeHtml(t('tableChange')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      excludedNote(basket);
  }

  function excludedNote(basket) {
    if (!basket.excludedDetails.length) return '';
    var single = basket.excludedDetails.filter(function (d) { return d.reason === 'single-purchase'; }).length;
    var mismatch = basket.excludedDetails.length - single;
    var parts = [];
    if (single) parts.push(t('excludedSingle', { count: countText(single) }));
    if (mismatch) parts.push(t('excludedMismatch', { count: countText(mismatch) }));
    return '<p class="muted small">' + escapeHtml(t('excludedNote', { parts: parts.join(state.lang === 'fa' ? '؛ ' : '; ') })) + '</p>';
  }

  function shrinkAlertHtml(alert) {
    var pricePhrase = alert.price > alert.previousPrice
      ? t('shrinkPriceRose', { previousPrice: money(alert.previousPrice), price: money(alert.price) })
      : t('shrinkPriceStayed', { price: money(alert.price) });
    // No role="alert": the list re-renders on every search keystroke, and a
    // live region here would re-announce every historical alert each time.
    return '<div class="shrink-alert"><strong>' + escapeHtml(t('shrinkTitle')) + '</strong> ' +
      escapeHtml(t('shrinkBody', {
        date: dateText(alert.date),
        previousAmount: amountText(alert.previousAmount, alert.previousUnit),
        amount: amountText(alert.amount, alert.unit),
        sizeChange: pct(alert.sizeChangePct),
        pricePhrase: pricePhrase,
        previousUnitPrice: money(alert.previousUnitPrice) + '/' + perText(alert.per),
        unitPrice: money(alert.unitPrice) + '/' + perText(alert.per),
        unitPriceChange: pct(alert.unitPriceChangePct)
      })) + '</div>';
  }

  function productHtml(g) {
    var latest = g.latest;
    var unit = g.latestUnitPrice;
    var per100 = pricePer100(latest);
    var changeHtml;
    if (g.changePct === null) {
      changeHtml = '<div class="change flat">' + escapeHtml(g.entries.length < 2
        ? t('firstPurchase')
        : t('notComparable')) + '</div>';
    } else {
      changeHtml = '<div class="change ' + pctClass(g.changePct) + '">' + arrow(g.changePct) + ' ' +
        escapeHtml(pct(g.changePct)) + ' <span class="vs">' + escapeHtml(t('changeVsPrevious')) + '</span></div>';
    }
    var expanded = state.expanded.has(g.key);
    var historyRows = g.entries.slice().reverse().map(function (e) {
      var u = standardUnitPrice(e);
      return '<li><span class="h-date">' + escapeHtml(dateText(e.date)) + '</span>' +
        '<strong>' + escapeHtml(money(e.price)) + '</strong>' +
        '<span>' + escapeHtml(amountText(e.amount, e.unit)) + '</span>' +
        (u ? '<span class="h-unit">' + escapeHtml(money(u.value)) + '/' + escapeHtml(perText(u.per)) + '</span>' : '') +
        (e.store ? '<span class="h-store" dir="auto">' + escapeHtml(e.store) + '</span>' : '') +
        '<button type="button" class="link-btn danger-link" data-action="delete-entry" data-id="' +
        escapeHtml(e.id) + '" aria-label="' + escapeHtml(t('deleteEntryAria', { name: g.name, date: dateText(e.date) })) + '">' +
        escapeHtml(t('deleteEntry')) + '</button></li>';
    }).join('');
    var chart = buildChartSVG(g, currency(), state.lang);
    var chartCount = chartPoints(g).length;

    return '<article class="product">' +
      '<div class="product-top"><div>' +
        '<h3 dir="auto">' + escapeHtml(g.name) + '</h3>' +
        (g.brand ? '<p class="brand-line" dir="auto">' + escapeHtml(g.brand) + '</p>' : '') +
        '<p class="brand-line">' + escapeHtml(t('latestLine', {
          amount: amountText(latest.amount, latest.unit), date: dateText(latest.date)
        })) +
        (latest.store ? ' · <span dir="auto">' + escapeHtml(latest.store) + '</span>' : '') + '</p>' +
      '</div><div class="price-block">' +
        '<div class="latest-price">' + escapeHtml(money(latest.price)) + '</div>' +
        (unit ? '<div class="unit-price">' + escapeHtml(money(unit.value)) + ' / ' + escapeHtml(perText(unit.per)) +
          (per100 && per100.per !== unit.per && per100.per !== 'pc'
            ? ' · ' + escapeHtml(money(per100.value)) + ' / ' + escapeHtml(perText(per100.per)) : '') +
          '</div>' : '') +
      '</div></div>' +
      changeHtml +
      g.alerts.map(shrinkAlertHtml).join('') +
      (chart ? '<div class="chart-wrap"><h4>' + escapeHtml(t('chartHeading')) + '</h4>' + chart +
        '<p class="chart-caption">' + escapeHtml(chartCount === g.entries.length
          ? t('chartCaptionAll', { count: countText(g.entries.length), per: perText(unit ? unit.per : '') })
          : t('chartCaptionSome', { count: countText(chartCount), total: countText(g.entries.length), per: perText(unit ? unit.per : '') })) +
        '</p></div>' : '') +
      '<div class="product-actions">' +
        '<label class="basket-check"><input type="checkbox" data-action="basket" data-key="' +
          escapeHtml(g.key) + '"' + (state.basketKeys.indexOf(g.key) !== -1 ? ' checked' : '') +
          '> ' + escapeHtml(t('inBasket')) + '</label>' +
        '<button type="button" class="link-btn" data-action="toggle-history" data-key="' + escapeHtml(g.key) +
          '" aria-expanded="' + expanded + '">' + escapeHtml(expanded ? t('hideHistory') : t('showHistory', { count: countText(g.entries.length) })) + '</button>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="link-btn danger-link" data-action="delete-product" data-key="' +
          escapeHtml(g.key) + '">' + escapeHtml(t('deleteProduct')) + '</button>' +
      '</div>' +
      (expanded ? '<div class="history"><h4>' + escapeHtml(t('historyHeading')) + '</h4><ul>' + historyRows + '</ul></div>' : '') +
      '</article>';
  }

  function renderList(groups) {
    groups = (groups || groupProducts(state.entries)).map(displayGroup);
    var visible = sortProducts(filterProducts(groups, els.search.value), els.sort.value, state.lang);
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
  applyLanguage();
  els.language.addEventListener('change', function () {
    var next = normalizeLanguage(els.language.value);
    if (!next) { els.language.value = state.lang; return; }
    state.lang = next;
    // Only the language key is written; user data is not re-saved or moved.
    saveJSON(LANGUAGE_KEY, next);
    applyLanguage();
    render();
    announce(t('languageSet'));
  });
  els.currency.addEventListener('change', function () {
    state.settings.currency = els.currency.value;
    render();
    persistAndAnnounce(t('currencySet', { currency: els.currency.value }));
  });

  els['add-form'].addEventListener('submit', function (ev) {
    ev.preventDefault();
    var fd = new FormData(els['add-form']);
    if (typeof fd.get('date') === 'string' && fd.get('date') > todayISO()) {
      els['form-error'].textContent = t('futureDateError');
      els['form-error'].hidden = false;
      return;
    }
    var entry = sanitizeEntry({
      name: fd.get('name'), brand: fd.get('brand'), price: fd.get('price'),
      amount: fd.get('amount'), unit: fd.get('unit'), store: fd.get('store'),
      date: fd.get('date')
    });
    if (!entry) {
      els['form-error'].textContent = t('formError');
      els['form-error'].hidden = false;
      return;
    }
    els['form-error'].hidden = true;
    entry.id = makeId();
    entry.createdAt = Date.now();
    state.entries.push(entry);
    render();
    persistAndAnnounce(t('saved', {
      name: entry.name, price: money(entry.price),
      amount: amountText(entry.amount, entry.unit)
    }));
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
      if (entry && window.confirm(t('deleteEntryConfirm', { name: displayEntry(entry).name, date: dateText(entry.date) }))) {
        state.entries = state.entries.filter(function (e) { return e.id !== id; });
        state.basketKeys = pruneBasketKeys(state.entries, state.basketKeys);
        render();
        persistAndAnnounce(t('purchaseDeleted'));
        els.status.focus();
      }
    } else if (action === 'delete-product') {
      var pkey = btn.getAttribute('data-key');
      var group = groupProducts(state.entries).find(function (g) { return g.key === pkey; });
      if (group && window.confirm(t('deleteProductConfirm', { name: displayGroup(group).name, count: countText(group.entries.length) }))) {
        state.entries = state.entries.filter(function (e) { return productKey(e.name, e.brand) !== pkey; });
        state.basketKeys = pruneBasketKeys(state.entries, state.basketKeys);
        render();
        persistAndAnnounce(t('productDeleted', { name: displayGroup(group).name }));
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
      ? t('basketUpdated', { count: countText(state.basketKeys.length) })
      : t('basketCleared'));
  });

  els['basket-auto'].addEventListener('click', function () {
    state.basketKeys = [];
    render();
    persistAndAnnounce(t('basketAutoMsg'));
  });

  els['export-btn'].addEventListener('click', function () {
    var payload = {
      app: 'PriceMemory', version: 1, exportedAt: new Date().toISOString(),
      settings: state.settings, basketKeys: state.basketKeys, entries: state.entries,
      language: state.lang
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
    announce(t('exported', { count: countText(state.entries.length) }));
  });

  els['import-file'].addEventListener('change', function () {
    var file = els['import-file'].files && els['import-file'].files[0];
    els['import-file'].value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      announce(t('importTooLarge'));
      return;
    }
    file.text().then(function (text) {
      var prepared = prepareImport(JSON.parse(text), state.entries, state.basketKeys, makeId, Date.now());
      if (!prepared) throw new Error('No entries array found.');
      if (prepared.error === 'too-many') {
        announce(t('importTooMany', { max: countText(MAX_IMPORT_ENTRIES) }));
        return;
      }
      state.entries = state.entries.concat(prepared.entriesToAdd);
      state.basketKeys = prepared.basketKeys;
      if (prepared.currency) {
        state.settings.currency = prepared.currency;
        ensureCurrencyOption();
      }
      render();
      persistAndAnnounce(t('importComplete', {
        added: countText(prepared.added), skipped: countText(prepared.skipped)
      }));
    }).catch(function () {
      announce(t('importInvalid'));
    });
  });

  els['sample-btn'].addEventListener('click', function () {
    var demo = makeSampleData(new Date(), state.lang);
    var existingIds = new Set(state.entries.map(function (e) { return e.id; }));
    var fresh = demo.filter(function (e) { return !existingIds.has(e.id); });
    if (fresh.length === 0) {
      announce(t('demoAlready'));
      return;
    }
    state.entries = state.entries.concat(fresh);
    render();
    persistAndAnnounce(t('demoLoaded', { count: countText(fresh.length) }));
  });

  els['clear-btn'].addEventListener('click', function () {
    if (!state.entries.length && !state.basketKeys.length) { announce(t('noDataToClear')); return; }
    if (window.confirm(t('clearConfirm', { count: countText(state.entries.length) }))) {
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
      announce(removed ? t('cleared') : t('clearedStorageFail'));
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
      if (choice.outcome === 'accepted') announce(t('installed'));
      state.deferredInstall = null;
      els['install-btn'].hidden = true;
      if (!isStandalone && isMobileBrowser) els['install-hint'].hidden = false;
    });
  });
  window.addEventListener('appinstalled', function () {
    els['install-btn'].hidden = true;
    els['install-hint'].hidden = true;
    announce(t('installed'));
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
    I18N: I18N,
    UNIT_LABELS: UNIT_LABELS,
    translate: translate,
    detectLanguage: detectLanguage,
    normalizeLanguage: normalizeLanguage,
    unitLabel: unitLabel,
    formatCount: formatCount,
    formatDate: formatDate,
    demoDisplayText: demoDisplayText,
    MAX_IMPORT_ENTRIES: MAX_IMPORT_ENTRIES
  };
}
