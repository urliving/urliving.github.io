import React, { useMemo } from 'react';
import {
  Bookmark,
  Check,
  Coins,
  CreditCard,
  Eye,
  GitCompareArrows,
  MapPin,
  Sparkles,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import { Listing } from '../types/marketplace';
import {
  getEffectiveDiscountedPrice,
  getListingSalesVelocity,
  rankMarketplaceListings,
} from '../data/countryPurchaseRules';
import { formatCurrency } from '../services/currencyStore';
import { formatTimecode } from './Panorama360ReelPlayer';

interface RankedPropertyGridProps {
  listings: Listing[];
  selectedListingId: string;
  savedListingIds: string[];
  compareListingIds: string[];
  pointsMultiplier: number;
  onToggleCompare: (listingId: string) => void;
  onClearCompare: () => void;
  onToggleSave: (listing: Listing) => void;
  onWatch360Reel: (listing: Listing) => void;
  onStartPurchasePlan: (listing: Listing) => void;
}

export const RankedPropertyGrid: React.FC<RankedPropertyGridProps> = ({
  listings,
  selectedListingId,
  savedListingIds,
  compareListingIds,
  pointsMultiplier,
  onToggleCompare,
  onClearCompare,
  onToggleSave,
  onWatch360Reel,
  onStartPurchasePlan,
}) => {
  const rankedListings = useMemo(() => rankMarketplaceListings(listings), [listings]);

  const compareListings = useMemo(
    () => listings.filter((l) => compareListingIds.includes(l.id)),
    [listings, compareListingIds]
  );

  if (rankedListings.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-display text-stone-950">
            Top Ranked Properties · Offers First, High-Selling Second
          </h2>
          <p className="text-xs sm:text-sm text-stone-600">
            Developments with active builder discounts lead the marketplace, followed by top-selling residences and promoted 360° reels.
          </p>
        </div>
        <div className="text-xs font-mono text-stone-500 tabular-nums">
          Showing {rankedListings.length} verified developments
        </div>
      </div>

      {/* Side-by-Side Comparison Strip */}
      {compareListings.length > 0 && (
        <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-emerald-800" />
              <h3 className="text-sm font-bold text-stone-950">
                Compare Homes Side-by-Side ({compareListings.length}/3)
              </h3>
            </div>
            <button
              type="button"
              onClick={onClearCompare}
              className="text-xs font-semibold text-stone-600 hover:text-stone-950 flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Comparison</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs bg-white border border-stone-200 rounded-xl overflow-hidden">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Metric</th>
                  {compareListings.map((item) => (
                    <th key={item.id} className="py-3 px-4 font-bold text-stone-950 min-w-[200px]">
                      {item.buildingName} · {item.unitNumber}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                <tr>
                  <td className="py-2.5 px-4 text-stone-500 font-medium">Effective Offer Price</td>
                  {compareListings.map((item) => {
                    const eff = getEffectiveDiscountedPrice(item);
                    return (
                      <td key={item.id} className="py-2.5 px-4 font-mono font-bold text-stone-950 tabular-nums">
                        {formatCurrency(eff)}
                        {item.discountPercent ? (
                          <span className="ml-1.5 text-[11px] font-sans font-semibold text-emerald-800">
                            (-{item.discountPercent}%)
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-stone-500 font-medium">Monthly Rent / Zestimate</td>
                  {compareListings.map((item) => (
                    <td key={item.id} className="py-2.5 px-4 font-mono text-stone-700 tabular-nums">
                      {formatCurrency(item.monthlyRent)}/mo · Est {formatCurrency(item.zestimate)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-stone-500 font-medium">Walk · Transit · Schools</td>
                  {compareListings.map((item) => (
                    <td key={item.id} className="py-2.5 px-4 font-mono text-stone-700 tabular-nums">
                      Walk {item.walkScore ?? 85} · Transit {item.transitScore ?? 82} · School {item.schoolRating ?? 8}/10
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-stone-500 font-medium">Sales Velocity</td>
                  {compareListings.map((item) => (
                    <td key={item.id} className="py-2.5 px-4 font-mono text-stone-700 tabular-nums">
                      {item.soldCount} Sold · {item.rentedCount} Rented
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-stone-500 font-medium">Action</td>
                  {compareListings.map((item) => (
                    <td key={item.id} className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => onStartPurchasePlan(item)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
                      >
                        Start Purchase Plan
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ranked Property Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {rankedListings.map((item, idx) => {
          const discountedPrice = getEffectiveDiscountedPrice(item);
          const hasDiscount = (item.discountPercent || 0) > 0;
          const velocity = getListingSalesVelocity(item);
          const isSelected = item.id === selectedListingId;
          const isSaved = savedListingIds.includes(item.id);
          const isCompared = compareListingIds.includes(item.id);
          const earnPurchasePts = Math.round(2500 * pointsMultiplier);

          return (
            <article
              key={item.id}
              className={`bg-white rounded-2xl border overflow-hidden flex flex-col transition-all ${
                isSelected
                  ? 'border-emerald-800 ring-1 ring-emerald-800 shadow-md'
                  : 'border-stone-200 hover:border-stone-300 shadow-xs'
              }`}
            >
              {/* Clean Photo Frame */}
              <div className="relative h-52 bg-stone-100 overflow-hidden">
                <img
                  src={item.heroImage}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                />
                <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-stone-950/85 text-white text-xs font-mono tabular-nums">
                  360° · {formatTimecode(item.reelDurationSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleSave(item)}
                  aria-label={isSaved ? 'Remove from saved homes' : 'Save home'}
                  className={`absolute top-2.5 right-2.5 p-2 rounded-lg border transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center ${
                    isSaved
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white/95 text-stone-800 border-stone-200 hover:bg-white'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Card Body */}
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  {/* Rank / Offer Kicker */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    {hasDiscount ? (
                      <span className="text-emerald-800 flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Rank #{idx + 1} · {item.discountPercent}% Offer Available
                        </span>
                      </span>
                    ) : item.isPromotedAd ? (
                      <span className="text-amber-800 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Rank #{idx + 1} · Sponsored 360° Reel Ad</span>
                      </span>
                    ) : (
                      <span className="text-stone-700 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span>
                          Rank #{idx + 1} · High-Selling ({velocity} Sold/Rented)
                        </span>
                      </span>
                    )}

                    <span className="text-[11px] font-medium text-stone-500">
                      {item.status}
                    </span>
                  </div>

                  {/* Offer Headline */}
                  {item.offerHeadline && (
                    <div className="text-xs font-medium text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      {item.offerHeadline}
                    </div>
                  )}

                  {/* Pricing Block */}
                  <div className="space-y-0.5 pt-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xl font-bold font-mono text-stone-950 tabular-nums">
                        {formatCurrency(discountedPrice)}
                      </span>
                      {hasDiscount && (
                        <span className="text-xs font-mono text-stone-400 line-through tabular-nums">
                          {formatCurrency(item.price)}
                        </span>
                      )}
                      <span className="text-xs font-mono text-stone-600 tabular-nums">
                        · {formatCurrency(item.monthlyRent)}/mo
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono tabular-nums flex items-center justify-between gap-2">
                      <span>
                        Zestimate {formatCurrency(item.zestimate)} · Walk {item.walkScore ?? 85}
                      </span>
                      <span className="text-amber-800 font-semibold flex items-center gap-1">
                        <Coins className="w-3 h-3" />
                        +{earnPurchasePts.toLocaleString()} pts
                      </span>
                    </div>
                  </div>

                  {/* Title & Location */}
                  <div>
                    <h3 className="text-base font-bold font-display text-stone-950 line-clamp-1">
                      {item.buildingName} · {item.unitNumber}
                    </h3>
                    <div className="text-xs text-stone-600 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span className="truncate">
                        {item.city} ({item.neighborhood}) · {item.developerName}
                      </span>
                    </div>
                  </div>

                  {/* Specs Summary */}
                  <div className="text-xs text-stone-700 pt-1 border-t border-stone-100 tabular-nums">
                    {item.beds > 0 ? `${item.beds} bd · ` : ''}
                    {item.baths} ba · {item.sqft.toLocaleString()} sq ft · {item.soldCount} Sold · {item.rentedCount} Rented
                  </div>
                </div>

                {/* Clear Elder-Friendly Action Row */}
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onWatch360Reel(item)}
                      className="px-3 py-2.5 text-xs font-semibold text-white bg-stone-950 hover:bg-stone-800 rounded-xl flex items-center justify-center gap-1.5 min-h-[42px]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>360° Tour</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPurchasePlan(item)}
                      className="px-3 py-2.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl flex items-center justify-center gap-1.5 min-h-[42px]"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Buy / Pay</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleCompare(item.id)}
                    className={`w-full py-2 text-xs font-medium rounded-xl border transition-colors flex items-center justify-center gap-1.5 min-h-[38px] ${
                      isCompared
                        ? 'bg-emerald-50 border-emerald-800 text-emerald-900 font-semibold'
                        : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {isCompared ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Selected for Side-by-Side Compare</span>
                      </>
                    ) : (
                      <>
                        <GitCompareArrows className="w-3.5 h-3.5" />
                        <span>Compare Property</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
