import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Crown,
  Eye,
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
import { formatTimecode } from './Panorama360ReelPlayer';

interface ZillowSearchHeroProps {
  listings: Listing[];
  filters: MarketplaceFilterState;
  totalMatching: number;
  selectedPosition: string;
  loyaltyPoints: number;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  onSelectListingAndScroll: (listing: Listing) => void;
  onOpenGuidedWizard: () => void;
  onSwitchToMap: () => void;
  onOpenMembershipHub: () => void;
  onJumpToStep: (stepId: 'discover' | 'buy' | 'ads') => void;
}

const QUICK_CITIES = ['All Cities', 'New York', 'Miami', 'Seattle', 'San Francisco', 'Chicago'];

export const ZillowSearchHero: React.FC<ZillowSearchHeroProps> = ({
  listings,
  filters,
  totalMatching,
  selectedPosition,
  loyaltyPoints,
  onChangeFilters,
  onSelectListingAndScroll,
  onOpenGuidedWizard,
  onSwitchToMap,
  onOpenMembershipHub,
  onJumpToStep,
}) => {
  const [focused, setFocused] = useState(false);
  const searchText = filters.searchQuery || '';

  const featuredProperty = useMemo(
    () => listings.find((l) => (l.discountPercent || 0) > 0) || listings[0],
    [listings]
  );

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

  const setDealMode = (
    dealType: 'all' | 'buy' | 'rent',
    category: MarketplaceFilterState['category']
  ) => {
    onChangeFilters({
      ...filters,
      dealType,
      category,
    });
  };

  return (
    <section className="editorial-grid-surface border border-stone-200 rounded-2xl p-5 sm:p-8 lg:p-10 space-y-7">
      {/* Split Architectural Editorial Hero */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-8 items-center">
        {/* Left: Typographic Editorial Command & Zillow Search Bar */}
        <div className="xl:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="text-emerald-900 tracking-wide uppercase">
              Architectural Marketplace · 360° Walkthroughs · Country-Aware Closing
            </span>
            <button
              type="button"
              onClick={onOpenMembershipHub}
              className="text-amber-800 hover:underline flex items-center gap-1.5 font-mono tabular-nums"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>
                {selectedPosition} · {loyaltyPoints.toLocaleString()} Loyalty Pts
              </span>
            </button>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-stone-950 leading-[1.12]">
            Explore verified architectural towers in 360° and close with confidence.
          </h1>

          <p className="text-sm sm:text-base text-stone-600 max-w-2xl leading-relaxed">
            Discounted builder inventory ranks first, followed by top-selling residences and commercial towers. Built for effortless clarity across every age—from Easy Finder search to country-matched loans, government verification, and loyalty rebates.
          </p>

          {/* Segmented Mode Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDealMode('buy', 'Residential')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors min-h-[42px] whitespace-nowrap ${
                filters.dealType === 'buy' && filters.category === 'Residential'
                  ? 'bg-stone-950 text-white border-stone-950'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
              }`}
            >
              Buy Homes
            </button>
            <button
              type="button"
              onClick={() => setDealMode('rent', 'Residential')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors min-h-[42px] whitespace-nowrap ${
                filters.dealType === 'rent' && filters.category === 'Residential'
                  ? 'bg-stone-950 text-white border-stone-950'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
              }`}
            >
              Rent Apartments
            </button>
            <button
              type="button"
              onClick={() => setDealMode('all', 'Business')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors min-h-[42px] whitespace-nowrap ${
                filters.category === 'Business'
                  ? 'bg-stone-950 text-white border-stone-950'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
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
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors min-h-[42px] whitespace-nowrap flex items-center gap-1.5 ${
                filters.onlyDiscounts
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Discounts &amp; Offers</span>
            </button>
          </div>

          {/* Exact Zillow Signature Search Input Dock */}
          <div className="relative">
            <div className="flex flex-col sm:flex-row items-stretch gap-2 p-2 bg-white border-2 border-stone-950 rounded-2xl shadow-sm">
              <div className="relative flex-1 flex items-center">
                <Search className="w-5 h-5 text-emerald-800 ml-3 shrink-0" />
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
                  className="w-full px-3 py-3 text-sm sm:text-base text-stone-950 placeholder:text-stone-400 focus:outline-none bg-transparent"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, searchQuery: '' })}
                    className="p-2 text-stone-400 hover:text-stone-800"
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
                  className="px-4 py-3 text-xs sm:text-sm font-semibold text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl flex items-center gap-1.5 whitespace-nowrap min-h-[46px]"
                >
                  <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
                  <span>Easy Finder</span>
                </button>
                <button
                  type="button"
                  onClick={onSwitchToMap}
                  className="px-5 py-3 text-xs sm:text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl flex items-center justify-center gap-2 whitespace-nowrap min-h-[46px] flex-1 sm:flex-initial"
                >
                  <Compass className="w-4 h-4" />
                  <span>Explore {totalMatching} Homes</span>
                </button>
              </div>
            </div>

            {focused && autocompleteMatches.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-stone-200 rounded-xl shadow-xl z-30 divide-y divide-stone-100 overflow-hidden text-left">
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
                      className="w-full px-4 py-3 hover:bg-stone-50 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MapPin className="w-4 h-4 text-emerald-800 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-stone-950 truncate">
                            {item.buildingName} · {item.city}
                          </div>
                          <div className="text-xs text-stone-500 truncate">
                            {item.streetAddress} · {item.developerName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-bold text-stone-950 tabular-nums">
                          {formatCurrency(effPrice)}
                        </div>
                        {item.discountPercent ? (
                          <div className="text-[11px] font-semibold text-emerald-800">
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

          {/* City Quick Filters */}
          <div className="flex flex-wrap items-center gap-2">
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-stone-950 text-white border-stone-950'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                  }`}
                >
                  {cityName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Featured Architectural Showcase Card */}
        {featuredProperty && (
          <div className="xl:col-span-4 bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="relative h-52 bg-stone-100 overflow-hidden">
              <img
                src={featuredProperty.heroImage}
                alt={featuredProperty.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-stone-950/85 text-white text-xs font-mono tabular-nums">
                360° · {formatTimecode(featuredProperty.reelDurationSeconds)}
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-emerald-800">
                  {featuredProperty.discountPercent
                    ? `Spotlight Offer · ${featuredProperty.discountPercent}% Off`
                    : 'Featured Tower'}
                </span>
                <span className="font-mono text-amber-800">+2,500 Loyalty Pts</span>
              </div>
              <div>
                <h2 className="text-base font-bold font-display text-stone-950 line-clamp-1">
                  {featuredProperty.buildingName} · {featuredProperty.unitNumber}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5 truncate">
                  {featuredProperty.city} ({featuredProperty.neighborhood}) · {featuredProperty.developerName}
                </p>
              </div>
              <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-stone-100">
                <div className="font-mono text-lg font-bold text-stone-950 tabular-nums">
                  {formatCurrency(getEffectiveDiscountedPrice(featuredProperty))}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectListingAndScroll(featuredProperty)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl flex items-center gap-1.5 min-h-[40px]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Tour 360°</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Simple 4-Step Mission Guide Strip (Accessible for 70+ years old) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-stone-200">
        {[
          {
            num: 'Step 1',
            title: 'Easy Finder',
            desc: 'Pick location, rooms & builder offers',
            action: () => onOpenGuidedWizard(),
          },
          {
            num: 'Step 2',
            title: 'Watch 360° Tour',
            desc: 'Inspect facilities & voice-chat with AI',
            action: () => onJumpToStep('discover'),
          },
          {
            num: 'Step 3',
            title: 'Check Plan & Verify',
            desc: 'Full pay, installments, bank & gov docs',
            action: () => onJumpToStep('buy'),
          },
          {
            num: 'Step 4',
            title: 'Earn Loyalty Rewards',
            desc: 'Collect points & redeem closing rebates',
            action: () => onOpenMembershipHub(),
          },
        ].map((step) => (
          <button
            key={step.num}
            type="button"
            onClick={step.action}
            className="text-left p-4 rounded-xl bg-white border border-stone-200 hover:border-emerald-800 transition-colors flex items-center justify-between gap-2 group min-h-[68px]"
          >
            <div>
              <div className="text-[11px] font-mono font-bold text-emerald-800">{step.num}</div>
              <div className="text-sm font-bold text-stone-950">{step.title}</div>
              <div className="text-xs text-stone-500">{step.desc}</div>
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-800 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
};
