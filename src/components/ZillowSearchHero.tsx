import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  MapPin,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { Listing } from '../types/marketplace';
import { MarketplaceFilterState } from '../utils/spaceFilters';
import { formatCurrency } from '../services/currencyStore';
import { getEffectiveDiscountedPrice } from '../data/countryPurchaseRules';

interface ZillowSearchHeroProps {
  listings: Listing[];
  filters: MarketplaceFilterState;
  totalMatching: number;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  onSelectListingAndScroll: (listing: Listing) => void;
  onOpenGuidedWizard: () => void;
  onSwitchToMap: () => void;
  onJumpToStep: (stepId: 'discover' | 'buy' | 'ads') => void;
}

const QUICK_CITIES = ['All Cities', 'New York', 'Miami', 'Seattle', 'San Francisco', 'Chicago'];

export const ZillowSearchHero: React.FC<ZillowSearchHeroProps> = ({
  listings,
  filters,
  totalMatching,
  onChangeFilters,
  onSelectListingAndScroll,
  onOpenGuidedWizard,
  onSwitchToMap,
  onJumpToStep,
}) => {
  const [focused, setFocused] = useState(false);

  const searchText = filters.searchQuery || '';

  const autocompleteMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return listings
      .filter((l) =>
        `${l.title} ${l.buildingName} ${l.city} ${l.neighborhood} ${l.developerName} ${l.streetAddress}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 5);
  }, [listings, searchText]);

  const setDealMode = (dealType: 'all' | 'buy' | 'rent', category: MarketplaceFilterState['category']) => {
    onChangeFilters({
      ...filters,
      dealType,
      category,
    });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 lg:p-10 space-y-7">
      <div className="max-w-4xl mx-auto text-center space-y-3">
        <p className="text-xs font-semibold text-teal-700 tracking-wide">
          Verified Builders · 360° Walkthroughs · Country-Aware Closing
        </p>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-slate-900 tracking-tight leading-tight">
          Search global homes, tour inside in 360°, and close safely.
        </h1>
        <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
          Discounted builder offers appear first, followed by high-selling towers. Guided step-by-step from search to bank, government verification, and online payment.
        </p>
      </div>

      {/* Exact Zillow-Signature Centered Search Bar */}
      <div className="max-w-4xl mx-auto space-y-3">
        {/* Segmented Mode Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setDealMode('buy', 'Residential')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors min-h-[40px] whitespace-nowrap ${
              filters.dealType === 'buy' && filters.category === 'Residential'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Buy Homes
          </button>
          <button
            type="button"
            onClick={() => setDealMode('rent', 'Residential')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors min-h-[40px] whitespace-nowrap ${
              filters.dealType === 'rent' && filters.category === 'Residential'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Rent Apartments
          </button>
          <button
            type="button"
            onClick={() => setDealMode('all', 'Business')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors min-h-[40px] whitespace-nowrap ${
              filters.category === 'Business'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Commercial &amp; Office
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                onlyDiscounts: !filters.onlyDiscounts,
              })
            }
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors min-h-[40px] whitespace-nowrap flex items-center gap-1.5 ${
              filters.onlyDiscounts
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-teal-800 border-teal-300 hover:bg-teal-50'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Discounts &amp; Offers</span>
          </button>
        </div>

        {/* Main Search Input Bar */}
        <div className="relative">
          <div className="flex flex-col sm:flex-row items-stretch gap-2 p-2 bg-white border-2 border-slate-900 rounded-2xl shadow-sm">
            <div className="relative flex-1 flex items-center">
              <Search className="w-5 h-5 text-slate-500 ml-3 shrink-0" />
              <input
                type="text"
                value={searchText}
                onFocus={() => setFocused(true)}
                onBlur={() => setTimeout(() => setFocused(false), 180)}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    searchQuery: e.target.value,
                  })
                }
                placeholder="Enter an address, neighborhood, city, or construction brand..."
                aria-label="Search homes by address, neighborhood, city, or builder"
                className="w-full px-3 py-3 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, searchQuery: '' })}
                  className="p-2 text-slate-400 hover:text-slate-800"
                  aria-label="Clear search query"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenGuidedWizard}
                className="px-4 py-3 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl flex items-center gap-1.5 whitespace-nowrap min-h-[46px]"
              >
                <SlidersHorizontal className="w-4 h-4 text-teal-700" />
                <span>Guided Popup</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToMap}
                className="px-5 py-3 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl flex items-center justify-center gap-2 whitespace-nowrap min-h-[46px] flex-1 sm:flex-initial"
              >
                <Compass className="w-4 h-4" />
                <span>Explore {totalMatching} Homes</span>
              </button>
            </div>
          </div>

          {/* Live Zillow Autocomplete Dropdown */}
          {focused && autocompleteMatches.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-30 divide-y divide-slate-100 overflow-hidden text-left">
              {autocompleteMatches.map((item) => {
                const effPrice = getEffectiveDiscountedPrice(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectListingAndScroll(item);
                    }}
                    className="w-full px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {item.buildingName} · {item.city}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {item.streetAddress} · {item.developerName}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrency(effPrice)}
                      </div>
                      {item.discountPercent ? (
                        <div className="text-[11px] font-semibold text-emerald-700">
                          {item.discountPercent}% Offer
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* City Quick Shortcuts */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {QUICK_CITIES.map((cityName) => {
            const active =
              cityName === 'All Cities'
                ? !searchText
                : searchText.toLowerCase() === cityName.toLowerCase();
            return (
              <button
                key={cityName}
                type="button"
                onClick={() =>
                  onChangeFilters({
                    ...filters,
                    searchQuery: cityName === 'All Cities' ? '' : cityName,
                  })
                }
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cityName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Simple 4-Step Mission Guide Strip (Accessible up to 70+ years old) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
        {[
          {
            num: '01',
            title: 'Search & Walk 360°',
            desc: 'Browse top discounted offers and spin inside 5–15 min building tours.',
            target: 'discover' as const,
          },
          {
            num: '02',
            title: 'Pick Your Payment Plan',
            desc: 'Choose Full Payment, Installments, or Country Loan with AI eligibility check.',
            target: 'buy' as const,
          },
          {
            num: '03',
            title: 'Gov & Bank Dispatch',
            desc: 'AI sends verified soft copies to local banks & government land offices.',
            target: 'buy' as const,
          },
          {
            num: '04',
            title: 'Hire Broker or Pay Online',
            desc: 'Optional human broker bargains discounts (1.5% fixed fee) or launch 360° ads.',
            target: 'ads' as const,
          },
        ].map((stepItem) => (
          <button
            key={stepItem.num}
            type="button"
            onClick={() => onJumpToStep(stepItem.target)}
            className="text-left p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-teal-700 transition-colors flex flex-col justify-between gap-2 min-h-[104px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-teal-700 tabular-nums">
                Step {stepItem.num}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{stepItem.title}</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{stepItem.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
