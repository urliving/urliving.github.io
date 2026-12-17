import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Coins,
  Globe2,
  Loader2,
  LocateFixed,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { WORLD_CURRENCIES, WORLD_LANGUAGES } from '../data/worldLocales';
import { useLocale } from '../contexts/LocaleContext';

export const GlobalLocaleBar: React.FC = () => {
  const {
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
  } = useLocale();

  const [openMenu, setOpenMenu] = useState<'lang' | 'currency' | null>(null);
  const [langQuery, setLangQuery] = useState('');
  const [currencyQuery, setCurrencyQuery] = useState('');
  const [syncCurrencyOnLang, setSyncCurrencyOnLang] = useState(true);
  const [detecting, setDetecting] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const filteredLanguages = useMemo(() => {
    const q = langQuery.trim().toLowerCase();
    const list = !q
      ? WORLD_LANGUAGES
      : WORLD_LANGUAGES.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.nativeName.toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q) ||
            l.defaultCurrency.toLowerCase().includes(q)
        );
    // Keep English pinned at top when not searching
    if (!q) {
      const en = list.find((l) => l.code === 'en');
      const detectedLang =
        detectedLocation?.languageCode && detectedLocation.languageCode !== 'en'
          ? list.find((l) => l.code === detectedLocation.languageCode)
          : undefined;
      const rest = list.filter(
        (l) => l.code !== 'en' && (!detectedLang || l.code !== detectedLang.code)
      );
      return [en, detectedLang, ...rest].filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    return list;
  }, [langQuery, detectedLocation]);

  const filteredCurrencies = useMemo(() => {
    const q = currencyQuery.trim().toLowerCase();
    if (!q) return WORLD_CURRENCIES;
    return WORLD_CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [currencyQuery]);

  const activeCurrencyInfo = useMemo(
    () => WORLD_CURRENCIES.find((c) => c.code === currency) || { code: currency, name: currency },
    [currency]
  );

  const handleAutoDetect = async () => {
    setDetecting(true);
    try {
      await autoDetectLocation();
    } finally {
      setDetecting(false);
    }
  };

  const formattedFx =
    exchangeRate >= 100
      ? exchangeRate.toFixed(0)
      : exchangeRate >= 10
      ? exchangeRate.toFixed(2)
      : exchangeRate.toFixed(3);

  return (
    <div
      ref={containerRef}
      className="bg-[#FAF8F5] border-b border-stone-200 relative z-20"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        {/* Left: Browsing Location + Live FX */}
        <div className="flex flex-wrap items-center gap-2 text-stone-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-900">
            <Globe2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
            <span>
              {detectedLocation
                ? detectedLocation.city
                  ? `${detectedLocation.city}, ${detectedLocation.countryName}`
                  : detectedLocation.countryName
                : 'Global Edition'}
            </span>
          </span>

          <span className="text-stone-300 hidden sm:inline">|</span>

          <span className="text-stone-500 hidden md:inline">
            {mode === 'auto' ? 'Auto-localized to browsing region' : 'Manual language & currency'}
          </span>

          {currency !== 'USD' && (
            <span
              data-no-translate="true"
              className="font-mono text-[11px] bg-white border border-stone-200 text-stone-800 px-2 py-0.5 rounded-md tabular-nums"
            >
              1 USD = {formattedFx} {currency}
            </span>
          )}

          {isTranslating && (
            <span className="inline-flex items-center gap-1 text-emerald-900 font-medium bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Translating</span>
            </span>
          )}
        </div>

        {/* Right: Language (All 135+ World Languages) & Currency Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Language Dropdown Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenMenu((prev) => (prev === 'lang' ? null : 'lang'));
                setLangQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-stone-300 hover:border-stone-400 rounded-lg text-stone-900 font-medium transition-colors"
              aria-expanded={openMenu === 'lang'}
              aria-label="Select world language"
            >
              <Globe2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span data-no-translate="true" className="truncate max-w-[150px]">
                {languageInfo.code === 'en'
                  ? 'English (Default)'
                  : `${languageInfo.name} · ${languageInfo.nativeName}`}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            </button>

            {openMenu === 'lang' && (
              <div
                data-no-translate="true"
                className="absolute right-0 mt-1.5 w-[310px] sm:w-[340px] bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden"
              >
                <div className="p-2.5 border-b border-stone-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-900">
                      All World Languages ({WORLD_LANGUAGES.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="p-1 text-stone-400 hover:text-stone-700"
                      aria-label="Close language selector"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder="Search any world language..."
                      autoFocus
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-stone-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncCurrencyOnLang}
                      onChange={(e) => setSyncCurrencyOnLang(e.target.checked)}
                      className="rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
                    />
                    <span>Also switch currency to language region</span>
                  </label>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-stone-50">
                  {filteredLanguages.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-stone-500">
                      No matching language found.
                    </div>
                  ) : (
                    filteredLanguages.map((lang) => {
                      const active = lang.code === language;
                      const isDetected = detectedLocation?.languageCode === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            setLanguageManual(lang.code, syncCurrencyOnLang);
                            setOpenMenu(null);
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-stone-50 transition-colors ${
                            active ? 'bg-emerald-50/70 text-emerald-950 font-semibold' : 'text-stone-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate">
                              <span>{lang.name}</span>
                              {lang.code === 'en' && (
                                <span className="ml-1.5 text-[10px] font-medium text-emerald-800">
                                  Default
                                </span>
                              )}
                              {isDetected && lang.code !== 'en' && (
                                <span className="ml-1.5 text-[10px] font-medium text-stone-500">
                                  Location
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 truncate">
                              {lang.nativeName} · {lang.code} · {lang.defaultCurrency}
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-emerald-800 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Currency Dropdown Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenMenu((prev) => (prev === 'currency' ? null : 'currency'));
                setCurrencyQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-stone-300 hover:border-stone-400 rounded-lg text-stone-900 font-medium transition-colors"
              aria-expanded={openMenu === 'currency'}
              aria-label="Select currency"
            >
              <Coins className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span data-no-translate="true" className="font-mono">
                {activeCurrencyInfo.code}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            </button>

            {openMenu === 'currency' && (
              <div
                data-no-translate="true"
                className="absolute right-0 mt-1.5 w-[290px] sm:w-[320px] bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden"
              >
                <div className="p-2.5 border-b border-stone-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-900">
                      Convert Prices ({WORLD_CURRENCIES.length} Currencies)
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="p-1 text-stone-400 hover:text-stone-700"
                      aria-label="Close currency selector"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={currencyQuery}
                      onChange={(e) => setCurrencyQuery(e.target.value)}
                      placeholder="Search currency (e.g. LKR, EUR, INR)..."
                      autoFocus
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-stone-50">
                  {filteredCurrencies.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-stone-500">
                      No matching currency found.
                    </div>
                  ) : (
                    filteredCurrencies.map((c) => {
                      const active = c.code === currency;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setCurrencyManual(c.code);
                            setOpenMenu(null);
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-stone-50 transition-colors ${
                            active ? 'bg-emerald-50/70 text-emerald-950 font-semibold' : 'text-stone-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold mr-1.5">{c.code}</span>
                            <span className="text-stone-600 truncate">{c.name}</span>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-emerald-800 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Auto-Detect Location Button */}
          <button
            type="button"
            onClick={() => void handleAutoDetect()}
            disabled={detecting}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-stone-800 font-medium transition-colors disabled:opacity-60"
            title="Auto-detect browsing country language & currency"
          >
            {detecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-800" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-emerald-800" />
            )}
            <span className="hidden sm:inline">Auto</span>
          </button>

          {/* Reset to Default English / USD */}
          {(language !== 'en' || currency !== 'USD') && (
            <button
              type="button"
              onClick={resetToEnglishUsd}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg font-medium transition-colors"
              title="Reset to default English and USD"
            >
              <RotateCcw className="w-3 h-3" />
              <span data-no-translate="true">EN / USD</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
