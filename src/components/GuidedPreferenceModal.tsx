import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Home,
  KeyRound,
  Layers,
  Mail,
  MessageSquareHeart,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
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

export const GuidedPreferenceModal: React.FC<GuidedPreferenceModalProps> = ({
  isOpen,
  listings,
  currentFilters,
  onApplyFilters,
  onOpenCommunityOptIn,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState<'All' | PropertyCategory>(
    currentFilters.category === 'All' ? 'Residential' : currentFilters.category
  );
  const [dealType, setDealType] = useState<'all' | 'buy' | 'rent'>(currentFilters.dealType);
  const [subtype, setSubtype] = useState<'All' | PropertySubtype>(currentFilters.subtype);
  const [minSpaces, setMinSpaces] = useState<Partial<Record<SpaceSpecKey, number>>>(
    currentFilters.minSpaces
  );

  const draftFilters: MarketplaceFilterState = useMemo(
    () => ({ category, dealType, subtype, minSpaces }),
    [category, dealType, subtype, minSpaces]
  );

  const matchedListings = useMemo(
    () => listings.filter((l) => matchesMarketplaceFilters(l, draftFilters)),
    [listings, draftFilters]
  );

  if (!isOpen) return null;

  const activeSpaceFields =
    category === 'Business' ? COMMERCIAL_SPACE_FIELDS : RESIDENTIAL_SPACE_FIELDS;
  const subtypeChoices = getSubtypesForCategory(category);

  const handleSelectCategory = (nextCat: PropertyCategory) => {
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
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Property purpose and category selector"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3">
            <LivingLogo size="sm" />
            <div className="h-4 w-px bg-slate-200" />
            <div className="text-xs font-medium text-slate-600">
              Guided Finder · Step {step} of 3
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close guided finder"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Rail */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
          {[
            { num: 1, title: '1. Residential or Commercial' },
            { num: 2, title: '2. Buy or Rent' },
            { num: 3, title: '3. Subcategory & Rooms / Spaces' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3)}
              className={`flex items-center gap-1.5 font-medium transition-colors ${
                step === s.num
                  ? 'text-teal-700 font-semibold'
                  : step > s.num
                  ? 'text-emerald-700'
                  : 'text-slate-400'
              }`}
            >
              {step > s.num && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{s.title}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* STEP 1: RESIDENTIAL VS COMMERCIAL */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  What kind of property are you looking for?
                </h2>
                <p className="text-sm text-slate-600">
                  Start by selecting whether this property is for residential living or commercial business operations.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => handleSelectCategory('Residential')}
                  className={`text-left p-5 rounded-xl border-2 transition-all hover:-translate-y-0.5 ${
                    category === 'Residential'
                      ? 'border-teal-700 bg-teal-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center mb-4">
                    <Home className="w-5 h-5" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">Residential Purpose</div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Apartments, Luxury Flats, and Architectural Houses / Townhomes. Includes Living Rooms, Bedrooms, Guest Rooms, Study Rooms, Kids Play Rooms, Kitchens, Corridors &amp; Baths.
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                    <span>Select Residential</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectCategory('Business')}
                  className={`text-left p-5 rounded-xl border-2 transition-all hover:-translate-y-0.5 ${
                    category === 'Business'
                      ? 'border-teal-700 bg-teal-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-4">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    Commercial &amp; Business Purpose
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Office Suites, Commercial HQ Towers, and Retail / Showroom Hubs. Includes Conference Rooms, Meeting Rooms, Executive Cabins, Workstations, Server Rooms &amp; Receptions.
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                    <span>Select Commercial</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setSubtype('All');
                    setMinSpaces({});
                    setStep(2);
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                >
                  Browse both Residential &amp; Commercial together
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: BUY OR RENT */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  Are you looking to Buy or Rent?
                </h2>
                <p className="text-sm text-slate-600">
                  Selected purpose:{' '}
                  <span className="font-semibold text-teal-700">
                    {category === 'Business'
                      ? 'Commercial / Business'
                      : category === 'Residential'
                      ? 'Residential (Apartments, Flats & Houses)'
                      : 'All Categories'}
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => handleSelectDeal('buy')}
                  className={`text-left p-5 rounded-xl border-2 transition-all ${
                    dealType === 'buy'
                      ? 'border-teal-700 bg-teal-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <ShoppingBag className="w-6 h-6 text-teal-700 mb-3" />
                  <div className="text-base font-bold text-slate-900">Buy Property</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Full deed purchase, financing, mortgage &amp; escrow settlement.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDeal('rent')}
                  className={`text-left p-5 rounded-xl border-2 transition-all ${
                    dealType === 'rent'
                      ? 'border-teal-700 bg-teal-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <KeyRound className="w-6 h-6 text-slate-900 mb-3" />
                  <div className="text-base font-bold text-slate-900">Rent / Lease</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Monthly residential leases or commercial multi-year corporate terms.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDeal('all')}
                  className={`text-left p-5 rounded-xl border-2 transition-all ${
                    dealType === 'all'
                      ? 'border-teal-700 bg-teal-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Layers className="w-6 h-6 text-teal-700 mb-3" />
                  <div className="text-base font-bold text-slate-900">Show Both</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Compare purchase pricing side-by-side with monthly lease options.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: CATEGORY-SPECIFIC SUBCATEGORIES & ROOM / SPACE FILTERS */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  {category === 'Business'
                    ? 'Commercial Subcategory & Space Requirements'
                    : 'Residential Subcategory & Room Requirements'}
                </h2>
                <p className="text-sm text-slate-600">
                  Narrow down by building style and exact minimum room / space counts for your{' '}
                  <span className="font-semibold text-slate-900">
                    {dealType === 'buy' ? 'Purchase' : dealType === 'rent' ? 'Rental' : 'Buy & Rent'}
                  </span>{' '}
                  search.
                </p>
              </div>

              {/* Subtype Selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Building Subcategory</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubtype('All')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      subtype === 'All'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    All {category === 'Business' ? 'Commercial' : category === 'Residential' ? 'Residential' : ''} Types
                  </button>
                  {subtypeChoices.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubtype(st)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        subtype === st
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Room / Space Steppers tailored to Residential vs Commercial */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-700">
                    {category === 'Business'
                      ? 'Minimum Commercial Spaces (Conference, Meeting, Cabins, Server, Pantry...)'
                      : 'Minimum Residential Rooms (Living, Bed, Guest, Study, Corridors, Kids Play...)'}
                  </div>
                  {Object.keys(minSpaces).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMinSpaces({})}
                      className="text-xs font-medium text-teal-700 hover:underline"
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
                            ? 'bg-teal-50/60 border-teal-700'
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
                            className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 disabled:opacity-35 hover:bg-slate-50"
                            aria-label={`Decrease minimum ${field.label}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustSpaceCount(field.key, stepSize, field.max)}
                            className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
                            aria-label={`Increase minimum ${field.label}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Non-intrusive WhatsApp Group & Email Opt-In Invitation */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                <MessageSquareHeart className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Join the living.com Official WhatsApp Group &amp; Email Alerts
                </div>
                <p className="text-[11px] text-slate-600">
                  Get instant alerts, construction updates, and tick permission if you want newsletters &amp; builder promotions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCommunityOptIn();
              }}
              className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-300 hover:bg-teal-50 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Join WhatsApp &amp; Email</span>
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5"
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
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Apply Now
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5"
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
