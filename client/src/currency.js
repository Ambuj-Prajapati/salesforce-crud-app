export const CURRENCY_OPTIONS = [
  { code: 'INR', locale: 'en-IN', symbol: '₹', label: 'INR (₹) - Indian Rupee' },
  { code: 'USD', locale: 'en-US', symbol: '$', label: 'USD ($) - US Dollar' },
  { code: 'EUR', locale: 'de-DE', symbol: '€', label: 'EUR (€) - Euro' },
  { code: 'GBP', locale: 'en-GB', symbol: '£', label: 'GBP (£) - British Pound' },
  { code: 'AED', locale: 'en-AE', symbol: 'AED', label: 'AED - UAE Dirham' },
  { code: 'SGD', locale: 'en-SG', symbol: 'S$', label: 'SGD (S$) - Singapore Dollar' },
  { code: 'JPY', locale: 'ja-JP', symbol: '¥', label: 'JPY (¥) - Japanese Yen' },
  { code: 'CAD', locale: 'en-CA', symbol: 'CA$', label: 'CAD (CA$) - Canadian Dollar' },
  { code: 'AUD', locale: 'en-AU', symbol: 'A$', label: 'AUD (A$) - Australian Dollar' }
];

const CURRENCY_MAP = new Map(CURRENCY_OPTIONS.map((c) => [c.code, c]));

export function getCurrencyOption(currencyCode) {
  return CURRENCY_MAP.get(currencyCode) || CURRENCY_OPTIONS[0];
}

export function formatCurrency(value, currencyCode = 'INR') {
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  const opt = getCurrencyOption(currencyCode);
  return num.toLocaleString(opt.locale, { style: 'currency', currency: opt.code });
}
