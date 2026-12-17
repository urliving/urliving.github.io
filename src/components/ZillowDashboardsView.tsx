import React, { useState } from 'react';
import {
  Activity,
  BellRing,
  Bookmark,
  Building2,
  Calendar,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  MessageCircle,
  Navigation,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  BrokerBargainRecord,
  CustomizationRequestRecord,
  Developer,
  EligibilityCheckRecord,
  LegalDocumentRecord,
  Listing,
  LoyaltyRewardItem,
  LoyaltyState,
  ManagementTicket,
  MarketingSubscriptionRecord,
  MemberPositionOption,
  MembershipState,
  MembershipTierId,
  NegotiationThread,
  PaidReelAdRecord,
  PaymentPlatform,
  SiteVisitRecord,
  TransactionRecord,
} from '../types/marketplace';
import { formatCurrency } from '../services/currencyStore';
import { SiteVisitLiveMapPanel } from './SiteVisitLiveMapPanel';
import { MembershipAndLoyaltyHub } from './MembershipAndLoyaltyHub';

interface ZillowDashboardsViewProps {
  listings: Listing[];
  developers: Developer[];
  savedListingIds: string[];
  transactions: TransactionRecord[];
  legalDocuments: LegalDocumentRecord[];
  eligibilityChecks: EligibilityCheckRecord[];
  siteVisits: SiteVisitRecord[];
  negotiations: NegotiationThread[];
  tickets: ManagementTicket[];
  customizationRequests: CustomizationRequestRecord[];
  paidReelAds: PaidReelAdRecord[];
  brokerBargains: BrokerBargainRecord[];
  marketingSubscription: MarketingSubscriptionRecord | null;
  positions: MemberPositionOption[];
  selectedPosition: string;
  membership: MembershipState;
  loyalty: LoyaltyState;
  userName?: string;
  userEmail?: string;
  isAuthenticated: boolean;
  onSelectPosition: (positionTitle: string) => Promise<void> | void;
  onAddBackendPosition: (params: {
    title: string;
    category: MemberPositionOption['category'];
  }) => Promise<void>;
  onDeleteBackendPosition: (id: string) => Promise<void>;
  onActivateMembership: (
    tierId: Exclude<MembershipTierId, 'none'>,
    paymentPlatform: PaymentPlatform
  ) => Promise<void>;
  onRedeemReward: (reward: LoyaltyRewardItem) => void;
  onRequestSignIn: () => void;
  onWatchReel: (listing: Listing) => void;
  onOpenTransactions: () => void;
  onOpenChatThread: (threadId: string) => void;
  onOpenCommunityOptIn: () => void;
  onUpdateVisitStatus: (visitId: string, status: SiteVisitRecord['status']) => Promise<void>;
}

export const ZillowDashboardsView: React.FC<ZillowDashboardsViewProps> = ({
  listings,
  developers,
  savedListingIds,
  transactions,
  legalDocuments,
  eligibilityChecks,
  siteVisits,
  negotiations,
  tickets,
  customizationRequests,
  paidReelAds,
  brokerBargains,
  marketingSubscription,
  positions,
  selectedPosition,
  membership,
  loyalty,
  userName,
  userEmail,
  isAuthenticated,
  onSelectPosition,
  onAddBackendPosition,
  onDeleteBackendPosition,
  onActivateMembership,
  onRedeemReward,
  onRequestSignIn,
  onWatchReel,
  onOpenTransactions,
  onOpenChatThread,
  onOpenCommunityOptIn,
  onUpdateVisitStatus,
}) => {
  const [board, setBoard] = useState<'tracker' | 'zestimate' | 'buyer' | 'builder' | 'rewards'>('tracker');
  const [activeMapVisit, setActiveMapVisit] = useState<{
    visit: SiteVisitRecord;
    listing: Listing;
  } | null>(null);

  const totalEscrowVolume = transactions.reduce((sum, t) => sum + t.amount, 0);
  const signedDocsCount = legalDocuments.filter(
    (d) => d.status === 'Signed & Notarized' || d.status === 'Recorded'
  ).length;
  const savedListings = listings.filter((l) => savedListingIds.includes(l.id));

  const totalPlatformSold = listings.reduce((s, l) => s + l.soldCount, 0);
  const totalPlatformRented = listings.reduce((s, l) => s + l.rentedCount, 0);
  const avgPriceSqft = Math.round(
    listings.reduce((s, l) => s + l.price / Math.max(1, l.sqft), 0) / Math.max(1, listings.length)
  );

  // Market Trend SVG data (12-month Zestimate index)
  const trendPoints = [92, 93.4, 94.1, 95.8, 96.2, 97.5, 98.9, 100.4, 101.8, 103.2, 104.5, 106.1];
  const svgW = 560;
  const svgH = 160;
  const minVal = 90;
  const maxVal = 108;
  const pathD = trendPoints
    .map((v, i) => {
      const x = (i / (trendPoints.length - 1)) * (svgW - 24) + 12;
      const y = svgH - 16 - ((v - minVal) / (maxVal - minVal)) * (svgH - 32);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Unified Zillow Command Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Unified Marketplace &amp; Transaction Dashboards
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Real-time overview of ongoing transactions, document statuses, Zestimate market trends, scheduled tours, and builder performance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200">
            {[
              { id: 'tracker', label: 'Transactions & Docs' },
              { id: 'rewards', label: `Membership & Loyalty (${loyalty.pointsBalance.toLocaleString()} pts)` },
              { id: 'zestimate', label: 'Zestimate & Market' },
              { id: 'buyer', label: 'Buyer & Tours' },
              { id: 'builder', label: 'Builder Analytics' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBoard(tab.id as typeof board)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  board === tab.id ? 'bg-white text-stone-950 shadow-xs' : 'text-stone-600 hover:text-stone-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Escrow &amp; Transfers</span>
              <CreditCard className="w-4 h-4 text-teal-700" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
              {formatCurrency(totalEscrowVolume)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {transactions.length} active transactions
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Legal Docs Signed</span>
              <FileCheck2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
              {signedDocsCount} / {legalDocuments.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Deeds, leases &amp; disclosures
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Site Visits &amp; Chats</span>
              <Calendar className="w-4 h-4 text-teal-700" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
              {siteVisits.length} · {negotiations.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Tours booked · Live threads
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Avg Builder Price / Sq Ft</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
              {formatCurrency(avgPriceSqft)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {totalPlatformSold} Sold · {totalPlatformRented} Rented
            </div>
          </div>
        </div>
      </div>

      {/* BOARD 1: Ongoing Transactions & Document Statuses */}
      {board === 'tracker' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Ongoing Transactions</h2>
              <button
                type="button"
                onClick={onOpenTransactions}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                New Transfer
              </button>
            </div>
            {transactions.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No active transfers yet. Open Financing &amp; Money Transfer to initiate a deposit or lease payment.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {transactions.map((tx) => (
                  <div key={tx.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{tx.listingTitle}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {tx.paymentPlatform} · {tx.paymentStage} · Ref {tx.referenceCode}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(tx.amount)}
                      </div>
                      <div className="text-xs font-medium text-teal-700">{tx.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Legal Document Statuses</h2>
              <button
                type="button"
                onClick={onOpenTransactions}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Manage Docs
              </button>
            </div>
            {legalDocuments.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No legal documents queued yet. Generate or sign agreements in the Legal tab.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {legalDocuments.map((d) => (
                  <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{d.docType}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {d.listingTitle} · {d.documentHash}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        d.status === 'Recorded' || d.status === 'Signed & Notarized'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Human Broker Bargains (1.5% Fixed Fee) ({brokerBargains.length})
              </h2>
            </div>
            {brokerBargains.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No active human broker bargains yet. Hire a Human Broker in Step 5 of Buy &amp; Close to negotiate an extra discount.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {brokerBargains.map((b) => (
                  <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{b.listingTitle}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {b.brokerName} · {b.negotiatedDiscountPct}% Bargain · New Price {formatCurrency(b.discountedPriceUsd)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-semibold text-teal-700 tabular-nums">
                        {formatCurrency(b.fixedBrokerFeeUsd)} fee
                      </div>
                      <div className="text-xs font-medium text-emerald-700">{b.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Active Paid 360° Reel Ads ({paidReelAds.length})
              </h2>
            </div>
            {paidReelAds.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No paid reel ad campaigns active yet. Launch a campaign inside Builders &amp; Ads.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {paidReelAds.map((ad) => (
                  <div key={ad.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{ad.listingTitle}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {ad.adTier} · {ad.paymentPlatform} · {ad.referenceCode}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(ad.priceUsd)}
                      </div>
                      <div className="text-xs font-medium text-emerald-700">{ad.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOARD 2: Zestimate & Market Valuation Analytics */}
      {board === 'zestimate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  12-Month Apartment Valuation Index (Zestimate Benchmark)
                </h2>
                <p className="text-xs text-slate-500">
                  +6.1% YoY appreciation across luxury new-construction apartments
                </p>
              </div>
              <Activity className="w-5 h-5 text-teal-700" />
            </div>

            <div className="border border-slate-100 rounded-xl bg-slate-50 p-4">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44 overflow-visible">
                <path
                  d={pathD}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {trendPoints.map((v, i) => {
                  const x = (i / (trendPoints.length - 1)) * (svgW - 24) + 12;
                  const y = svgH - 16 - ((v - minVal) / (maxVal - minVal)) * (svgH - 32);
                  return <circle key={i} cx={x} cy={y} r="3.5" fill="#0f766e" />;
                })}
              </svg>
              <div className="flex justify-between text-[11px] font-mono text-slate-500 px-2 mt-1 tabular-nums">
                <span>Jan</span>
                <span>Mar</span>
                <span>May</span>
                <span>Jul</span>
                <span>Sep</span>
                <span>Nov</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Zestimate vs Asking Price Spread
              </h2>
            </div>
            <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
              {listings.map((item) => {
                const spread = item.zestimate - item.price;
                return (
                  <div
                    key={item.id}
                    onClick={() => onWatchReel(item)}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{item.buildingName}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.developerName} · {item.city}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                        Zest {formatCurrency(item.zestimate)}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                        +{formatCurrency(spread)} equity buffer
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* BOARD 3: Buyer & Renter Workspace (Saved Homes, Site Visits, Negotiations, Tickets) */}
      {board === 'buyer' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-teal-700" />
                <span>Saved Homes ({savedListings.length})</span>
              </h2>
            </div>
            {savedListings.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                Tap Save on any 360° Reel to build your Zillow-style shortlist.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {savedListings.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onWatchReel(s)}
                    className="w-full text-left p-4 hover:bg-slate-50"
                  >
                    <div className="text-sm font-semibold text-slate-900">{s.buildingName} · {s.unitNumber}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {s.developerName} · {formatCurrency(s.price)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-teal-700" />
                <span>Scheduled Site Visits ({siteVisits.length})</span>
              </h2>
            </div>
            {siteVisits.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No site visits scheduled yet. Complete Soft-Copy Eligibility &amp; Gov Double Verification on any listing to book a site visit.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {siteVisits.map((v) => {
                  const visitListing = listings.find((l) => l.id === v.listingId) || listings[0];
                  return (
                    <div key={v.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">{v.listingTitle}</span>
                        <span className="text-xs font-semibold text-teal-700">{v.status}</span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {v.visitMode} · {v.scheduledDate} at {v.scheduledTime}
                      </div>
                      <div className="text-xs text-slate-500">
                        Assigned: {v.representativeType} ({v.representativeName})
                      </div>
                      {v.handedOverFromBroker && (
                        <div className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Handed over from AI Robot Broker · Cert {v.govCertificateId || v.eligibilityCheckId}
                          </span>
                        </div>
                      )}
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        {visitListing && v.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => setActiveMapVisit({ visit: v, listing: visitListing })}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md inline-flex items-center gap-1.5"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Live Google Map Route</span>
                          </button>
                        )}
                        {v.status === 'Confirmed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onUpdateVisitStatus(v.id, 'Completed')}
                              className="text-xs font-medium text-emerald-700 hover:underline px-1.5"
                            >
                              Mark Completed
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateVisitStatus(v.id, 'Cancelled')}
                              className="text-xs font-medium text-slate-500 hover:underline px-1.5"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {eligibilityChecks.length > 0 && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 space-y-1">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Buyer Eligibility &amp; Gov Verifications ({eligibilityChecks.length})</span>
                </div>
                {eligibilityChecks.slice(0, 3).map((ec) => (
                  <div key={ec.id} className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                    <span className="truncate">{ec.listingTitle}</span>
                    <span className="font-mono text-emerald-700 shrink-0">
                      {ec.govVerificationStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-teal-700" />
                <span>Active Negotiations ({negotiations.length})</span>
              </h2>
            </div>
            {negotiations.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No active negotiations yet. Open a direct negotiation chat from any 360° reel.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {negotiations.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onOpenChatThread(n.id)}
                    className="w-full text-left p-4 hover:bg-slate-50 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 truncate">{n.listingTitle}</span>
                      <span className="text-xs font-mono text-teal-700 tabular-nums">
                        {n.latestOfferAmount ? formatCurrency(n.latestOfferAmount) : 'Chat'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {n.representativeName} · {n.lastMessagePreview}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {tickets.length > 0 && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
                + {tickets.length} active Property Management tickets
              </div>
            )}
          </div>

          {/* Customizations & Agent Chart Sheets + Community WhatsApp/Email Opt-In */}
          <div className="lg:col-span-3 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                  <span>Property Customizations &amp; Agent Chart Sheets ({customizationRequests.length})</span>
                </h2>
              </div>
              {customizationRequests.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  No custom room/space layouts requested yet. Click &ldquo;Customize Property&rdquo; on any Residential or Commercial listing to get an agent chart sheet via Email &amp; WhatsApp.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {customizationRequests.map((req) => (
                    <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900">
                          {req.listingTitle} · <span className="font-mono text-teal-700">{req.chartSheetCode}</span>
                        </div>
                        <div className="text-xs text-slate-600">
                          {req.finishPackage} · Channels: {req.deliveryChannels.join(' & ')} · Agent: {req.companyAgentName}
                        </div>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-xs font-semibold text-emerald-700">{req.status}</div>
                        <div className="text-xs font-mono text-slate-700 tabular-nums">
                          {req.estimatedAdjustmentUsd >= 0 ? '+' : ''}
                          {formatCurrency(req.estimatedAdjustmentUsd)} est.
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <BellRing className="w-4 h-4 text-emerald-600" />
                  <span>WhatsApp Group &amp; Email Alerts</span>
                </div>
                {marketingSubscription ? (
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      Registered: <span className="font-mono font-semibold text-slate-900">{marketingSubscription.email}</span>
                    </div>
                    <div>
                      WhatsApp Group:{' '}
                      <span className="font-semibold text-emerald-700">
                        {marketingSubscription.whatsappGroupOptIn ? 'Joined' : 'No'}
                      </span>
                      {' · '}Newsletter:{' '}
                      <span className="font-semibold text-slate-900">
                        {marketingSubscription.newsletterOptIn ? 'Ticked' : 'Off'}
                      </span>
                      {' · '}Promotions:{' '}
                      <span className="font-semibold text-slate-900">
                        {marketingSubscription.adsOptIn ? 'Ticked' : 'Off'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Join the living.com Official WhatsApp Group and optionally tick permission for Email Newsletters &amp; Marketing Advertisements.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenCommunityOptIn}
                className="w-full py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
              >
                {marketingSubscription ? 'Update WhatsApp & Email Permissions' : 'Join WhatsApp Group & Email'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOARD 4: Construction Company & Agent Analytics */}
      {board === 'builder' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700" />
              <span>Construction Company Sold &amp; Rented Leaderboard</span>
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-medium">Construction Brand</th>
                  <th className="py-3 px-4 font-medium">HQ City</th>
                  <th className="py-3 px-4 font-medium text-right">Completed Towers</th>
                  <th className="py-3 px-4 font-medium text-right">Units Sold</th>
                  <th className="py-3 px-4 font-medium text-right">Units Rented</th>
                  <th className="py-3 px-4 font-medium text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {developers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{d.brandName}</td>
                    <td className="py-3 px-4 text-slate-600">{d.hqCity}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{d.completedProjects}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{d.totalSold}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{d.totalRented}</td>
                    <td className="py-3 px-4 text-right font-mono text-amber-600 tabular-nums">{d.rating.toFixed(1)} ★</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BOARD 5: Membership Push, Loyalty Points & Backend Position Manager */}
      {board === 'rewards' && (
        <MembershipAndLoyaltyHub
          mode="embedded"
          initialTab="membership"
          userName={userName}
          userEmail={userEmail}
          isAuthenticated={isAuthenticated}
          positions={positions}
          selectedPosition={selectedPosition}
          membership={membership}
          loyalty={loyalty}
          onSelectPosition={onSelectPosition}
          onAddBackendPosition={onAddBackendPosition}
          onDeleteBackendPosition={onDeleteBackendPosition}
          onActivateMembership={onActivateMembership}
          onRedeemReward={onRedeemReward}
          onRequestSignIn={onRequestSignIn}
        />
      )}

      {/* Live Google Map Activation Modal for Scheduled Site Visit */}
      {activeMapVisit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl my-6">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Scheduled Site Visit — Live Google Map Navigation
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {activeMapVisit.visit.listingTitle} · {activeMapVisit.visit.scheduledDate} at{' '}
                  {activeMapVisit.visit.scheduledTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMapVisit(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Close live site visit map"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4">
              <SiteVisitLiveMapPanel
                listing={activeMapVisit.listing}
                scheduledDate={activeMapVisit.visit.scheduledDate}
                scheduledTime={activeMapVisit.visit.scheduledTime}
                visitMode={activeMapVisit.visit.visitMode}
                agentName={activeMapVisit.visit.representativeName}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
