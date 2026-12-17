import React, { useState } from 'react';
import {
  Building2,
  Home,
  KeyRound,
  Layers,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { PropertyCategory, PropertySubtype } from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  MarketplaceFilterState,
  RESIDENTIAL_SPACE_FIELDS,
  SpaceSpecKey,
  countActiveSpaceFilters,
  getSubtypesForCategory,
} from '../utils/spaceFilters';

interface EasyFinderSideTabProps {
  filters: MarketplaceFilterState;
  totalMatching: number;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  onOpenPopupWizard: () => void;
  onApplyAndScroll: () => void;
}

const QUICK_MARKETS = ['New York', 'Miami', 'Seattle', 'San Francisco', 'Chicago'];

export const EasyFinderSideTab: React.FC<EasyFinderSideTabProps> = ({
  filters,
  totalMatching,
  onChangeFilters,
  onOpenPopupWizard,
  onApplyAndScroll,
}) => {
  // Stays closed by default after closing popup; opens ONLY when user clicks the "Easy Finder" side tab
  const [isOpen, setIsOpen] = useState(false);

  const spaceFields =
    filters.category === 'Business' ? COMMERCIAL_SPACE_FIELDS : RESIDENTIAL_SPACE_FIELDS;
  const subtypeChoices = getSubtypesForCategory(filters.category);
  const activeSpaceCount = countActiveSpaceFilters(filters.minSpaces);

  const activeFilterCount =
    (filters.searchQuery?.trim() ? 1 : 0) +
    (filters.category !== 'All' ? 1 : 0) +
    (filters.dealType !== 'all' ? 1 : 0) +
    (filters.subtype !== 'All' ? 1 : 0) +
    (filters.onlyDiscounts ? 1 : 0) +
    activeSpaceCount;

  const adjustSpaceCount = (key: SpaceSpecKey, delta: number, maxVal = 20) => {
    const current = Number(filters.minSpaces[key] || 0);
    const nextVal = Math.max(0, Math.min(maxVal, current + delta));
    const nextSpaces = { ...filters.minSpaces };
    if (nextVal === 0) {
      delete nextSpaces[key];
    } else {
      nextSpaces[key] = nextVal;
    }
    onChangeFilters({ ...filters, minSpaces: nextSpaces });
  };

  const resetAllFilters = () => {
    onChangeFilters({
      category: 'All',
      dealType: 'all',
      subtype: 'All',
      minSpaces: {},
      searchQuery: '',
      onlyDiscounts: false,
    });
  };

  return (
    <>
      {/* Collapsed Easy Finder Handle — Always visible on left edge when drawer is closed */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed left-0 top-[40%] -translate-y-1/2 z-40 bg-stone-950 hover:bg-emerald-900 text-white border border-l-0 border-stone-700 rounded-r-xl shadow-xl px-2.5 py-4 flex flex-col items-center gap-2 transition-colors group"
          aria-label="Open Easy Finder filter panel"
        >
          <SlidersHorizontal className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
          <span
            className="text-[11px] font-bold tracking-wider uppercase whitespace-nowrap"
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
          >
            Easy Finder
          </span>
          {activeFilterCount > 0 && (
            <span className="w-5 h-5 rounded-md bg-emerald-700 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
      )}

      {/* Expanded Easy Finder Side Drawer — Opens ONLY when user clicks Easy Finder */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-[1px] flex justify-start"
          onClick={() => setIsOpen(false)}
        >
          <aside
            className="w-full max-w-sm h-full bg-white border-r border-stone-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            aria-label="Easy Finder filters drawer"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-stone-200 bg-stone-950 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold truncate">Easy Finder</h2>
                  <p className="text-[11px] text-stone-300 truncate tabular-nums">
                    {totalMatching} matching {totalMatching === 1 ? 'property' : 'properties'} ·{' '}
                    {activeFilterCount} active {activeFilterCount === 1 ? 'filter' : 'filters'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-stone-800"
                aria-label="Close Easy Finder drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Active Selection Summary Box */}
            <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 text-xs text-stone-800 space-y-1 shrink-0">
              <div className="font-semibold text-emerald-900">Your Popup Filter Selections:</div>
              <div className="text-[11px] text-stone-700 leading-relaxed">
                <span>
                  Location:{' '}
                  <strong>{filters.searchQuery?.trim() ? filters.searchQuery : 'Any City'}</strong>
                </span>
                {' · '}
                <span>
                  Purpose: <strong>{filters.category}</strong>
                </span>
                {' · '}
                <span>
                  Deal:{' '}
                  <strong>
                    {filters.dealType === 'all'
                      ? 'Buy & Rent'
                      : filters.dealType === 'buy'
                      ? 'Buy Only'
                      : 'Rent Only'}
                  </strong>
                </span>
                {filters.subtype !== 'All' && (
                  <>
                    {' · '}
                    <span>
                      Type: <strong>{filters.subtype}</strong>
                    </span>
                  </>
                )}
                {filters.onlyDiscounts && (
                  <>
                    {' · '}
                    <strong className="text-emerald-800">Discounts Only</strong>
                  </>
                )}
              </div>
            </div>

            {/* Scrollable Filter Controls */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* 1. Location Search */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-stone-900">
                  1. Location, Neighborhood, or Builder
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-emerald-800 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filters.searchQuery || ''}
                    onChange={(e) =>
                      onChangeFilters({ ...filters, searchQuery: e.target.value })
                    }
                    placeholder="City, address, or construction company..."
                    className="w-full pl-9 pr-8 py-2.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800"
                  />
                  {filters.searchQuery && (
                    <button
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, searchQuery: '' })}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                      aria-label="Clear location search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_MARKETS.map((city) => {
                    const active =
                      (filters.searchQuery || '').trim().toLowerCase() === city.toLowerCase();
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() =>
                          onChangeFilters({
                            ...filters,
                            searchQuery: active ? '' : city,
                          })
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border flex items-center gap-1 transition-colors ${
                          active
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{city}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Property Category */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-900">2. Property Category</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'All', label: 'All', icon: Layers },
                      { id: 'Residential', label: 'Residential', icon: Home },
                      { id: 'Business', label: 'Commercial', icon: Building2 },
                    ] as const
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = filters.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          onChangeFilters({
                            ...filters,
                            category: cat.id as 'All' | PropertyCategory,
                            subtype: 'All',
                            minSpaces: {},
                          })
                        }
                        className={`min-h-[42px] px-2 py-2 text-xs font-semibold rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Deal Type & Builder Offers */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-900">3. Buy, Rent &amp; Offers</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'all', label: 'Buy & Rent', icon: Layers },
                      { id: 'buy', label: 'Buy', icon: ShoppingBag },
                      { id: 'rent', label: 'Rent', icon: KeyRound },
                    ] as const
                  ).map((d) => {
                    const Icon = d.icon;
                    const active = filters.dealType === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onChangeFilters({ ...filters, dealType: d.id })}
                        className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-stone-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(filters.onlyDiscounts)}
                    onChange={(e) =>
                      onChangeFilters({ ...filters, onlyDiscounts: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-emerald-800"
                  />
                  <Tag className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                  <span className="text-xs font-medium text-stone-800">
                    Builder Discounts &amp; Offers Only
                  </span>
                </label>
              </div>

              {/* 4. Building Subcategory */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-900">4. Building Type</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, subtype: 'All' })}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                      filters.subtype === 'All'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    All Types
                  </button>
                  {subtypeChoices.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        onChangeFilters({ ...filters, subtype: st as PropertySubtype })
                      }
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                        filters.subtype === st
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Minimum Rooms / Commercial Spaces */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">
                    5. {filters.category === 'Business' ? 'Commercial Spaces' : 'Rooms & Spaces'}
                  </span>
                  {activeSpaceCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, minSpaces: {} })}
                      className="text-[11px] font-medium text-emerald-800 hover:underline"
                    >
                      Clear Rooms
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {spaceFields.map((field) => {
                    const count = Number(filters.minSpaces[field.key] || 0);
                    const stepSize = field.step || 1;
                    return (
                      <div
                        key={field.key}
                        className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                          count > 0
                            ? 'bg-emerald-50/70 border-emerald-800'
                            : 'bg-white border-stone-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-stone-900">{field.label}</div>
                          <div className="text-[11px] font-mono text-stone-500 tabular-nums">
                            {count === 0 ? 'Any' : `${count}+ minimum`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={count === 0}
                            onClick={() => adjustSpaceCount(field.key, -stepSize, field.max)}
                            className="w-8 h-8 rounded border border-stone-200 bg-white flex items-center justify-center text-stone-700 disabled:opacity-35 hover:bg-stone-50"
                            aria-label={`Decrease minimum ${field.label}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustSpaceCount(field.key, stepSize, field.max)}
                            className="w-8 h-8 rounded border border-stone-200 bg-white flex items-center justify-center text-stone-700 hover:bg-stone-50"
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

            {/* Sticky Footer */}
            <div className="p-3.5 border-t border-stone-200 bg-stone-50 space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-300 hover:border-stone-500 rounded-lg flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenPopupWizard();
                  }}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Search Popup</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onApplyAndScroll();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg flex items-center justify-center gap-1.5"
              >
                <Search className="w-4 h-4" />
                <span>Show {totalMatching} Properties &amp; Collapse Tab</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
