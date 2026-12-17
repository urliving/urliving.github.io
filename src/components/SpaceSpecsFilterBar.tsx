import React, { useState } from 'react';
import {
  BellRing,
  ChevronDown,
  ChevronUp,
  Compass,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { PropertySubtype } from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  MarketplaceFilterState,
  RESIDENTIAL_SPACE_FIELDS,
  SpaceSpecKey,
  countActiveSpaceFilters,
  getSubtypesForCategory,
} from '../utils/spaceFilters';

interface SpaceSpecsFilterBarProps {
  filters: MarketplaceFilterState;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  totalMatchingCount: number;
  onOpenGuidedFinder: () => void;
  onOpenCommunityOptIn?: () => void;
}

export const SpaceSpecsFilterBar: React.FC<SpaceSpecsFilterBarProps> = ({
  filters,
  onChangeFilters,
  totalMatchingCount,
  onOpenGuidedFinder,
  onOpenCommunityOptIn,
}) => {
  const [expanded, setExpanded] = useState(false);

  const activeSpaceCount = countActiveSpaceFilters(filters.minSpaces);
  const subtypeOptions = getSubtypesForCategory(filters.category);
  const spaceFields =
    filters.category === 'Business' ? COMMERCIAL_SPACE_FIELDS : RESIDENTIAL_SPACE_FIELDS;

  const setMinSpace = (key: SpaceSpecKey, val: number) => {
    const nextSpaces = { ...filters.minSpaces };
    if (val <= 0) {
      delete nextSpaces[key];
    } else {
      nextSpaces[key] = val;
    }
    onChangeFilters({ ...filters, minSpaces: nextSpaces });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
      {/* Row 1: Purpose Category + Buy/Rent + Building Subtype + Guided Finder */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'All', label: 'All Properties' },
                { id: 'Residential', label: 'Residential · Apt / Flat / House' },
                { id: 'Business', label: 'Commercial · Business Purpose' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  onChangeFilters({
                    ...filters,
                    category: tab.id,
                    subtype: 'All',
                    minSpaces: {},
                  })
                }
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  filters.category === tab.id
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'Buy & Rent' },
                { id: 'buy', label: 'Buy' },
                { id: 'rent', label: 'Rent' },
              ] as const
            ).map((deal) => (
              <button
                key={deal.id}
                type="button"
                onClick={() => onChangeFilters({ ...filters, dealType: deal.id })}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  filters.dealType === deal.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {deal.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                onlyDiscounts: !filters.onlyDiscounts,
              })
            }
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              filters.onlyDiscounts
                ? 'bg-teal-700 border-teal-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {filters.onlyDiscounts ? 'Discounts Only: On' : 'Discounts & Offers'}
          </button>

          <select
            value={filters.subtype}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                subtype: e.target.value as 'All' | PropertySubtype,
              })
            }
            aria-label="Filter by building subcategory"
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
          >
            <option value="All">All Subcategories</option>
            {subtypeOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              expanded || activeSpaceCount > 0
                ? 'bg-teal-50 border-teal-700 text-teal-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {filters.category === 'Business' ? 'Commercial Space Filters' : 'Room & Space Filters'}
              {activeSpaceCount > 0 ? ` (${activeSpaceCount})` : ''}
            </span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenGuidedFinder}
            className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-teal-700" />
            <span>Guided Finder</span>
          </button>

          {onOpenCommunityOptIn && (
            <button
              type="button"
              onClick={onOpenCommunityOptIn}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>WhatsApp &amp; Email</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2 (Expandable): Tailored Room / Space Counts */}
      {expanded && (
        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              {filters.category === 'Business'
                ? 'Commercial / Business Space Minimums (Conference, Meeting, Cabins, Workstations, Server, Pantry, Showrooms...)'
                : 'Residential Room Minimums (Living Room, Bedrooms, Guest, Study, Corridors, Kids Play Room, Kitchen, Baths...)'}
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono text-slate-500 tabular-nums">
                {totalMatchingCount} matching {totalMatchingCount === 1 ? 'listing' : 'listings'}
              </span>
              {(activeSpaceCount > 0 ||
                filters.category !== 'All' ||
                filters.dealType !== 'all' ||
                filters.subtype !== 'All' ||
                Boolean(filters.searchQuery) ||
                Boolean(filters.onlyDiscounts)) && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      category: 'All',
                      dealType: 'all',
                      subtype: 'All',
                      minSpaces: {},
                      searchQuery: '',
                      onlyDiscounts: false,
                    })
                  }
                  className="text-xs font-medium text-teal-700 hover:underline flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset All</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {spaceFields.map((field) => {
              const current = Number(filters.minSpaces[field.key] || 0);
              const options =
                field.key === 'workstations'
                  ? [0, 10, 20, 40, 80, 150]
                  : field.key === 'parkingBays' && filters.category === 'Business'
                  ? [0, 4, 8, 15, 25]
                  : field.step === 0.5
                  ? [0, 1, 1.5, 2, 2.5, 3, 4]
                  : [0, 1, 2, 3, 4, 5];

              return (
                <div
                  key={field.key}
                  className={`px-2.5 py-1.5 rounded-lg border ${
                    current > 0
                      ? 'border-teal-700 bg-teal-50/50'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <label className="block text-[11px] font-medium text-slate-600 truncate mb-0.5">
                    {field.label}
                  </label>
                  <select
                    value={current}
                    onChange={(e) => setMinSpace(field.key, Number(e.target.value))}
                    className="w-full text-xs font-mono font-semibold text-slate-900 bg-transparent focus:outline-none"
                  >
                    {options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 0 ? 'Any' : `${opt}+`}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
