import React, { useState } from 'react';
import { Building2, CheckCircle2, CreditCard, Film, MapPin, Megaphone, Plus, Star, Trash2, Upload } from 'lucide-react';
import {
  IMG_GARDEN,
  IMG_LOFT,
  IMG_PENTHOUSE,
  IMG_ROOFTOP,
  IMG_TOWER_SOLSTICE,
  IMG_TOWER_VANGUARD,
} from '../data/marketplaceCatalog';
import {
  Developer,
  FacilityPin,
  Listing,
  ListingSpaceSpecs,
  PaidReelAdRecord,
  PaidReelAdTier,
  PaymentPlatform,
  PropertyCategory,
  PropertySubtype,
} from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  RESIDENTIAL_SPACE_FIELDS,
} from '../utils/spaceFilters';
import { getEffectiveDiscountedPrice, rankMarketplaceListings } from '../data/countryPurchaseRules';
import { formatCurrency } from '../services/currencyStore';
import { formatTimecode } from './Panorama360ReelPlayer';

interface DevelopersDirectoryViewProps {
  developers: Developer[];
  listings: Listing[];
  paidReelAds: PaidReelAdRecord[];
  selectedDeveloperId: string | null;
  onFilterByDeveloper: (developerId: string | null) => void;
  onWatchReel: (listing: Listing) => void;
  onPublishListing: (listing: Listing, newDeveloper?: Developer) => Promise<void>;
  onLaunchPaidReelAd: (params: {
    listing: Listing;
    adTier: PaidReelAdTier;
    durationDays: number;
    priceUsd: number;
    offerHeadline: string;
    paymentPlatform: PaymentPlatform;
    estimatedReach: number;
  }) => Promise<PaidReelAdRecord>;
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  openUploadStudioInitially?: boolean;
  onConsumeOpenUploadStudio?: () => void;
}

const PANORAMA_PRESETS = [
  { label: 'Skyline Penthouse 360° View', url: IMG_PENTHOUSE },
  { label: 'Waterfront Double Loft 360° View', url: IMG_LOFT },
  { label: 'Biophilic Sky Garden 360° View', url: IMG_GARDEN },
  { label: 'Rooftop Infinity Pool & Sky Club 360° View', url: IMG_ROOFTOP },
];

const HERO_PRESETS = [
  { label: 'Cantilevered Glass High-Rise', url: IMG_TOWER_VANGUARD },
  { label: 'Travertine Courtyard Mid-Rise', url: IMG_TOWER_SOLSTICE },
  { label: 'Penthouse Interior Hero', url: IMG_PENTHOUSE },
  { label: 'Rooftop Amenities Hero', url: IMG_ROOFTOP },
];

const AD_PACKAGES: {
  tier: PaidReelAdTier;
  days: number;
  priceUsd: number;
  reach: number;
  desc: string;
}[] = [
  {
    tier: 'Spotlight Reel Ad',
    days: 7,
    priceUsd: 199,
    reach: 18000,
    desc: 'Promoted placement in top high-selling reel feed for 7 days.',
  },
  {
    tier: 'Featured Map & Feed Boost',
    days: 30,
    priceUsd: 499,
    reach: 65000,
    desc: 'Priority ranking across Search Hero, Split Map pins & 360° feed for 30 days.',
  },
  {
    tier: 'Global Campaign Takeover',
    days: 30,
    priceUsd: 1299,
    reach: 240000,
    desc: 'Multi-country spotlight across 135+ languages + WhatsApp/Email club broadcast.',
  },
];

const AD_PAYMENT_METHODS: PaymentPlatform[] = [
  'Stripe',
  'Wire / ACH',
  'Wise',
  'PayPal',
  'Revolut',
  'Apple Pay',
  'USDC Escrow',
];

export const DevelopersDirectoryView: React.FC<DevelopersDirectoryViewProps> = ({
  developers,
  listings,
  paidReelAds,
  selectedDeveloperId,
  onFilterByDeveloper,
  onWatchReel,
  onPublishListing,
  onLaunchPaidReelAd,
  isAuthenticated,
  onRequestSignIn,
  openUploadStudioInitially,
  onConsumeOpenUploadStudio,
}) => {
  const [showStudio, setShowStudio] = useState(Boolean(openUploadStudioInitially));
  const [showAdCheckout, setShowAdCheckout] = useState(false);

  // Paid 360° Reel Ad Checkout State
  const [adListingId, setAdListingId] = useState<string>(listings[0]?.id || '');
  const [adTier, setAdTier] = useState<PaidReelAdTier>('Featured Map & Feed Boost');
  const [adHeadline, setAdHeadline] = useState('Featured Builder Showcase · Instant Online Booking');
  const [adPayMethod, setAdPayMethod] = useState<PaymentPlatform>('Stripe');
  const [adBusy, setAdBusy] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (openUploadStudioInitially) {
      setShowStudio(true);
      onConsumeOpenUploadStudio?.();
    }
  }, [openUploadStudioInitially, onConsumeOpenUploadStudio]);

  // Publish form state
  const [developerChoice, setDeveloperChoice] = useState(developers[0]?.id || 'new');
  const [newBrandName, setNewBrandName] = useState('');
  const [newHqCity, setNewHqCity] = useState('Austin, TX');
  const [title, setTitle] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [unitNumber, setUnitNumber] = useState('12A');
  const [propertyCategory, setPropertyCategory] = useState<PropertyCategory>('Residential');
  const [propertySubtype, setPropertySubtype] = useState<PropertySubtype>('Apartment');
  const [listingType, setListingType] = useState<'buy' | 'rent' | 'both'>('both');
  const [price, setPrice] = useState(1150000);
  const [monthlyRent, setMonthlyRent] = useState(4600);
  const [beds, setBeds] = useState(2);
  const [baths, setBaths] = useState(2);
  const [sqft, setSqft] = useState(1620);
  const [spaceSpecs, setSpaceSpecs] = useState<ListingSpaceSpecs>({
    livingRooms: 1,
    bedrooms: 2,
    guestRooms: 1,
    studyRooms: 1,
    corridors: 1,
    kidsPlayRooms: 0,
    kitchens: 1,
    bathrooms: 2,
    balconies: 1,
    utilityRooms: 1,
    parkingBays: 1,
  });
  const [city, setCity] = useState('Austin');
  const [streetAddress, setStreetAddress] = useState('500 W 2nd St, Austin, TX 78701');
  const [lat, setLat] = useState(30.2666);
  const [lng, setLng] = useState(-97.7495);
  const [heroImage, setHeroImage] = useState(HERO_PRESETS[0].url);
  const [panoramaImage, setPanoramaImage] = useState(PANORAMA_PRESETS[0].url);
  const [reelMinutes, setReelMinutes] = useState(8);
  const [reelVideoUrl, setReelVideoUrl] = useState('');
  const [reelDescription, setReelDescription] = useState(
    'Complete 360-degree interactive walkthrough showcasing structural finishes, acoustic glazing, and zoom-ready resident spaces.'
  );
  const [facilities, setFacilities] = useState<FacilityPin[]>([
    {
      pinNumber: 1,
      title: 'Acoustic Triple-Pane Living Exposure',
      description: 'STC-52 floor-to-ceiling thermal glass overlooking downtown.',
      category: 'Residence',
      yaw: 45,
      pitch: 2,
      timestampSec: 45,
    },
    {
      pinNumber: 2,
      title: 'Rooftop Infinity Pool & Sky Deck',
      description: 'Heated rooftop pool, cold plunge, and reservable private cabanas.',
      category: 'Wellness',
      yaw: 210,
      pitch: -4,
      timestampSec: 195,
    },
  ]);

  const [newPinTitle, setNewPinTitle] = useState('');
  const [newPinDesc, setNewPinDesc] = useState('');
  const [newPinCategory, setNewPinCategory] = useState<FacilityPin['category']>('Smart Home');
  const [newPinYaw, setNewPinYaw] = useState(130);
  const [newPinTimeSec, setNewPinTimeSec] = useState(120);

  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  const handleAddPin = () => {
    if (!newPinTitle.trim() || facilities.length >= 15) return;
    const nextNum = facilities.length + 1;
    setFacilities((prev) => [
      ...prev,
      {
        pinNumber: nextNum,
        title: newPinTitle.trim(),
        description: newPinDesc.trim() || 'Included resident accommodation facility.',
        category: newPinCategory,
        yaw: ((newPinYaw % 360) + 360) % 360,
        pitch: 0,
        timestampSec: Math.min(reelMinutes * 60, Math.max(5, newPinTimeSec)),
      },
    ]);
    setNewPinTitle('');
    setNewPinDesc('');
  };

  const handleVideoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const videoEl = document.createElement('video');
    const objectUrl = URL.createObjectURL(file);
    videoEl.preload = 'metadata';
    videoEl.onloadedmetadata = () => {
      const dur = Math.round(videoEl.duration || 480);
      if (dur >= 300 && dur <= 900) {
        setReelMinutes(Math.round(dur / 60));
        setPublishFeedback(`Loaded "${file.name}" (${formatTimecode(dur)} — within 5–15 min spec).`);
      } else {
        setPublishFeedback(
          `Uploaded "${file.name}" metadata (${formatTimecode(dur)}). Platform reels enforce 5 to 15 min duration — calibrated to ${reelMinutes} min.`
        );
      }
      URL.revokeObjectURL(objectUrl);
    };
    videoEl.src = objectUrl;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    const clampedMinutes = Math.min(15, Math.max(5, Number(reelMinutes)));
    const durationSec = clampedMinutes * 60;

    let devObj: Developer | undefined;
    let devId = developerChoice;
    let devName = developers.find((d) => d.id === developerChoice)?.brandName || 'Custom Builders';

    if (developerChoice === 'new') {
      if (!newBrandName.trim()) {
        setPublishFeedback('Please enter a construction company brand name.');
        return;
      }
      devId = `dev-${Date.now()}`;
      devName = newBrandName.trim();
      devObj = {
        id: devId,
        brandName: devName,
        tagline: 'Verified apartment construction company on living.com.',
        hqCity: newHqCity.trim() || city,
        foundedYear: 2020,
        verifiedLicense: `LIC-${Date.now().toString().slice(-6)}`,
        totalSold: 0,
        totalRented: 0,
        rating: 5,
        completedProjects: 1,
        ownerId: 'pending',
        isActive: true,
      };
    }

    const newListing: Listing = {
      id: `lst-${Date.now()}`,
      developerId: devId,
      developerName: devName,
      ownerId: 'pending',
      title: title.trim() || `${buildingName || 'Sky Residence'} ${unitNumber}`,
      buildingName: buildingName.trim() || 'Sky Residence Tower',
      unitNumber: unitNumber.trim() || '12A',
      propertyCategory,
      propertySubtype,
      listingType,
      status: listingType === 'rent' ? 'For Rent' : 'For Sale',
      price: Number(price),
      monthlyRent: Number(monthlyRent),
      zestimate: Math.round(Number(price) * 1.02),
      rentZestimate: Math.round(Number(monthlyRent) * 1.02),
      hoaMonthly: 720,
      beds: Number(beds),
      baths: Number(baths),
      sqft: Number(sqft),
      floor: 12,
      totalFloors: 28,
      yearBuilt: 2026,
      city: city.trim(),
      neighborhood: city.trim(),
      streetAddress: streetAddress.trim(),
      lat: Number(lat),
      lng: Number(lng),
      heroImage,
      panoramaImage,
      reelDurationSeconds: durationSec,
      ...(reelVideoUrl.trim() ? { reelVideoUrl: reelVideoUrl.trim() } : {}),
      reelDescription: `${reelDescription.trim()} Pinned facilities: ${facilities
        .map((f) => `#${f.pinNumber} ${f.title}`)
        .join(', ')}.`,
      facilities,
      soldCount: 0,
      rentedCount: 0,
      pastHistory: [],
      likesCount: 0,
      commentsCount: 0,
      ratingAvg: 5,
      ratingCount: 1,
      isPublished: true,
      companyAgentName: `${devName} Direct Desk`,
      freelanceBrokerName: 'Marcus Sterling (Independent Certified Broker)',
      spaceSpecs: {
        ...spaceSpecs,
        ...(propertyCategory === 'Residential'
          ? { bedrooms: Number(beds), bathrooms: Number(baths) }
          : { restrooms: Number(baths) }),
      },
    };

    setPublishing(true);
    setPublishFeedback(null);
    try {
      await onPublishListing(newListing, devObj);
      setPublishFeedback('Listing & 360° Interactive View published live!');
      setShowStudio(false);
    } catch (err) {
      setPublishFeedback(err instanceof Error ? err.message : 'Failed to publish listing.');
    } finally {
      setPublishing(false);
    }
  };

  const visibleListings = rankMarketplaceListings(
    selectedDeveloperId
      ? listings.filter((l) => l.developerId === selectedDeveloperId)
      : listings
  );

  const selectedAdPackage = AD_PACKAGES.find((p) => p.tier === adTier) || AD_PACKAGES[1];

  const handlePayReelAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    const targetListing = listings.find((l) => l.id === adListingId) || listings[0];
    if (!targetListing) return;

    setAdBusy(true);
    setAdNotice(null);
    try {
      const created = await onLaunchPaidReelAd({
        listing: targetListing,
        adTier: selectedAdPackage.tier,
        durationDays: selectedAdPackage.days,
        priceUsd: selectedAdPackage.priceUsd,
        offerHeadline: adHeadline.trim() || 'Featured 360° Builder Showcase',
        paymentPlatform: adPayMethod,
        estimatedReach: selectedAdPackage.reach,
      });
      setAdNotice(
        `Paid 360° Reel Ad Live! Receipt ${created.referenceCode} via ${created.paymentPlatform} (${formatCurrency(created.priceUsd)}). Listing boosted in global marketplace ranking.`
      );
      setShowAdCheckout(false);
    } finally {
      setAdBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Studio / Paid Reel Ad Toggles */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">
            Construction Companies, 360° Upload Studio &amp; Paid Reel Ads
          </h1>
          <p className="text-sm text-slate-600">
            Publish 5–15 min 360° property reels, boost listings via online ad payments, and rank in priority discovery slots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAdCheckout((v) => !v)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap min-h-[44px]"
          >
            <Megaphone className="w-4 h-4 text-teal-400" />
            <span>{showAdCheckout ? 'Close Reel Ad Checkout' : 'Launch Paid 360° Reel Ad'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowStudio((s) => !s)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap min-h-[44px]"
          >
            <Upload className="w-4 h-4" />
            <span>{showStudio ? 'Close 360° Upload Studio' : 'Upload 360° Reel & Property'}</span>
          </button>
        </div>
      </div>

      {/* Paid 360° Reel Advertisements Checkout & Active Campaigns */}
      {(showAdCheckout || adNotice || paidReelAds.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-teal-700" />
                <span>Paid 360° Reel Advertisements (Pay Online to Boost Listing)</span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Sponsored 360° reel ads automatically elevate properties behind discount offers &amp; high-selling showcases.
              </p>
            </div>
            <span className="text-xs font-mono text-teal-700 tabular-nums">
              {paidReelAds.length} Active Paid Campaigns
            </span>
          </div>

          {adNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{adNotice}</span>
            </div>
          )}

          {showAdCheckout && (
            <form onSubmit={handlePayReelAd} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Property 360° Reel to Promote
                  </label>
                  <select
                    value={adListingId}
                    onChange={(e) => setAdListingId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {listings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.buildingName} ({l.unitNumber}) — {l.developerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Promotional Ad Headline
                  </label>
                  <input
                    type="text"
                    required
                    value={adHeadline}
                    onChange={(e) => setAdHeadline(e.target.value)}
                    placeholder="e.g. Limited Builder Financing Offer · Tour 360° Inside"
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {AD_PACKAGES.map((pkg) => (
                  <button
                    key={pkg.tier}
                    type="button"
                    onClick={() => setAdTier(pkg.tier)}
                    className={`p-4 rounded-xl border-2 text-left transition-colors ${
                      adTier === pkg.tier
                        ? 'border-teal-700 bg-teal-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{pkg.tier}</span>
                      <span className="font-mono font-bold text-teal-700 tabular-nums">
                        {formatCurrency(pkg.priceUsd)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                      {pkg.days} Days · ~{pkg.reach.toLocaleString()} Estimated Views
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{pkg.desc}</p>
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Online Payment Rail
                  </label>
                  <select
                    value={adPayMethod}
                    onChange={(e) => setAdPayMethod(e.target.value as PaymentPlatform)}
                    className="w-full sm:max-w-xs px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {AD_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={adBusy}
                  className="px-6 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 min-h-[46px]"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {adBusy
                      ? 'Processing Ad Payment...'
                      : `Pay ${formatCurrency(selectedAdPackage.priceUsd)} & Launch 360° Reel Ad`}
                  </span>
                </button>
              </div>
            </form>
          )}

          {paidReelAds.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {paidReelAds.map((ad) => (
                <div key={ad.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-teal-700">{ad.adTier}</span>
                    <span className="font-mono text-emerald-700 font-semibold">{ad.status}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">{ad.listingTitle}</div>
                  <div className="text-xs text-slate-600">{ad.offerHeadline}</div>
                  <div className="text-[11px] font-mono text-slate-500 pt-1 tabular-nums">
                    {formatCurrency(ad.priceUsd)} via {ad.paymentPlatform} · {ad.referenceCode}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Developer 360 Reel Upload Studio */}
      {showStudio && (
        <form
          onSubmit={handlePublish}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Builder 360° Reel &amp; Facility Pin Studio
              </h2>
              <p className="text-xs text-slate-500">
                Mandatory 360° reel length: minimum 5 minutes, maximum 15 minutes. Pin every accommodation facility with title, number, and description.
              </p>
            </div>
            <span className="text-xs font-mono text-teal-700 tabular-nums">
              Spec: 05:00 – 15:00 · Max 15 Facility Pins
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Construction Company Brand
              </label>
              <select
                value={developerChoice}
                onChange={(e) => setDeveloperChoice(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {developers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.brandName}
                  </option>
                ))}
                <option value="new">+ Register New Construction Company</option>
              </select>
            </div>

            {developerChoice === 'new' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Brand Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="e.g. Titanium Heights Builders"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    HQ City
                  </label>
                  <input
                    type="text"
                    value={newHqCity}
                    onChange={(e) => setNewHqCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Apartment Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Skyglass Residence 24C"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Building Name
              </label>
              <input
                type="text"
                required
                value={buildingName}
                onChange={(e) => setBuildingName(e.target.value)}
                placeholder="e.g. The Lumina Tower"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unit &amp; Availability
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={unitNumber}
                  onChange={(e) => setUnitNumber(e.target.value)}
                  className="w-24 px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
                <select
                  value={listingType}
                  onChange={(e) => setListingType(e.target.value as 'buy' | 'rent' | 'both')}
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="both">Buy &amp; Rent</option>
                  <option value="buy">For Sale Only</option>
                  <option value="rent">For Rent Only</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Property Purpose Category
              </label>
              <select
                value={propertyCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as PropertyCategory;
                  setPropertyCategory(nextCat);
                  setPropertySubtype(nextCat === 'Business' ? 'Office Suite' : 'Apartment');
                  setSpaceSpecs(
                    nextCat === 'Business'
                      ? {
                          conferenceRooms: 1,
                          meetingRooms: 2,
                          cabins: 4,
                          workstations: 24,
                          receptions: 1,
                          serverRooms: 1,
                          pantries: 1,
                          corridors: 2,
                          restrooms: 3,
                          showrooms: 0,
                          parkingBays: 8,
                        }
                      : {
                          livingRooms: 1,
                          bedrooms: Number(beds),
                          guestRooms: 1,
                          studyRooms: 1,
                          corridors: 1,
                          kidsPlayRooms: 0,
                          kitchens: 1,
                          bathrooms: Number(baths),
                          balconies: 1,
                          utilityRooms: 1,
                          parkingBays: 1,
                        }
                  );
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Residential">Residential Purpose (Apartments, Flats, Houses)</option>
                <option value="Business">Business Purpose (Commercial, Offices, Retail)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Building / Property Type
              </label>
              <select
                value={propertySubtype}
                onChange={(e) => setPropertySubtype(e.target.value as PropertySubtype)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {propertyCategory === 'Residential' ? (
                  <>
                    <option value="Apartment">Apartment</option>
                    <option value="Flat">Flat</option>
                    <option value="House">House / Villa</option>
                  </>
                ) : (
                  <>
                    <option value="Office Suite">Office Suite</option>
                    <option value="Commercial Building">Commercial Building</option>
                    <option value="Retail Hub">Retail / Showroom Hub</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Price ($)</label>
              <input
                type="number"
                min={50000}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Rent ($)</label>
              <input
                type="number"
                min={500}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Beds</label>
              <input
                type="number"
                min={0}
                max={10}
                value={beds}
                onChange={(e) => setBeds(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Baths</label>
              <input
                type="number"
                step={0.5}
                min={1}
                max={10}
                value={baths}
                onChange={(e) => setBaths(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sq Ft</label>
              <input
                type="number"
                min={200}
                value={sqft}
                onChange={(e) => setSqft(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Category-Tailored Room & Space Allocation */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-900">
                {propertyCategory === 'Business'
                  ? 'Commercial Space Inventory (Conference, Meeting, Cabins, Server, Pantry...)'
                  : 'Residential Room Inventory (Living, Guest, Study, Corridors, Kids Play, Kitchen...)'}
              </div>
              <span className="text-[11px] text-slate-500">
                Enables customer room-count filtering &amp; customization
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {(propertyCategory === 'Business'
                ? COMMERCIAL_SPACE_FIELDS
                : RESIDENTIAL_SPACE_FIELDS
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1 truncate">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={field.step || 1}
                    max={field.max || 100}
                    value={Number(spaceSpecs[field.key] ?? 0)}
                    onChange={(e) =>
                      setSpaceSpecs((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Street Address</label>
              <input
                type="text"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lat</label>
                <input
                  type="number"
                  step="0.0001"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lng</label>
                <input
                  type="number"
                  step="0.0001"
                  value={lng}
                  onChange={(e) => setLng(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>
          </div>

          {/* 360 Reel Media & Duration (5-15 min) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  360° Reel Duration (5 to 15 mins)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={5}
                    max={15}
                    value={reelMinutes}
                    onChange={(e) => setReelMinutes(Number(e.target.value))}
                    className="flex-1 accent-teal-700"
                  />
                  <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums w-16 text-right">
                    {reelMinutes}:00
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  360° View Environment Preset
                </label>
                <select
                  value={panoramaImage}
                  onChange={(e) => setPanoramaImage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {PANORAMA_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Building Exterior Thumbnail
                </label>
                <select
                  value={heroImage}
                  onChange={(e) => setHeroImage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {HERO_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Upload 360° Video File (MP4/WebM) or Paste Stream URL
                </label>
                <div className="flex gap-2">
                  <label className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer flex items-center gap-1.5 whitespace-nowrap">
                    <Film className="w-3.5 h-3.5" />
                    <span>Select Video</span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleVideoFileSelected}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    value={reelVideoUrl}
                    onChange={(e) => setReelVideoUrl(e.target.value)}
                    placeholder="Optional HTTPS 360° MP4 URL"
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Video Description Section
                </label>
                <input
                  type="text"
                  value={reelDescription}
                  onChange={(e) => setReelDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          {/* Numbered Accommodation Facility Pin Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Pinned Accommodation Facilities ({facilities.length}/15)
              </h3>
              <span className="text-xs text-slate-500">
                Each pin gets a # number, 360° yaw coordinate, timestamp jump, and description
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input
                type="text"
                value={newPinTitle}
                onChange={(e) => setNewPinTitle(e.target.value)}
                placeholder="Facility title (e.g. EV Charging Vault)"
                className="sm:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={newPinDesc}
                onChange={(e) => setNewPinDesc(e.target.value)}
                placeholder="Facility description..."
                className="sm:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <div className="flex gap-1.5">
                <select
                  value={newPinCategory}
                  onChange={(e) => setNewPinCategory(e.target.value as FacilityPin['category'])}
                  className="flex-1 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Residence">Residence</option>
                  <option value="Wellness">Wellness</option>
                  <option value="Smart Home">Smart Home</option>
                  <option value="Mobility">Mobility</option>
                  <option value="Social">Social</option>
                  <option value="Security">Security</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddPin}
                  className="px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pin</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-600">
                <span>Next Pin 360° Yaw:</span>
                <input
                  type="number"
                  min={0}
                  max={359}
                  value={newPinYaw}
                  onChange={(e) => setNewPinYaw(Number(e.target.value))}
                  className="w-20 px-2 py-1 border border-slate-200 rounded font-mono"
                />
                <span>°</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <span>Jump Timestamp (sec):</span>
                <input
                  type="number"
                  min={0}
                  max={reelMinutes * 60}
                  value={newPinTimeSec}
                  onChange={(e) => setNewPinTimeSec(Number(e.target.value))}
                  className="w-20 px-2 py-1 border border-slate-200 rounded font-mono"
                />
                <span>s</span>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {facilities.map((pin) => (
                <div key={pin.pinNumber} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-bold text-slate-900">#{pin.pinNumber}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{pin.title}</div>
                      <div className="text-slate-500 truncate">
                        {pin.category} · {pin.yaw}° · {formatTimecode(pin.timestampSec)} — {pin.description}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFacilities((prev) =>
                        prev
                          .filter((f) => f.pinNumber !== pin.pinNumber)
                          .map((f, idx) => ({ ...f, pinNumber: idx + 1 }))
                      )
                    }
                    className="text-slate-400 hover:text-rose-600 p-1"
                    aria-label={`Remove pin ${pin.pinNumber}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {publishFeedback && (
            <div className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
              {publishFeedback}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowStudio(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing}
              className="px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {publishing ? 'Publishing to Marketplace...' : 'Publish Apartment & 360° Reel'}
            </button>
          </div>
        </form>
      )}

      {/* Construction Companies Brand Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {developers.map((dev) => {
          const isSelected = selectedDeveloperId === dev.id;
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => onFilterByDeveloper(isSelected ? null : dev.id)}
              className={`text-left p-5 rounded-xl border transition-colors ${
                isSelected
                  ? 'bg-teal-50/60 border-teal-700'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-base font-semibold text-slate-900">{dev.brandName}</h3>
                      <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                    </div>
                    <div className="text-xs text-slate-500">
                      {dev.hqCity} · Est. {dev.foundedYear} · Lic {dev.verifiedLicense}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono font-semibold text-amber-600 flex items-center gap-1 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {dev.rating.toFixed(1)}
                </span>
              </div>

              <p className="text-xs text-slate-600 mt-3 leading-relaxed">{dev.tagline}</p>

              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Sold</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">{dev.totalSold}</div>
                </div>
                <div>
                  <div className="text-slate-500">Rented</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">{dev.totalRented}</div>
                </div>
                <div>
                  <div className="text-slate-500">Towers</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">{dev.completedProjects}</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filtered Developments List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {selectedDeveloperId
              ? `Apartments by ${developers.find((d) => d.id === selectedDeveloperId)?.brandName}`
              : 'All Verified Builder Listings'}
          </h2>
          {selectedDeveloperId && (
            <button
              type="button"
              onClick={() => onFilterByDeveloper(null)}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Show All Construction Companies
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleListings.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="relative h-48 bg-slate-200">
                <img
                  src={item.heroImage}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono tabular-nums">
                  360° · {formatTimecode(item.reelDurationSeconds)}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-teal-700">
                    {item.developerName} · {item.propertyCategory || 'Residential'} ({item.propertySubtype || 'Apartment'}) · {item.status}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 line-clamp-1">
                    {item.buildingName} · {item.unitNumber}
                  </h3>
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.streetAddress}</span>
                  </div>
                  <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums pt-1 flex items-baseline gap-1.5">
                    <span>{formatCurrency(getEffectiveDiscountedPrice(item))}</span>
                    {(item.discountPercent || 0) > 0 && (
                      <span className="text-xs text-slate-400 line-through">
                        {formatCurrency(item.price)}
                      </span>
                    )}
                    <span className="text-xs text-slate-600">· {formatCurrency(item.monthlyRent)}/mo</span>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    {item.beds} bd · {item.baths} ba · {item.sqft.toLocaleString()} sq ft · {item.soldCount} Sold · {item.rentedCount} Rented
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onWatchReel(item)}
                  className="w-full py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Open 360° Video Reel ({item.facilities.length} Pins)
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
