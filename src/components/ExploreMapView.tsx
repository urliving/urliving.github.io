import React, { useCallback, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  MapCameraChangedEvent,
  MapCameraProps,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Calendar, Eye, Filter, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { Developer, Listing } from '../types/marketplace';
import { MarketplaceFilterState, matchesMarketplaceFilters } from '../utils/spaceFilters';
import { getEffectiveDiscountedPrice, rankMarketplaceListings } from '../data/countryPurchaseRules';
import { formatCompactCurrency, formatCurrency } from './ReelsFeedView';
import { formatTimecode } from './Panorama360ReelPlayer';
import { SpaceSpecsFilterBar } from './SpaceSpecsFilterBar';

interface ExploreMapViewProps {
  listings: Listing[];
  developers: Developer[];
  selectedListing: Listing;
  filters: MarketplaceFilterState;
  onChangeFilters: (next: MarketplaceFilterState) => void;
  onOpenGuidedFinder: () => void;
  onSelectListing: (listing: Listing) => void;
  onWatch360Reel: (listing: Listing) => void;
  onBookSiteVisit: (listing: Listing) => void;
  onCustomizeListing: (listing: Listing) => void;
}

interface PropertyMarkerProps {
  listing: Listing;
  isSelected: boolean;
  onSelect: (listing: Listing) => void;
  onWatchReel: (listing: Listing) => void;
  onBookVisit: (listing: Listing) => void;
}

const PropertyMarkerWithInfo: React.FC<PropertyMarkerProps> = ({
  listing,
  isSelected,
  onSelect,
  onWatchReel,
  onBookVisit,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(false);

  const effPrice = getEffectiveDiscountedPrice(listing);
  const labelPrice =
    listing.listingType === 'rent'
      ? `${formatCurrency(listing.monthlyRent)}/mo`
      : formatCompactCurrency(effPrice);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: listing.lat, lng: listing.lng }}
        onClick={() => {
          onSelect(listing);
          setInfoOpen(true);
        }}
        title={`${listing.buildingName} — ${labelPrice}`}
      >
        <div
          className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold shadow-md border transition-transform tabular-nums cursor-pointer ${
            isSelected
              ? 'bg-teal-700 text-white border-white scale-110'
              : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-900 hover:text-white'
          }`}
        >
          {labelPrice}
        </div>
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={280}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 space-y-2 text-slate-900">
            <img
              src={listing.heroImage}
              alt={listing.title}
              referrerPolicy="no-referrer"
              className="w-full h-28 object-cover rounded-md"
            />
            <div>
              <div className="text-[11px] font-medium text-teal-700">{listing.developerName}</div>
              <div className="text-sm font-semibold leading-snug">{listing.buildingName} · {listing.unitNumber}</div>
              <div className="text-xs text-slate-500 mt-0.5">{listing.streetAddress}</div>
              <div className="text-xs font-mono font-semibold mt-1 tabular-nums">
                {formatCurrency(listing.price)} · {formatCurrency(listing.monthlyRent)}/mo
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => onWatchReel(listing)}
                className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded hover:bg-teal-800"
              >
                Watch 360° Reel
              </button>
              <button
                type="button"
                onClick={() => onBookVisit(listing)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 rounded hover:bg-slate-200"
              >
                Book Visit
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const ExploreMapView: React.FC<ExploreMapViewProps> = ({
  listings,
  developers,
  selectedListing,
  filters,
  onChangeFilters,
  onOpenGuidedFinder,
  onSelectListing,
  onWatch360Reel,
  onBookSiteVisit,
  onCustomizeListing,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [searchTerm, setSearchTerm] = useState('');
  const [devFilter, setDevFilter] = useState<string>('all');

  const [cameraProps, setCameraProps] = useState<MapCameraProps>({
    center: { lat: selectedListing.lat, lng: selectedListing.lng },
    zoom: 12,
  });

  const handleCameraChange = useCallback((ev: MapCameraChangedEvent) => {
    setCameraProps(ev.detail);
  }, []);

  const filtered = useMemo(() => {
    const matched = listings.filter((item) => {
      if (!matchesMarketplaceFilters(item, filters)) return false;
      if (devFilter !== 'all' && item.developerId !== devFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${item.title} ${item.buildingName} ${item.city} ${item.neighborhood} ${item.developerName} ${item.propertySubtype || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return rankMarketplaceListings(matched);
  }, [listings, filters, devFilter, searchTerm]);

  const handleCardClick = (item: Listing) => {
    onSelectListing(item);
    setCameraProps({ center: { lat: item.lat, lng: item.lng }, zoom: 13 });
  };

  return (
    <div className="space-y-4">
      {/* Shared Residential / Commercial & Room / Space Filter Bar */}
      <SpaceSpecsFilterBar
        filters={filters}
        onChangeFilters={onChangeFilters}
        totalMatchingCount={filtered.length}
        onOpenGuidedFinder={onOpenGuidedFinder}
      />

      {/* Search & Construction Brand Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search city, neighborhood, building, or construction company..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
        </div>

        <select
          value={devFilter}
          onChange={(e) => setDevFilter(e.target.value)}
          aria-label="Filter by construction company"
          className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="all">All Construction Brands</option>
          {developers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.brandName}
            </option>
          ))}
        </select>

        <div className="text-xs font-mono text-slate-500 tabular-nums ml-auto flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5" />
          <span>{filtered.length} properties</span>
        </div>
      </div>

      {/* Split Map + Property Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Google Map Viewport (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {apiKey ? (
            <div className="w-full h-[500px] lg:h-[620px]">
              <APIProvider
                apiKey={apiKey}
                libraries={['marker']}
                language="en"
                region="US"
              >
                <GoogleMap
                  {...cameraProps}
                  mapId="DEMO_MAP_ID"
                  onCameraChanged={handleCameraChange}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  {filtered.map((item) => (
                    <PropertyMarkerWithInfo
                      key={item.id}
                      listing={item}
                      isSelected={item.id === selectedListing.id}
                      onSelect={handleCardClick}
                      onWatchReel={onWatch360Reel}
                      onBookVisit={onBookSiteVisit}
                    />
                  ))}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="h-[500px] lg:h-[620px] flex flex-col items-center justify-center p-8 text-center bg-slate-100 space-y-3">
              <MapPin className="w-8 h-8 text-teal-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Google Maps API Key Pending Configuration
              </h3>
              <p className="text-sm text-slate-600 max-w-md">
                All property coordinates are active in the sidebar. Restart the server or set VITE_GOOGLE_MAPS_API_KEY to render interactive map tiles.
              </p>
            </div>
          )}
        </div>

        {/* Right: Synchronized Zillow Listings Grid (5 cols) */}
        <div className="lg:col-span-5 space-y-3 lg:max-h-[620px] lg:overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">No properties match these filters</p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setDevFilter('all');
                  onChangeFilters({
                    category: 'All',
                    dealType: 'all',
                    subtype: 'All',
                    minSpaces: {},
                  });
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = item.id === selectedListing.id;
              return (
                <div
                  key={item.id}
                  onClick={() => handleCardClick(item)}
                  className={`cursor-pointer rounded-xl border bg-white p-4 transition-colors ${
                    isSelected ? 'border-teal-700 bg-teal-50/40' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex gap-4">
                    <div className="relative w-32 h-24 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                      <img
                        src={item.heroImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono tabular-nums">
                        360° · {formatTimecode(item.reelDurationSeconds)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-medium text-teal-700 truncate">
                        {(item.discountPercent || 0) > 0
                          ? `${item.discountPercent}% Offer · `
                          : item.isPromotedAd
                          ? 'Sponsored Ad · '
                          : ''}
                        {item.developerName} · {item.propertySubtype || 'Apartment'} · {item.status}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.buildingName} · {item.unitNumber}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{item.streetAddress}</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums pt-0.5 flex items-baseline gap-1.5">
                        <span>{formatCurrency(getEffectiveDiscountedPrice(item))}</span>
                        {(item.discountPercent || 0) > 0 && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatCurrency(item.price)}
                          </span>
                        )}
                        <span className="text-xs text-slate-600">· {formatCurrency(item.monthlyRent)}/mo</span>
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums">
                        {item.beds} bd · {item.baths} ba · {item.sqft.toLocaleString()} sq ft · {item.soldCount} Sold
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 mt-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCustomizeListing(item);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Customize</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onBookSiteVisit(item);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Visit</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onWatch360Reel(item);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Watch 360° Reel</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
