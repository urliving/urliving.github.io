import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  COUNTRY_TO_LOCALE,
  TIMEZONE_TO_COUNTRY,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
  WorldLanguage,
  findLanguageByCode,
} from '../data/worldLocales';
import {
  formatCompactCurrency,
  formatCurrency,
  getCurrencyRate,
  loadLiveExchangeRates,
  setActiveCurrency,
  subscribeCurrencyChanges,
} from '../services/currencyStore';
import {
  restoreOriginalEnglish,
  runDomTranslationPass,
  setTranslationBusyListener,
  startTranslationObserver,
  stopTranslationObserver,
} from '../services/domTranslator';

const PREFS_STORAGE_KEY = 'living_locale_prefs_v1';

export interface DetectedBrowsingLocation {
  countryCode: string;
  countryName: string;
  city?: string;
  languageCode: string;
  currencyCode: string;
}

interface StoredLocalePrefs {
  mode: 'auto' | 'manual';
  language: string;
  currency: string;
}

interface LocaleContextValue {
  language: string;
  languageInfo: WorldLanguage;
  currency: string;
  exchangeRate: number;
  isTranslating: boolean;
  detectedLocation: DetectedBrowsingLocation | null;
  mode: 'auto' | 'manual';
  setLanguageManual: (langCode: string, alsoMatchCurrency?: boolean) => void;
  setCurrencyManual: (currencyCode: string) => void;
  autoDetectLocation: () => Promise<void>;
  resetToEnglishUsd: () => void;
  formatPrice: (usdAmount: number) => string;
  formatCompactPrice: (usdAmount: number) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function inferLocaleFromBrowserAndTimezone(): DetectedBrowsingLocation {
  let countryCode = 'US';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (TIMEZONE_TO_COUNTRY[tz]) {
      countryCode = TIMEZONE_TO_COUNTRY[tz];
    } else {
      const navLangs = navigator.languages?.length ? navigator.languages : [navigator.language];
      for (const l of navLangs) {
        const parts = l.split('-');
        if (parts[1] && COUNTRY_TO_LOCALE[parts[1].toUpperCase()]) {
          countryCode = parts[1].toUpperCase();
          break;
        }
      }
    }
  } catch {
    // Fallback US
  }

  const mapped = COUNTRY_TO_LOCALE[countryCode] || {
    lang: 'en',
    currency: 'USD',
    countryName: 'United States',
  };

  // Also respect explicit non-English browser UI language if country defaulted to US
  let langCode = mapped.lang;
  try {
    const primaryNav = (navigator.languages?.[0] || navigator.language || 'en').trim();
    const base = primaryNav.split('-')[0].toLowerCase();
    if (countryCode === 'US' && base && base !== 'en') {
      const match = findLanguageByCode(primaryNav);
      langCode = match.code;
    }
  } catch {
    // Ignore
  }

  return {
    countryCode,
    countryName: mapped.countryName,
    languageCode: langCode,
    currencyCode: mapped.currency,
  };
}

async function detectLocationViaIp(): Promise<DetectedBrowsingLocation | null> {
  const tryFetch = async (url: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2600);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return (await res.json()) as Record<string, unknown>;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const d1 = await tryFetch('https://ipwho.is/');
    if (d1 && d1.success !== false && typeof d1.country_code === 'string') {
      const cc = d1.country_code.toUpperCase();
      const mapped = COUNTRY_TO_LOCALE[cc];
      const curObj = d1.currency as { code?: string } | undefined;
      const currencyCode = (curObj?.code || mapped?.currency || 'USD').toUpperCase();
      return {
        countryCode: cc,
        countryName: String(d1.country || mapped?.countryName || cc),
        city: typeof d1.city === 'string' ? d1.city : undefined,
        languageCode: mapped?.lang || 'en',
        currencyCode: WORLD_CURRENCIES.some((c) => c.code === currencyCode)
          ? currencyCode
          : mapped?.currency || 'USD',
      };
    }
  } catch {
    // Try secondary endpoint
  }

  try {
    const d2 = await tryFetch('https://ipapi.co/json/');
    if (d2 && typeof d2.country_code === 'string') {
      const cc = d2.country_code.toUpperCase();
      const mapped = COUNTRY_TO_LOCALE[cc];
      const currencyCode = String(d2.currency || mapped?.currency || 'USD').toUpperCase();
      return {
        countryCode: cc,
        countryName: String(d2.country_name || mapped?.countryName || cc),
        city: typeof d2.city === 'string' ? d2.city : undefined,
        languageCode: mapped?.lang || 'en',
        currencyCode: WORLD_CURRENCIES.some((c) => c.code === currencyCode)
          ? currencyCode
          : mapped?.currency || 'USD',
      };
    }
  } catch {
    // Ignore IP failure
  }

  return null;
}

function loadStoredPrefs(): StoredLocalePrefs | null {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredLocalePrefs;
  } catch {
    return null;
  }
}

function saveStoredPrefs(prefs: StoredLocalePrefs) {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialPrefs = loadStoredPrefs();

  const [language, setLanguage] = useState<string>(initialPrefs?.language || 'en');
  const [currency, setCurrency] = useState<string>(initialPrefs?.currency || 'USD');
  const [mode, setMode] = useState<'auto' | 'manual'>(initialPrefs?.mode || 'auto');
  const [detectedLocation, setDetectedLocation] = useState<DetectedBrowsingLocation | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [, setRateTick] = useState(0);

  const langRef = useRef(language);
  langRef.current = language;

  // Keep currencyStore synchronized so all components calling formatCurrency() re-render & convert
  useEffect(() => {
    setActiveCurrency(currency, language === 'en' ? 'en-US' : language);
  }, [currency, language]);

  useEffect(() => {
    const unsub = subscribeCurrencyChanges(() => setRateTick((n) => n + 1));
    void loadLiveExchangeRates();
    return unsub;
  }, []);

  // Attach DOM translation observer & translation busy indicator
  useEffect(() => {
    setTranslationBusyListener(setIsTranslating);
    startTranslationObserver(() => langRef.current);
    return () => {
      stopTranslationObserver();
      setTranslationBusyListener(null);
    };
  }, []);

  // Apply translation whenever language changes
  useEffect(() => {
    if (language === 'en') {
      restoreOriginalEnglish();
    } else {
      void runDomTranslationPass(language);
    }
  }, [language]);

  const applyDetectedLocale = useCallback((loc: DetectedBrowsingLocation, overrideStored: boolean) => {
    setDetectedLocation(loc);
    if (overrideStored) {
      setLanguage(loc.languageCode);
      setCurrency(loc.currencyCode);
      setMode('auto');
      setActiveCurrency(loc.currencyCode, loc.languageCode === 'en' ? 'en-US' : loc.languageCode);
      saveStoredPrefs({ mode: 'auto', language: loc.languageCode, currency: loc.currencyCode });
    }
  }, []);

  // Auto-detect browsing location on first visit (or when mode === 'auto')
  useEffect(() => {
    const stored = loadStoredPrefs();
    const shouldAutoApply = !stored || stored.mode === 'auto';

    // Immediate local heuristic so first paint matches timezone/browser location
    const instantGuess = inferLocaleFromBrowserAndTimezone();
    applyDetectedLocale(instantGuess, shouldAutoApply);

    let active = true;
    void detectLocationViaIp().then((ipLoc) => {
      if (!active || !ipLoc) return;
      const latestPrefs = loadStoredPrefs();
      const stillAuto = !latestPrefs || latestPrefs.mode === 'auto';
      applyDetectedLocale(ipLoc, stillAuto);
    });

    return () => {
      active = false;
    };
  }, [applyDetectedLocale]);

  const setLanguageManual = useCallback(
    (langCode: string, alsoMatchCurrency = true) => {
      const info = findLanguageByCode(langCode);
      setMode('manual');
      setLanguage(info.code);
      const nextCur = alsoMatchCurrency ? info.defaultCurrency : currency;
      if (alsoMatchCurrency) {
        setCurrency(nextCur);
      }
      setActiveCurrency(nextCur, info.code === 'en' ? 'en-US' : info.code);
      saveStoredPrefs({ mode: 'manual', language: info.code, currency: nextCur });
    },
    [currency]
  );

  const setCurrencyManual = useCallback(
    (currencyCode: string) => {
      const upper = currencyCode.toUpperCase();
      setMode('manual');
      setCurrency(upper);
      setActiveCurrency(upper, language === 'en' ? 'en-US' : language);
      saveStoredPrefs({ mode: 'manual', language, currency: upper });
    },
    [language]
  );

  const autoDetectLocation = useCallback(async () => {
    const instant = inferLocaleFromBrowserAndTimezone();
    applyDetectedLocale(instant, true);
    const ipLoc = await detectLocationViaIp();
    if (ipLoc) {
      applyDetectedLocale(ipLoc, true);
    }
  }, [applyDetectedLocale]);

  const resetToEnglishUsd = useCallback(() => {
    setMode('manual');
    setLanguage('en');
    setCurrency('USD');
    setActiveCurrency('USD', 'en-US');
    saveStoredPrefs({ mode: 'manual', language: 'en', currency: 'USD' });
  }, []);

  const languageInfo = findLanguageByCode(language);
  const exchangeRate = getCurrencyRate(currency);

  return (
    <LocaleContext.Provider
      value={{
        language,
        languageInfo,
        currency,
        exchangeRate,
        isTranslating,
        detectedLocation,
        mode,
        setLanguageManual,
        setCurrencyManual,
        autoDetectLocation,
        resetToEnglishUsd,
        formatPrice: formatCurrency,
        formatCompactPrice: formatCompactCurrency,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
};

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used inside LocaleProvider');
  }
  return ctx;
}

export { WORLD_LANGUAGES };
