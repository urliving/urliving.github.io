export type UserRole = 'buyer' | 'renter' | 'developer' | 'broker';

export type ListingType = 'buy' | 'rent' | 'both';
export type ListingStatus = 'For Sale' | 'For Rent' | 'Under Contract' | 'Sold' | 'Leased';
export type PropertyCategory = 'Residential' | 'Business';
export type PropertySubtype =
  | 'Apartment'
  | 'Flat'
  | 'House'
  | 'Office Suite'
  | 'Commercial Building'
  | 'Retail Hub';

export interface ListingSpaceSpecs {
  // Residential tailored rooms
  livingRooms?: number;
  bedrooms?: number;
  guestRooms?: number;
  studyRooms?: number;
  corridors?: number;
  kidsPlayRooms?: number;
  kitchens?: number;
  bathrooms?: number;
  balconies?: number;
  utilityRooms?: number;
  // Commercial / Business tailored spaces
  conferenceRooms?: number;
  meetingRooms?: number;
  cabins?: number;
  workstations?: number;
  receptions?: number;
  serverRooms?: number;
  pantries?: number;
  restrooms?: number;
  showrooms?: number;
  // Shared
  parkingBays?: number;
}

export interface FacilityPin {
  pinNumber: number;
  title: string;
  description: string;
  category: 'Wellness' | 'Smart Home' | 'Mobility' | 'Social' | 'Security' | 'Residence';
  yaw: number; // 0 to 360 degrees
  pitch: number; // -30 to +30 degrees
  timestampSec: number; // Jump timestamp inside 5-15 min reel
}

export interface PastHistoryItem {
  date: string;
  eventType: 'Sold' | 'Rented';
  unit: string;
  priceOrRent: number;
  sqft: number;
}

export interface Developer {
  id: string;
  brandName: string;
  tagline: string;
  hqCity: string;
  foundedYear: number;
  verifiedLicense: string;
  totalSold: number;
  totalRented: number;
  rating: number;
  completedProjects: number;
  ownerId: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Listing {
  id: string;
  developerId: string;
  developerName: string;
  ownerId: string;
  title: string;
  buildingName: string;
  unitNumber: string;
  propertyCategory: PropertyCategory;
  propertySubtype: PropertySubtype;
  listingType: ListingType;
  status: ListingStatus;
  price: number;
  monthlyRent: number;
  zestimate: number;
  rentZestimate: number;
  hoaMonthly: number;
  beds: number;
  baths: number;
  sqft: number;
  floor: number;
  totalFloors: number;
  yearBuilt: number;
  city: string;
  neighborhood: string;
  streetAddress: string;
  lat: number;
  lng: number;
  heroImage: string;
  panoramaImage: string;
  reelDurationSeconds: number; // Strictly 300..900 (5-15 mins)
  reelVideoUrl?: string;
  reelDescription: string;
  facilities: FacilityPin[];
  soldCount: number;
  rentedCount: number;
  pastHistory: PastHistoryItem[];
  likesCount: number;
  commentsCount: number;
  ratingAvg: number;
  ratingCount: number;
  isPublished: boolean;
  companyAgentName?: string;
  freelanceBrokerName?: string;
  spaceSpecs?: ListingSpaceSpecs;
  discountPercent?: number;
  offerHeadline?: string;
  isPromotedAd?: boolean;
  adTier?: PaidReelAdTier;
  walkScore?: number;
  transitScore?: number;
  schoolRating?: number;
}

export const GLOBAL_FIXED_BROKER_FEE_RATE = 0.015; // 1.5% globally fixed human broker bargain fee

export type PurchasePlanType = 'Full Payment' | 'Installment' | 'Loan';
export type PaidReelAdTier = 'Spotlight Reel Ad' | 'Featured Map & Feed Boost' | 'Global Campaign Takeover';

export interface ReelComment {
  id: string;
  userId: string;
  authorName: string;
  listingId: string;
  text: string;
  createdAt: string;
}

export interface ReelReview {
  id: string;
  userId: string;
  authorName: string;
  listingId: string;
  stars: number;
  reviewText?: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentPlatform =
  | 'Stripe'
  | 'Wire / ACH'
  | 'Wise'
  | 'PayPal'
  | 'Revolut'
  | 'Apple Pay'
  | 'USDC Escrow';

export type PaymentStage =
  | 'Earnest Deposit'
  | 'Down Payment'
  | 'Security Deposit + 1st Month'
  | 'Closing Settlement'
  | 'Monthly Rent'
  | 'Installment Milestone'
  | 'Broker Fixed Fee Settlement'
  | 'Reel Ad Placement';

export type FinancingMode = 'Cash' | 'Mortgage' | 'Developer Installment' | 'Monthly Lease';

export type TransactionStatus =
  | 'Initiated'
  | 'Escrow Locked'
  | 'Underwriting'
  | 'Cleared'
  | 'Completed';

export interface TransactionRecord {
  id: string;
  buyerId: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  transactionType: 'purchase' | 'rent' | 'ad';
  purchasePlan?: PurchasePlanType;
  countryCode?: string;
  paymentPlatform: PaymentPlatform;
  paymentStage: PaymentStage;
  financingMode: FinancingMode;
  amount: number;
  currency: string;
  referenceCode: string;
  bankDispatchRef?: string;
  govDispatchRef?: string;
  brokerFeeAmount?: number;
  negotiatedDiscountPct?: number;
  recipientParty?: string;
  status: TransactionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PaidReelAdRecord {
  id: string;
  advertiserId: string;
  advertiserName: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  adTier: PaidReelAdTier;
  durationDays: number;
  priceUsd: number;
  offerHeadline: string;
  paymentPlatform: PaymentPlatform;
  referenceCode: string;
  status: 'Paid & Active' | 'Paused';
  estimatedReach: number;
  createdAt: string;
  updatedAt: string;
}

export interface BrokerBargainRecord {
  id: string;
  buyerId: string;
  listingId: string;
  listingTitle: string;
  brokerName: string;
  originalPriceUsd: number;
  negotiatedDiscountPct: number;
  discountedPriceUsd: number;
  fixedFeeRate: number;
  fixedBrokerFeeUsd: number;
  status: 'Bargaining' | 'Discount Locked' | 'Fee Paid';
  paymentReference?: string;
  createdAt: string;
  updatedAt: string;
}

export type LegalDocType =
  | 'Purchase & Sale Agreement'
  | 'Residential Lease Agreement'
  | 'Title Deed & Encumbrance'
  | 'Escrow & Financing Disclosure'
  | 'Structural 10-Yr Warranty'
  | 'HOA & Bylaws Packet';

export type LegalDocStatus =
  | 'Draft'
  | 'Legal Review'
  | 'Awaiting Signature'
  | 'Signed & Notarized'
  | 'Recorded';

export interface LegalDocumentRecord {
  id: string;
  buyerId: string;
  listingId: string;
  listingTitle: string;
  transactionId?: string;
  developerName: string;
  docType: LegalDocType;
  status: LegalDocStatus;
  signerName?: string;
  documentHash: string;
  createdAt: string;
  updatedAt: string;
}

export type VisitMode = 'In-Person Tour' | 'Live 360 Guided Tour';
export type RepresentativeType = 'Construction Company Agent' | 'Freelance Broker';
export type VisitStatus = 'Requested' | 'Confirmed' | 'Completed' | 'Cancelled';

export type CreditScoreBand = '760+ Prime' | '700-759 Strong' | '660-699 Standard' | 'Below 660';
export type SoftCopyStatus = 'Pending' | 'Passed' | 'Needs Review' | 'Rejected';
export type GovVerificationStatus = 'Not Started' | 'Agent Checking' | 'Double Verified' | 'Flagged';

export interface SoftCopyDocMeta {
  docKind: 'Government ID / Passport' | 'Income / Tax Transcript' | 'Bank Statement / Pre-Approval' | 'Residency / Credit Clearance';
  fileName: string;
  mimeType: string;
  fileSizeKb: number;
  sha256Hash: string;
  status: 'Uploaded' | 'Screened';
}

export interface GovInstituteVerification {
  instituteName: string;
  checkType: string;
  referenceId: string;
  status: 'Verified' | 'Pending' | 'Mismatch';
  verifiedAt: string;
}

export interface EligibilityCheckRecord {
  id: string;
  buyerId: string;
  buyerName: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  companyAgentName: string;
  monthlyIncome: number;
  liquidFunds: number;
  creditScoreBand: CreditScoreBand;
  softCopyDocs: SoftCopyDocMeta[];
  softCopyStatus: SoftCopyStatus;
  softCopyScore: number;
  softCopySummary: string;
  govInstitutes: GovInstituteVerification[];
  govVerificationStatus: GovVerificationStatus;
  verifiedByAgentName?: string;
  govCertificateId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiteVisitRecord {
  id: string;
  buyerId: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  visitMode: VisitMode;
  representativeType: RepresentativeType;
  representativeName: string;
  scheduledDate: string;
  scheduledTime: string;
  notes?: string;
  eligibilityCheckId: string;
  govCertificateId?: string;
  handedOverFromBroker?: boolean;
  brokerName?: string;
  handoverTimestamp?: string;
  status: VisitStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NegotiationThread {
  id: string;
  buyerId: string;
  buyerName: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  representativeType: RepresentativeType;
  representativeName: string;
  askingPrice: number;
  latestOfferAmount?: number;
  lastMessagePreview?: string;
  handoverStatus?: 'ai_robot_broker' | 'handed_over_to_agent';
  handedOverToAgentName?: string;
  handedOverAt?: string;
  status: 'Active' | 'Offer Accepted' | 'Closed';
  createdAt: string;
  updatedAt: string;
}

export interface NegotiationMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'agent' | 'broker';
  text: string;
  messageType: 'text' | 'offer' | 'visit_ref';
  offerAmount?: number;
  createdAt: string;
}

export interface ManagementTicket {
  id: string;
  residentId: string;
  listingId: string;
  listingTitle: string;
  unitNumber?: string;
  category: 'Maintenance' | 'HOA & Amenities' | 'Utility & Metering' | 'Lease Renewal' | 'Inspection';
  title: string;
  description?: string;
  priority: 'Standard' | 'Urgent';
  status: 'Open' | 'Dispatched' | 'In Progress' | 'Resolved';
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  role: UserRole;
  memberPosition?: string;
  membershipTier?: MembershipTierId;
  membershipStatus?: 'Free Member' | 'Active Paid Member';
  loyaltyPoints?: number;
  lifetimePointsEarned?: number;
  savedListingIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomizationRequestRecord {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  listingId: string;
  listingTitle: string;
  developerName: string;
  companyAgentName: string;
  propertyCategory: PropertyCategory;
  propertySubtype: PropertySubtype;
  requestedSpaces: ListingSpaceSpecs;
  finishPackage: string;
  smartAndStructuralNotes: string;
  estimatedAdjustmentUsd: number;
  chartSheetCode: string;
  deliveryChannels: ('Email' | 'WhatsApp')[];
  status: 'Submitted' | 'Agent Preparing Chart Sheet' | 'Chart Sheet Sent (Email & WhatsApp)';
  createdAt: string;
  updatedAt: string;
}

export interface MarketingSubscriptionRecord {
  id: string;
  userId?: string;
  fullName: string;
  email: string;
  whatsappNumber: string;
  memberPosition?: string;
  preferredCategory: 'Residential' | 'Business' | 'Both';
  whatsappGroupOptIn: boolean;
  newsletterOptIn: boolean;
  adsOptIn: boolean;
  referredToMembership?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MemberPositionOption {
  id: string;
  title: string;
  category: 'Client' | 'Brokerage' | 'Developer & Ops' | 'Custom Backend';
  isBuiltIn: boolean;
  addedBy?: string;
  createdAt?: string;
}

export type MembershipTierId = 'none' | 'silver' | 'gold' | 'platinum';

export interface MembershipTierDefinition {
  id: Exclude<MembershipTierId, 'none'>;
  name: string;
  monthlyPriceUsd: number;
  badgeLabel: string;
  multiplier: number;
  welcomePoints: number;
  tagline: string;
  perks: string[];
  featured?: boolean;
}

export interface MembershipState {
  tierId: MembershipTierId;
  tierName: string;
  badgeLabel: string;
  monthlyPriceUsd: number;
  activatedAt?: string;
  renewalDate?: string;
  paymentPlatform?: PaymentPlatform;
  referenceCode?: string;
  memberPosition: string;
}

export type LoyaltyTierName = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface LoyaltyPointEvent {
  id: string;
  actionType:
    | 'Property Purchase'
    | 'Rental Closing'
    | 'Site Visit Scheduled'
    | 'Paid 360° Reel Ad'
    | 'Broker Bargain Hire'
    | 'Community Registration'
    | 'Membership Activation'
    | 'Reward Redemption';
  description: string;
  basePoints: number;
  multiplierApplied: number;
  pointsDelta: number;
  createdAt: string;
}

export interface LoyaltyRewardItem {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  usdValue: number;
  rewardCategory: 'Closing Rebate' | 'Legal Fee Credit' | '360° Ad Boost' | 'VIP Concierge';
}

export interface LoyaltyState {
  pointsBalance: number;
  lifetimePointsEarned: number;
  redeemedRewardCodes: Array<{
    code: string;
    rewardTitle: string;
    pointsSpent: number;
    usdValue: number;
    redeemedAt: string;
  }>;
  history: LoyaltyPointEvent[];
}
