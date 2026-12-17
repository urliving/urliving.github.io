import { WORLD_CURRENCIES } from '../data/worldLocales';

const RATES_STORAGE_KEY = 'living_fx_rates_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface CurrencySnapshot {
  currencyCode: string;
  localeCode: string;
  rates: Record<string, number>;
}

const defaultRates: Record<string, number> = {};
for (const c of WORLD_CURRENCIES) {
  defaultRates[c.code] = c.fallbackRate;
}

const state: CurrencySnapshot = {
  currencyCode: 'USD',
  localeCode: 'en-US',
  rates: { ...defaultRates },
};

const listeners = new Set<() => void>();

export function setActiveCurrency(currencyCode: string, localeCode = 'en-US') {
  state.currencyCode = (currencyCode || 'USD').toUpperCase();
  state.localeCode = localeCode || 'en-US';
  listeners.forEach((cb) => cb());
}

export function mergeExchangeRates(nextRates: Record<string, number>) {
  state.rates = { ...state.rates, ...nextRates, USD: 1 };
  listeners.forEach((cb) => cb());
}

export function subscribeCurrencyChanges(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getActiveCurrencyCode(): string {
  return state.currencyCode;
}

export function getCurrencyRate(currencyCode = state.currencyCode): number {
  const upper = (currencyCode || 'USD').toUpperCase();
  const rate = state.rates[upper];
  return typeof rate === 'number' && rate > 0 ? rate : 1;
}

export function convertUsdAmount(usdAmount: number, currencyCode = state.currencyCode): number {
  const rate = getCurrencyRate(currencyCode);
  return usdAmount * rate;
}

export function formatCurrency(usdAmount: number): string {
  const code = state.currencyCode || 'USD';
  const converted = convertUsdAmount(usdAmount, code);
  const abs = Math.abs(converted);
  const maxDigits = abs > 0 && abs < 20 ? 2 : 0;
  try {
    return new Intl.NumberFormat(state.localeCode || 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: maxDigits,
    }).format(converted);
  } catch {
    return `${code} ${Math.round(converted).toLocaleString()}`;
  }
}

export function formatCompactCurrency(usdAmount: number): string {
  const code = state.currencyCode || 'USD';
  const converted = convertUsdAmount(usdAmount, code);
  try {
    return new Intl.NumberFormat(state.localeCode || 'en-US', {
      style: 'currency',
      currency: code,
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(converted);
  } catch {
    return formatCurrency(usdAmount);
  }
}

export async function loadLiveExchangeRates(): Promise<Record<string, number> | null> {
  try {
    const cachedRaw = localStorage.getItem(RATES_STORAGE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { ts: number; rates: Record<string, number> };
      if (parsed?.rates && Date.now() - parsed.ts < CACHE_TTL_MS) {
        mergeExchangeRates(parsed.rates);
        return parsed.rates;
      }
    }
  } catch {
    // Ignore storage read error
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = (await resp.json()) as { result?: string; rates?: Record<string, number> };
    if (json.result === 'success' && json.rates) {
      mergeExchangeRates(json.rates);
      try {
        localStorage.setItem(
          RATES_STORAGE_KEY,
          JSON.stringify({ ts: Date.now(), rates: json.rates })
        );
      } catch {
        // Ignore quota error
      }
      return json.rates;
    }
  } catch {
    // Keep fallback rates cleanly
  }
  return null;
}
