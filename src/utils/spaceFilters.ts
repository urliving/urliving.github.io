import {
  Listing,
  ListingSpaceSpecs,
  PropertyCategory,
  PropertySubtype,
} from '../types/marketplace';

export type SpaceSpecKey = keyof ListingSpaceSpecs;

export interface SpaceFieldDef {
  key: SpaceSpecKey;
  label: string;
  shortLabel: string;
  step?: number;
  max?: number;
}

export const RESIDENTIAL_SPACE_FIELDS: SpaceFieldDef[] = [
  { key: 'livingRooms', label: 'Living Rooms', shortLabel: 'Living', step: 1, max: 6 },
  { key: 'bedrooms', label: 'Bedrooms', shortLabel: 'Bedrooms', step: 1, max: 10 },
  { key: 'guestRooms', label: 'Guest Rooms', shortLabel: 'Guest', step: 1, max: 6 },
  { key: 'studyRooms', label: 'Study Rooms', shortLabel: 'Study', step: 1, max: 5 },
  { key: 'corridors', label: 'Corridors / Foyers', shortLabel: 'Corridors', step: 1, max: 8 },
  { key: 'kidsPlayRooms', label: 'Kids Play Rooms', shortLabel: 'Kids Play', step: 1, max: 4 },
  { key: 'kitchens', label: 'Kitchens', shortLabel: 'Kitchens', step: 1, max: 4 },
  { key: 'bathrooms', label: 'Bathrooms', shortLabel: 'Baths', step: 0.5, max: 10 },
  { key: 'balconies', label: 'Balconies / Terraces', shortLabel: 'Balcony', step: 1, max: 6 },
  { key: 'utilityRooms', label: 'Utility / Maid Rooms', shortLabel: 'Utility', step: 1, max: 4 },
  { key: 'parkingBays', label: 'Parking Bays', shortLabel: 'Parking', step: 1, max: 10 },
];

export const COMMERCIAL_SPACE_FIELDS: SpaceFieldDef[] = [
  { key: 'conferenceRooms', label: 'Conference Rooms', shortLabel: 'Conference', step: 1, max: 12 },
  { key: 'meetingRooms', label: 'Meeting Rooms', shortLabel: 'Meeting', step: 1, max: 20 },
  { key: 'cabins', label: 'Executive Cabins', shortLabel: 'Cabins', step: 1, max: 30 },
  { key: 'workstations', label: 'Open Workstations', shortLabel: 'Desks', step: 5, max: 500 },
  { key: 'receptions', label: 'Reception / Lobby', shortLabel: 'Reception', step: 1, max: 6 },
  { key: 'serverRooms', label: 'Server / IT Rooms', shortLabel: 'Server', step: 1, max: 6 },
  { key: 'pantries', label: 'Pantries / Cafeteria', shortLabel: 'Pantry', step: 1, max: 8 },
  { key: 'corridors', label: 'Corridors / Circulation', shortLabel: 'Corridors', step: 1, max: 16 },
  { key: 'restrooms', label: 'Commercial Restrooms', shortLabel: 'Restrooms', step: 1, max: 24 },
  { key: 'showrooms', label: 'Showrooms / Display Bays', shortLabel: 'Showrooms', step: 1, max: 10 },
  { key: 'parkingBays', label: 'Fleet & Staff Parking', shortLabel: 'Parking', step: 2, max: 120 },
];

export interface MarketplaceFilterState {
  category: 'All' | PropertyCategory;
  dealType: 'all' | 'buy' | 'rent';
  subtype: 'All' | PropertySubtype;
  minSpaces: Partial<Record<SpaceSpecKey, number>>;
  searchQuery?: string;
  onlyDiscounts?: boolean;
}

export const DEFAULT_MARKETPLACE_FILTERS: MarketplaceFilterState = {
  category: 'All',
  dealType: 'all',
  subtype: 'All',
  minSpaces: {},
  searchQuery: '',
  onlyDiscounts: false,
};

export function getSpaceFieldsForCategory(category: 'All' | PropertyCategory): SpaceFieldDef[] {
  if (category === 'Business') return COMMERCIAL_SPACE_FIELDS;
  return RESIDENTIAL_SPACE_FIELDS;
}

export function getSubtypesForCategory(category: 'All' | PropertyCategory): PropertySubtype[] {
  if (category === 'Business') {
    return ['Office Suite', 'Commercial Building', 'Retail Hub'];
  }
  if (category === 'Residential') {
    return ['Apartment', 'Flat', 'House'];
  }
  return ['Apartment', 'Flat', 'House', 'Office Suite', 'Commercial Building', 'Retail Hub'];
}

export function getListingSpaceValue(listing: Listing, key: SpaceSpecKey): number {
  const specs = listing.spaceSpecs;
  if (specs && typeof specs[key] === 'number') {
    return specs[key] as number;
  }
  if (key === 'bedrooms') return listing.beds || 0;
  if (key === 'bathrooms' && listing.propertyCategory !== 'Business') return listing.baths || 0;
  if (key === 'restrooms' && listing.propertyCategory === 'Business') return listing.baths || 0;
  if (key === 'livingRooms' && listing.propertyCategory !== 'Business') return 1;
  if (key === 'kitchens' && listing.propertyCategory !== 'Business') return 1;
  return 0;
}

export function matchesMarketplaceFilters(
  listing: Listing,
  filters: MarketplaceFilterState
): boolean {
  const cat = listing.propertyCategory || 'Residential';
  const sub = listing.propertySubtype || 'Apartment';

  if (filters.category !== 'All' && cat !== filters.category) return false;
  if (filters.subtype !== 'All' && sub !== filters.subtype) return false;

  if (filters.dealType === 'buy' && listing.listingType === 'rent') return false;
  if (filters.dealType === 'rent' && listing.listingType === 'buy') return false;

  if (filters.onlyDiscounts && (!listing.discountPercent || listing.discountPercent <= 0)) {
    return false;
  }

  if (filters.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    const haystack = `${listing.title} ${listing.buildingName} ${listing.city} ${listing.neighborhood} ${listing.streetAddress} ${listing.developerName} ${listing.propertySubtype} ${listing.offerHeadline || ''}`.toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  for (const [k, minVal] of Object.entries(filters.minSpaces)) {
    const required = Number(minVal || 0);
    if (required > 0) {
      const actual = getListingSpaceValue(listing, k as SpaceSpecKey);
      if (actual < required) return false;
    }
  }

  return true;
}

export function countActiveSpaceFilters(minSpaces: Partial<Record<SpaceSpecKey, number>>): number {
  return Object.values(minSpaces).filter((v) => Number(v || 0) > 0).length;
}
