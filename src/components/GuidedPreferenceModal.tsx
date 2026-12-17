import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Home,
  KeyRound,
  Layers,
  Mail,
  MapPin,
  MessageSquareHeart,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { Listing, PropertyCategory, PropertySubtype } from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  MarketplaceFilterState,
  RESIDENTIAL_SPACE_FIELDS,
  SpaceSpecKey,
  getSubtypesForCategory,
  matchesMarketplaceFilters,
} from '../utils/spaceFilters';
import { LivingLogo } from './LivingLogo';

interface GuidedPreferenceModalProps {
  isOpen: boolean;
  listings: Listing[];
  currentFilters: MarketplaceFilterState;
  onApplyFilters: (filters: MarketplaceFilterState) => void;
  onOpenCommunityOptIn: () => void;
  onClose: () => void;
}

const POPULAR_CITIES = ['New York', 'Miami', 'Seattle', 'San Francisco', 'Chicago'];

export const GuidedPreferenceModal: React.FC<GuidedPreferenceModalProps> = ({
  isOpen,
  listings,
  currentFilters,
  onApplyFilters,
  onOpenCommunityOptIn,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [searchQuery, setSearchQuery] = useState<string>(currentFilters.searchQuery || '');
  const [onlyDiscounts, setOnlyDiscounts] = useState<boolean>(Boolean(currentFilters.onlyDiscounts));
  const [category, setCategory] = useState<'All' | PropertyCategory>(currentFilters.category);
  const [dealType, setDealType] = useState<'all' | 'buy' | 'rent'>(currentFilters.dealType);
  const [subtype, setSubtype] = useState<'All' | PropertySubtype>(currentFilters.subtype);
  const [minSpaces, setMinSpaces] = useState<Partial<Record<SpaceSpecKey, number>>>(
    currentFilters.minSpaces
  );

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSearchQuery(currentFilters.searchQuery || '');
      setOnlyDiscounts(Boolean(currentFilters.onlyDiscounts));
      setCategory(currentFilters.category);
      setDealType(currentFilters.dealType);
      setSubtype(currentFilters.subtype);
      setMinSpaces(currentFilters.minSpaces || {});
    }
  }, [isOpen, currentFilters]);

  const draftFilters: MarketplaceFilterState = useMemo(
    () => ({ category, dealType, subtype, minSpaces, searchQuery, onlyDiscounts }),
    [category, dealType, subtype, minSpaces, searchQuery, onlyDiscounts]
  );

  const matchedListings = useMemo(
    () => listings.filter((l) => matchesMarketplaceFilters(l, draftFilters)),
    [listings, draftFilters]
  );

  const instantSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return listings
      .filter((l) =>
        `${l.title} ${l.buildingName} ${l.city} ${l.neighborhood} ${l.developerName} ${l.streetAddress}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 4);
  }, [listings, searchQuery]);

  if (!isOpen) return null;

  const activeSpaceFields =
    category === 'Business' ? COMMERCIAL_SPACE_FIELDS : RESIDENTIAL_SPACE_FIELDS;
  const subtypeChoices = getSubtypesForCategory(category);

  const handleSelectCategory = (nextCat: PropertyCategory | 'All') => {
    setCategory(nextCat);
    setSubtype('All');
    setMinSpaces({});
    setStep(2);
  };

  const handleSelectDeal = (nextDeal: 'buy' | 'rent' | 'all') => {
    setDealType(nextDeal);
    setStep(3);
  };

  const adjustSpaceCount = (key: SpaceSpecKey, delta: number, maxVal = 20) => {
    setMinSpaces((prev) => {
      const current = Number(prev[key] || 0);
      const next = Math.max(0, Math.min(maxVal, current + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: next };
    });
  };

  const handleFinish = () => {
    onApplyFilters(draftFilters);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Search homes and guided property finder"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <LivingLogo size="sm" />
            <span className="text-stone-300" aria-hidden="true">
              |
            </span>
            <div className="text-xs font-semibold text-stone-700 truncate">
              Easy Finder · Step {step} of 3
            </div>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="px-3 py-2 rounded-lg text-xs font-semibold text-stone-700 border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 hover:text-stone-950 min-h-[40px] flex items-center gap-1.5"
            aria-label="Close popup and dock filters into Easy Finder side tab"
          >
            <span>Dock to Easy Finder</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator Rail (Large readable labels for every age) */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#FAF8F5] border-b border-stone-200 flex items-center justify-between gap-2 text-xs overflow-x-auto shrink-0">
          {[
            { num: 1, title: '1. Search Location & Purpose' },
            { num: 2, title: '2. Buy, Rent & Offers' },
            { num: 3, title: '3. Building & Rooms' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3)}
              className={`flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 py-1 px-2.5 rounded-md ${
                step === s.num
                  ? 'bg-white text-emerald-800 font-semibold shadow-xs border border-stone-200'
                  : step > s.num
                  ? 'text-emerald-700 font-medium'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {step > s.num && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{s.title}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Body (fits cleanly on any device height) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* STEP 1: ZILLOW-EXACT SEARCH BAR FIRST + RESIDENTIAL VS COMMERCIAL */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Exact Zillow-style Search Bar First */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Search an address, neighborhood, city, or builder
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Type any city, building name, or developer below, or pick a quick city to jump straight in.
                  </p>
                </div>

                <div className="relative flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-5 h-5 text-emerald-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Enter an address, neighborhood, city, or construction brand..."
                      className="w-full pl-11 pr-9 py-3.5 text-sm sm:text-base bg-white border-2 border-slate-300 focus:border-emerald-700 rounded-xl focus:outline-none text-slate-900"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="px-5 py-3.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl flex items-center justify-center gap-2 shrink-0 whitespace-nowrap min-h-[48px]"
                  >
                    <Search className="w-4 h-4" />
                    <span>Search ({matchedListings.length})</span>
                  </button>
                </div>

                {/* Live Autocomplete Matches */}
                {instantSuggestions.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {instantSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSearchQuery(item.city);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/50 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {item.buildingName} · {item.city}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {item.streetAddress} · {item.developerName}
                            </div>
                          </div>
                        </div>
                        {item.discountPercent ? (
                          <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                            {item.discountPercent}% Offer
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick City Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Popular Markets:</span>
                  {POPULAR_CITIES.map((cityName) => (
                    <button
                      key={cityName}
                      type="button"
                      onClick={() => setSearchQuery(searchQuery === cityName ? '' : cityName)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        searchQuery.toLowerCase() === cityName.toLowerCase()
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {cityName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Property Purpose Cards */}
              <div className="space-y-2.5">
                <div className="text-sm font-semibold text-slate-900">
                  Choose Property Category (or continue to Buy / Rent)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleSelectCategory('Residential')}
                    className={`text-left p-4 rounded-xl border-2 transition-all ${
                      category === 'Residential'
                        ? 'border-emerald-700 bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                        <Home className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-base font-bold text-slate-900">Residential Homes</div>
                        <div className="text-xs text-slate-500">Apartments, Flats &amp; Houses</div>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <span>Continue with Residential</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCategory('Business')}
                    className={`text-left p-4 rounded-xl border-2 transition-all ${
                      category === 'Business'
                        ? 'border-emerald-700 bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-base font-bold text-slate-900">Commercial &amp; Business</div>
                        <div className="text-xs text-slate-500">Offices, Towers &amp; Showrooms</div>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                      <span>Continue with Commercial</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectCategory('All')}
                  className="text-xs font-medium text-emerald-700 hover:underline pt-1"
                >
                  Show both Residential &amp; Commercial together
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: BUY OR RENT & DISCOUNTS */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  Are you looking to Buy or Rent?
                </h2>
                <p className="text-sm text-slate-600">
                  Selected:{' '}
                  <span className="font-semibold text-emerald-700">
                    {category === 'Business'
                      ? 'Commercial / Business'
                      : category === 'Residential'
                      ? 'Residential Homes'
                      : 'All Property Types'}
                  </span>
                  {searchQuery ? ` · Location "${searchQuery}"` : ''}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <button
                  type="button"
                  onClick={() => handleSelectDeal('buy')}
                  className={`text-left p-4 rounded-xl border-2 transition-all min-h-[112px] ${
                    dealType === 'buy'
                      ? 'border-emerald-700 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <ShoppingBag className="w-6 h-6 text-emerald-700 mb-2.5" />
                  <div className="text-base font-bold text-slate-900">Buy Property</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Full Payment, Installments, or Country Bank Loan plans.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDeal('rent')}
                  className={`text-left p-4 rounded-xl border-2 transition-all min-h-[112px] ${
                    dealType === 'rent'
                      ? 'border-emerald-700 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <KeyRound className="w-6 h-6 text-slate-900 mb-2.5" />
                  <div className="text-base font-bold text-slate-900">Rent / Lease</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Monthly leases or corporate commercial terms.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDeal('all')}
                  className={`text-left p-4 rounded-xl border-2 transition-all min-h-[112px] ${
                    dealType === 'all'
                      ? 'border-emerald-700 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Layers className="w-6 h-6 text-emerald-700 mb-2.5" />
                  <div className="text-base font-bold text-slate-900">Show Both</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Compare purchase &amp; rental pricing side-by-side.
                  </p>
                </button>
              </div>

              <label className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyDiscounts}
                  onChange={(e) => setOnlyDiscounts(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Tag className="w-4 h-4 text-emerald-700" />
                  <span>Only show properties with active Builder Discounts &amp; Offers</span>
                </div>
              </label>
            </div>
          )}

          {/* STEP 3: CATEGORY-SPECIFIC SUBCATEGORIES & ROOM / SPACE FILTERS */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  {category === 'Business'
                    ? 'Commercial Space Requirements'
                    : 'Building Type & Room Requirements'}
                </h2>
                <p className="text-sm text-slate-600">
                  Optional: refine by exact building style and minimum rooms.
                </p>
              </div>

              {/* Subtype Selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Building Subcategory</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubtype('All')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[40px] ${
                      subtype === 'All'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    All Types
                  </button>
                  {subtypeChoices.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubtype(st)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors min-h-[40px] ${
                        subtype === st
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Room / Space Steppers */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-700">
                    {category === 'Business'
                      ? 'Minimum Commercial Spaces'
                      : 'Minimum Residential Rooms'}
                  </div>
                  {Object.keys(minSpaces).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMinSpaces({})}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Reset room counts
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {activeSpaceFields.map((field) => {
                    const count = Number(minSpaces[field.key] || 0);
                    const stepSize = field.step || 1;
                    return (
                      <div
                        key={field.key}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          count > 0
                            ? 'bg-emerald-50/60 border-emerald-700'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {field.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {count === 0 ? 'Any' : `${count}+ min`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustSpaceCount(field.key, -stepSize, field.max)}
                            disabled={count === 0}
                            className="w-7 h-7 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 disabled:opacity-35 hover:bg-slate-50"
                            aria-label={`Decrease minimum ${field.label}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustSpaceCount(field.key, stepSize, field.max)}
                            className="w-7 h-7 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
                            aria-label={`Increase minimum ${field.label}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* WhatsApp Group & Email Opt-In Strip */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                <MessageSquareHeart className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Official WhatsApp Group &amp; Email Deal Alerts
                </div>
                <p className="text-[11px] text-slate-600">
                  Receive instant builder discount alerts and launch offers.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCommunityOptIn();
              }}
              className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Join WhatsApp &amp; Email</span>
            </button>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 min-h-[40px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {matchedListings.length} matching {matchedListings.length === 1 ? 'property' : 'properties'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {step < 3 ? (
              <>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[40px]"
                >
                  Apply Now
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 min-h-[40px]"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 min-h-[40px]"
              >
                <Sparkles className="w-4 h-4" />
                <span>View {matchedListings.length} Matching Properties</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
