import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Calendar,
  ChevronRight,
  CreditCard,
  MapPin,
  MessageCircle,
  Send,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import {
  FacilityPin,
  Listing,
  ReelComment,
  ReelReview,
} from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  MarketplaceFilterState,
  RESIDENTIAL_SPACE_FIELDS,
  getListingSpaceValue,
  matchesMarketplaceFilters,
} from '../utils/spaceFilters';
import {
  getEffectiveDiscountedPrice,
  rankMarketplaceListings,
} from '../data/countryPurchaseRules';
import { formatTimecode, Panorama360ReelPlayer } from './Panorama360ReelPlayer';
import { SpaceSpecsFilterBar } from './SpaceSpecsFilterBar';

interface ReelsFeedViewProps {
  listings: Listing[];
  selectedListing: Listing;
  onSelectListing: (listing: Listing) => void;
  filters: MarketplaceFilterState;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  onOpenGuidedFinder: () => void;
  onOpenCommunityOptIn: () => void;
  likedListingIds: Record<string, boolean>;
  savedListingIds: string[];
  onToggleLike: (listing: Listing) => void;
  onToggleSave: (listing: Listing) => void;
  comments: ReelComment[];
  reviews: ReelReview[];
  onSubmitComment: (listing: Listing, text: string) => Promise<void>;
  onSubmitReview: (listing: Listing, stars: number, reviewText: string) => Promise<void>;
  onOpenSiteVisit: (listing: Listing) => void;
  onOpenNegotiation: (listing: Listing) => void;
  onCustomizeListing: (listing: Listing) => void;
  onStartFinancing: (listing: Listing) => void;
  onViewOnMap: (listing: Listing) => void;
  onSelectDeveloper: (developerId: string) => void;
  isAuthenticated: boolean;
  memberBadgeLabel?: string;
  selectedPosition?: string;
  onRequestSignIn: () => void;
}

import { formatCompactCurrency, formatCurrency } from '../services/currencyStore';
export { formatCompactCurrency, formatCurrency };

export const ReelsFeedView: React.FC<ReelsFeedViewProps> = ({
  listings,
  selectedListing,
  onSelectListing,
  filters,
  onChangeFilters,
  onOpenGuidedFinder,
  onOpenCommunityOptIn,
  likedListingIds,
  savedListingIds,
  onToggleLike,
  onToggleSave,
  comments,
  reviews,
  onSubmitComment,
  onSubmitReview,
  onOpenSiteVisit,
  onOpenNegotiation,
  onCustomizeListing,
  onStartFinancing,
  onViewOnMap,
  onSelectDeveloper,
  isAuthenticated,
  memberBadgeLabel,
  selectedPosition,
  onRequestSignIn,
}) => {
  const [activePinNumber, setActivePinNumber] = useState<number | null>(
    selectedListing.facilities[0]?.pinNumber ?? null
  );
  const [externalSeekSec, setExternalSeekSec] = useState<number | null>(null);
  const [externalCameraTarget, setExternalCameraTarget] = useState<{
    yaw: number;
    pitch: number;
    nonce: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'facilities' | 'history' | 'comments'>('facilities');
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const [starInput, setStarInput] = useState(5);
  const [reviewInput, setReviewInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const commentsSectionRef = useRef<HTMLDivElement | null>(null);
  const reviewSectionRef = useRef<HTMLDivElement | null>(null);

  const filteredQueue = rankMarketplaceListings(
    listings.filter((item) => matchesMarketplaceFilters(item, filters))
  );

  const selectedSpaceFields =
    selectedListing.propertyCategory === 'Business'
      ? COMMERCIAL_SPACE_FIELDS
      : RESIDENTIAL_SPACE_FIELDS;

  useEffect(() => {
    setActivePinNumber(selectedListing.facilities[0]?.pinNumber ?? null);
    setExternalSeekSec(null);
    setExternalCameraTarget(null);
  }, [selectedListing.id]);

  const handlePinSelect = (pin: FacilityPin) => {
    setActivePinNumber(pin.pinNumber);
    setExternalSeekSec(pin.timestampSec);
    setExternalCameraTarget({ yaw: pin.yaw, pitch: pin.pitch, nonce: Date.now() });
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!commentInput.trim()) return;
    setSubmittingComment(true);
    try {
      await onSubmitComment(selectedListing, commentInput.trim());
      setCommentInput('');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handlePostReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setSubmittingReview(true);
    try {
      await onSubmitReview(selectedListing, starInput, reviewInput.trim());
      setReviewInput('');
    } finally {
      setSubmittingReview(false);
    }
  };

  const similarByBrand = listings.filter(
    (item) => item.developerId === selectedListing.developerId && item.id !== selectedListing.id
  );
  const otherBrandListings = similarByBrand.length > 0 ? similarByBrand : listings.filter((l) => l.id !== selectedListing.id).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Purpose, Buy/Rent, Subcategory & Tailored Room/Space Filters */}
      <SpaceSpecsFilterBar
        filters={filters}
        onChangeFilters={onChangeFilters}
        totalMatchingCount={filteredQueue.length}
        onOpenGuidedFinder={onOpenGuidedFinder}
        onOpenCommunityOptIn={onOpenCommunityOptIn}
      />

      {/* Main 360 Reel Theater + Description Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Queue Rail (2 cols on xl, horizontal scroll on mobile) */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">360° Property Reels</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{filteredQueue.length} reels</span>
          </div>
          {filteredQueue.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-center space-y-2">
              <div className="text-xs font-semibold text-slate-900">No properties match all selected room/space filters</div>
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({
                    category: 'All',
                    dealType: 'all',
                    subtype: 'All',
                    minSpaces: {},
                  })
                }
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Reset room &amp; category filters
              </button>
            </div>
          ) : (
            <div className="flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto lg:max-h-[700px] pb-2 lg:pb-0 pr-0 lg:pr-1">
            {filteredQueue.map((item) => {
              const isActive = item.id === selectedListing.id;
              const effPrice = getEffectiveDiscountedPrice(item);
              const hasDisc = (item.discountPercent || 0) > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectListing(item)}
                  className={`min-w-[260px] lg:min-w-0 w-full text-left rounded-xl border p-3 transition-colors ${
                    isActive
                      ? 'bg-emerald-50/70 border-emerald-700'
                      : 'bg-white border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex gap-3 items-start">
                    <div className="relative w-24 h-16 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                      <img
                        src={item.panoramaImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono tabular-nums">
                        {formatTimecode(item.reelDurationSeconds)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-teal-700 truncate">
                        {hasDisc
                          ? `${item.discountPercent}% Offer · ${item.developerName}`
                          : item.isPromotedAd
                          ? `Sponsored Ad · ${item.developerName}`
                          : `${item.developerName} · ${item.propertySubtype || 'Apartment'}`}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">
                        {item.buildingName} · {item.unitNumber}
                      </div>
                      <div className="text-xs font-mono text-slate-900 mt-1 tabular-nums flex items-baseline gap-1.5">
                        <span>
                          {item.listingType === 'rent'
                            ? `${formatCurrency(item.monthlyRent)}/mo`
                            : formatCurrency(effPrice)}
                        </span>
                        {hasDisc && item.listingType !== 'rent' && (
                          <span className="text-[10px] text-slate-400 line-through">
                            {formatCurrency(item.price)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {item.soldCount} Sold · {item.rentedCount} Rented
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            </div>
          )}
        </div>

        {/* Center/Right: 360 Player + Action Bar + Description/Facilities/Comments */}
        <div className="lg:col-span-9 space-y-5">
          <Panorama360ReelPlayer
            listing={selectedListing}
            activePinNumber={activePinNumber}
            onSelectPin={handlePinSelect}
            isLiked={Boolean(likedListingIds[selectedListing.id])}
            isSaved={savedListingIds.includes(selectedListing.id)}
            onToggleLike={() => onToggleLike(selectedListing)}
            onToggleSave={() => onToggleSave(selectedListing)}
            onJumpToComments={() => {
              setActiveTab('comments');
              commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
            onOpenRating={() => {
              setActiveTab('comments');
              reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
            externalSeekSec={externalSeekSec}
            externalCameraTarget={externalCameraTarget}
          />

          {/* Property Headline & Direct Closing Actions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => onSelectDeveloper(selectedListing.developerId)}
                    className="font-semibold text-teal-700 hover:underline flex items-center gap-1"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{selectedListing.developerName}</span>
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedListing.propertyCategory || 'Residential'} ({selectedListing.propertySubtype || 'Apartment'})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedListing.status}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedListing.city} ({selectedListing.neighborhood})</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {selectedListing.soldCount} Sold / {selectedListing.rentedCount} Rented
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {selectedListing.title}
                </h1>
                {selectedListing.offerHeadline && (
                  <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 w-fit">
                    {selectedListing.discountPercent ? `${selectedListing.discountPercent}% Offer · ` : ''}
                    {selectedListing.offerHeadline}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 tabular-nums">
                  <span className="font-mono font-semibold text-slate-900 text-base">
                    {formatCurrency(getEffectiveDiscountedPrice(selectedListing))} Purchase
                  </span>
                  {(selectedListing.discountPercent || 0) > 0 && (
                    <span className="font-mono text-xs text-slate-400 line-through">
                      {formatCurrency(selectedListing.price)}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatCurrency(selectedListing.monthlyRent)}/mo Rent
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedListing.beds > 0 ? `${selectedListing.beds} Bed · ` : ''}
                    {selectedListing.baths} Bath · {selectedListing.sqft.toLocaleString()} sq ft
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Zestimate {formatCurrency(selectedListing.zestimate)} · Walk {selectedListing.walkScore ?? 85}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenSiteVisit(selectedListing)}
                  className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Book Site Visit</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCustomizeListing(selectedListing)}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Customize Property</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNegotiation(selectedListing)}
                  className="px-4 py-2 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>AI Broker Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartFinancing(selectedListing)}
                  className="px-4 py-2 text-sm font-medium text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Finance &amp; Pay</span>
                </button>
                <button
                  type="button"
                  onClick={() => onViewOnMap(selectedListing)}
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Map</span>
                </button>
              </div>
            </div>

            {/* Video Description Section (YouTube Style) */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-medium">
                <span>
                  360° Reel Description · {formatTimecode(selectedListing.reelDurationSeconds)} Full Tour (5–15 min spec)
                </span>
                <span className="font-mono tabular-nums">
                  {selectedListing.streetAddress}
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedListing.reelDescription}
              </p>
            </div>

            {/* Room / Space Architecture Breakdown (Tailored to Residential vs Business) */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">
                  {selectedListing.propertyCategory === 'Business'
                    ? 'Commercial Space Allocation'
                    : 'Residential Room Allocation'}
                </div>
                <button
                  type="button"
                  onClick={() => onCustomizeListing(selectedListing)}
                  className="text-xs font-semibold text-teal-700 hover:underline flex items-center gap-1"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Customize Layout &amp; Get Agent Chart Sheet (Email / WhatsApp)</span>
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {selectedSpaceFields.map((field) => {
                  const val = getListingSpaceValue(selectedListing, field.key);
                  return (
                    <div
                      key={field.key}
                      className="px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="text-[11px] text-slate-500 truncate">{field.shortLabel}</div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        {val}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub-tabs for 360° Highlights, Past Sales/Rent History, and Ratings & Comments */}
            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setActiveTab('facilities')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'facilities'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                360° Tour Highlights ({selectedListing.facilities.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Sold &amp; Rented History ({selectedListing.soldCount + selectedListing.rentedCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('comments')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'comments'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Ratings &amp; Comments ({selectedListing.commentsCount})
              </button>
            </div>

            {/* Tab 1: Accommodation Highlights Below Video (zero pins inside video) */}
            {activeTab === 'facilities' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedListing.facilities.map((pin) => {
                  const isActive = activePinNumber === pin.pinNumber;
                  return (
                    <button
                      key={pin.pinNumber}
                      type="button"
                      onClick={() => handlePinSelect(pin)}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-emerald-50/70 border-emerald-700'
                          : 'bg-white border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-stone-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {String(pin.pinNumber).padStart(2, '0')}
                          </span>
                          <div>
                            <h3 className="text-sm font-semibold text-stone-900">{pin.title}</h3>
                            <div className="text-xs text-stone-500">
                              {pin.category} · Rotate 360° &amp; Jump ({formatTimecode(pin.timestampSec)})
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0 mt-1" />
                      </div>
                      <p className="text-xs text-stone-600 mt-2.5 leading-relaxed">{pin.description}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Tab 2: Count of Sold & Rented + Past History */}
            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xs text-slate-500">Total Sold</div>
                    <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                      {selectedListing.soldCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xs text-slate-500">Total Rented</div>
                    <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                      {selectedListing.rentedCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xs text-slate-500">Zestimate</div>
                    <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                      {formatCurrency(selectedListing.zestimate)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-xs text-slate-500">Rent Zestimate</div>
                    <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                      {formatCurrency(selectedListing.rentZestimate)}/mo
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Date</th>
                        <th className="py-2.5 px-4 font-medium">Event</th>
                        <th className="py-2.5 px-4 font-medium">Unit</th>
                        <th className="py-2.5 px-4 font-medium text-right">Size</th>
                        <th className="py-2.5 px-4 font-medium text-right">Closed Price / Rent</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedListing.pastHistory.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{row.eventType}</td>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-700">{row.unit}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.sqft.toLocaleString()} sq ft
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {row.eventType === 'Rented'
                              ? `${formatCurrency(row.priceOrRent)}/mo`
                              : formatCurrency(row.priceOrRent)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 3: Star Ratings & YouTube-style Comments */}
            {activeTab === 'comments' && (
              <div ref={commentsSectionRef} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left: Comments */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Reel Comments ({selectedListing.commentsCount})
                  </h3>
                  <form onSubmit={handlePostComment} className="flex gap-2">
                    <input
                      type="text"
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      placeholder={
                        isAuthenticated
                          ? 'Ask about floorplan, acoustic glass, or HOA...'
                          : 'Sign in with Google to post a comment...'
                      }
                      className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    <button
                      type="submit"
                      disabled={submittingComment}
                      className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </form>

                  {memberBadgeLabel && (
                    <div className="flex items-center gap-2 text-[11px] text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span>
                        Commenting as <strong>{selectedPosition || 'Buyer'}</strong> · Verified Badge:{' '}
                        <strong>{memberBadgeLabel}</strong>
                      </span>
                    </div>
                  )}

                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {comments.length === 0 ? (
                      <p className="text-xs text-stone-500 py-4">
                        No comments yet on this 360° reel. Start the conversation above.
                      </p>
                    ) : (
                      comments.map((c) => (
                        <div key={c.id} className="p-3 rounded-lg border border-stone-200 bg-stone-50">
                          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                            <span className="font-semibold text-stone-950 flex items-center gap-1.5">
                              <span>{c.authorName}</span>
                              {memberBadgeLabel && (
                                <span className="text-[10px] font-semibold text-emerald-950 bg-emerald-100 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                                  <BadgeCheck className="w-3 h-3 text-emerald-800" />
                                  <span>{memberBadgeLabel}</span>
                                </span>
                              )}
                            </span>
                            <span className="font-mono tabular-nums">
                              {new Date(c.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm text-stone-700 mt-1">{c.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Right: Star Rating & Reviews */}
                <div ref={reviewSectionRef} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Buyer &amp; Resident Ratings
                    </h3>
                    <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                      {selectedListing.ratingAvg.toFixed(1)} / 5.0 ({selectedListing.ratingCount} ratings)
                    </span>
                  </div>

                  <form onSubmit={handlePostReview} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-700">Your Rating:</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setStarInput(n)}
                            className="p-0.5"
                            aria-label={`Rate ${n} stars`}
                          >
                            <Star
                              className={`w-5 h-5 ${
                                n <= starInput ? 'text-amber-500 fill-current' : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={reviewInput}
                      onChange={(e) => setReviewInput(e.target.value)}
                      rows={2}
                      placeholder="Share your impression of build quality, amenities, or tour clarity..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                    >
                      {submittingReview ? 'Saving Rating...' : 'Submit Star Rating'}
                    </button>
                  </form>

                  <div className="space-y-2.5 max-h-52 overflow-y-auto">
                    {reviews.map((rev) => (
                      <div key={rev.id} className="p-3 rounded-lg border border-slate-200 bg-white">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{rev.authorName}</span>
                          <span className="font-mono text-amber-600 tabular-nums">
                            {'★'.repeat(rev.stars)}{'☆'.repeat(5 - rev.stars)}
                          </span>
                        </div>
                        {rev.reviewText && (
                          <p className="text-xs text-slate-600 mt-1">{rev.reviewText}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Similar Apartments by the Same Construction Company Brand */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {similarByBrand.length > 0
                    ? `Similar Apartments by ${selectedListing.developerName}`
                    : 'Featured Residences Across Construction Brands'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Explore verified sister developments with full 360° video reels and builder history
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectDeveloper(selectedListing.developerId)}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
              >
                View Brand Portfolio
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {otherBrandListings.map((sim) => (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => onSelectListing(sim)}
                  className="text-left rounded-xl border border-slate-200 overflow-hidden bg-white hover:border-slate-300 transition-transform hover:-translate-y-0.5"
                >
                  <div className="relative h-40 bg-slate-200">
                    <img
                      src={sim.heroImage}
                      alt={sim.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-white text-[11px] font-mono tabular-nums">
                      360° · {formatTimecode(sim.reelDurationSeconds)}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-[11px] font-medium text-teal-700">
                      {sim.developerName} · {sim.city}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 line-clamp-1">
                      {sim.buildingName} ({sim.unitNumber})
                    </div>
                    <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(sim.price)} · {formatCurrency(sim.monthlyRent)}/mo
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {sim.beds} bd · {sim.baths} ba · {sim.soldCount} Sold · {sim.rentedCount} Rented
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
