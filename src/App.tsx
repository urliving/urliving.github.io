import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { SEED_DEVELOPERS, SEED_LISTINGS } from './data/marketplaceCatalog';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  addReelComment,
  advanceTransactionStatus,
  checkUserLikedReel,
  completeGovDoubleVerification,
  createCustomizationRequest,
  createLegalDocument,
  createManagementTicket,
  createSiteVisit,
  createTransaction,
  fetchActiveDevelopers,
  fetchPublishedListings,
  fetchReelComments,
  fetchReelReviews,
  handoverThreadToCompanyAgent,
  openOrCreateNegotiation,
  publishDeveloperListing,
  saveMarketingSubscription,
  saveSoftCopyEligibilityResult,
  sendNegotiationMessage,
  submitReelReview,
  subscribeCustomizationRequests,
  subscribeEligibilityChecks,
  subscribeLegalDocuments,
  subscribeManagementTickets,
  subscribeMarketingSubscription,
  subscribeNegotiations,
  subscribeSiteVisits,
  subscribeThreadMessages,
  subscribeTransactions,
  syncUserProfile,
  toggleReelLike,
  toggleSavedListing,
  updateLegalDocumentStatus,
  updateManagementTicketStatus,
  updateSiteVisitStatus,
} from './services/firestoreService';
import { requestAiRobotBrokerReply } from './services/aiService';
import {
  CustomizationRequestRecord,
  Developer,
  EligibilityCheckRecord,
  LegalDocumentRecord,
  Listing,
  ManagementTicket,
  MarketingSubscriptionRecord,
  NegotiationMessage,
  NegotiationThread,
  ReelComment,
  ReelReview,
  SiteVisitRecord,
  TransactionRecord,
  UserProfile,
} from './types/marketplace';
import {
  DEFAULT_MARKETPLACE_FILTERS,
  MarketplaceFilterState,
  matchesMarketplaceFilters,
} from './utils/spaceFilters';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReelsFeedView } from './components/ReelsFeedView';
import { ExploreMapView } from './components/ExploreMapView';
import { DevelopersDirectoryView } from './components/DevelopersDirectoryView';
import { TransactionsAndLegalView } from './components/TransactionsAndLegalView';
import { ZillowDashboardsView } from './components/ZillowDashboardsView';
import { SiteVisitModal } from './components/SiteVisitModal';
import { NegotiationChatDrawer } from './components/NegotiationChatDrawer';
import { CustomerCareChatDrawer } from './components/CustomerCareChatDrawer';
import { GuidedPreferenceModal } from './components/GuidedPreferenceModal';
import { PropertyCustomizationModal } from './components/PropertyCustomizationModal';
import {
  CommunityOptInModal,
  loadLocalCommunitySubscription,
} from './components/CommunityOptInModal';
import { LivingLogo } from './components/LivingLogo';
import { BellRing, Compass, Headphones, MessageCircle, X } from 'lucide-react';

type MainSection = 'reels' | 'map' | 'developers' | 'transactions' | 'dashboard';

export default function App() {
  const [section, setSection] = useState<MainSection>('reels');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [developers, setDevelopers] = useState<Developer[]>(SEED_DEVELOPERS);
  const [listings, setListings] = useState<Listing[]>(SEED_LISTINGS);
  const [selectedListingId, setSelectedListingId] = useState<string>(SEED_LISTINGS[0].id);
  const [selectedDeveloperFilter, setSelectedDeveloperFilter] = useState<string | null>(null);
  const [openUploadStudio, setOpenUploadStudio] = useState(false);
  const [filters, setFilters] = useState<MarketplaceFilterState>(DEFAULT_MARKETPLACE_FILTERS);

  // Social & Reviews per active reel
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [reviews, setReviews] = useState<ReelReview[]>([]);

  // Real-time user-scoped collections
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [legalDocs, setLegalDocs] = useState<LegalDocumentRecord[]>([]);
  const [eligibilityChecks, setEligibilityChecks] = useState<EligibilityCheckRecord[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisitRecord[]>([]);
  const [negotiations, setNegotiations] = useState<NegotiationThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<NegotiationMessage[]>([]);
  const [tickets, setTickets] = useState<ManagementTicket[]>([]);
  const [customizationRequests, setCustomizationRequests] = useState<CustomizationRequestRecord[]>([]);
  const [marketingSubscription, setMarketingSubscription] =
    useState<MarketingSubscriptionRecord | null>(() => loadLocalCommunitySubscription());

  // Modals & Drawers
  const [guidedModalOpen, setGuidedModalOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('living_guided_seen') !== '1';
    } catch {
      return true;
    }
  });
  const [customizeModalListing, setCustomizeModalListing] = useState<Listing | null>(null);
  const [communityModalOpen, setCommunityModalOpen] = useState(false);
  const [communityBannerDismissed, setCommunityBannerDismissed] = useState(false);
  const [visitModalListing, setVisitModalListing] = useState<Listing | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [careOpen, setCareOpen] = useState(false);
  const [brokerReplying, setBrokerReplying] = useState(false);
  const [brokerError, setBrokerError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const selectedListing =
    listings.find((l) => l.id === selectedListingId) || listings[0] || SEED_LISTINGS[0];

  const handleApplyMarketplaceFilters = (nextFilters: MarketplaceFilterState) => {
    setFilters(nextFilters);
    const currentStillMatches = matchesMarketplaceFilters(selectedListing, nextFilters);
    if (!currentStillMatches) {
      const firstMatch = listings.find((l) => matchesMarketplaceFilters(l, nextFilters));
      if (firstMatch) setSelectedListingId(firstMatch.id);
    }
  };

  const closeGuidedModal = () => {
    try {
      sessionStorage.setItem('living_guided_seen', '1');
    } catch {
      // SessionStorage ignored
    }
    setGuidedModalOpen(false);
  };

  // Google Maps Demo Key quota event listener
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Boot connection check & Auth Readiness Gate
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const profile = await syncUserProfile(
            firebaseUser.uid,
            firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
            firebaseUser.email
          );
          if (profile) setUserProfile(profile);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setUserProfile(null);
        setTransactions([]);
        setLegalDocs([]);
        setEligibilityChecks([]);
        setSiteVisits([]);
        setNegotiations([]);
        setThreadMessages([]);
        setTickets([]);
        setCustomizationRequests([]);
      }
    });
    return unsub;
  }, []);

  // Load any additional published builders/listings from Firestore
  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const [fsDevs, fsListings] = await Promise.all([
          fetchActiveDevelopers(),
          fetchPublishedListings(),
        ]);
        if (!active) return;

        if (fsDevs.length > 0) {
          setDevelopers((prev) => {
            const byId: Record<string, Developer> = {};
            prev.forEach((d) => {
              byId[d.id] = d;
            });
            fsDevs.forEach((d) => {
              byId[d.id] = d;
            });
            return Object.values(byId);
          });
        }
        if (fsListings.length > 0) {
          setListings((prev) => {
            const byId: Record<string, Listing> = {};
            prev.forEach((l) => {
              byId[l.id] = l;
            });
            fsListings.forEach((l) => {
              byId[l.id] = l;
            });
            return Object.values(byId);
          });
        }
      } catch {
        // Seed catalog stays visible cleanly
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  // Subscribe to user's private live collections once authenticated
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    const unsubTx = subscribeTransactions(uid, setTransactions);
    const unsubDocs = subscribeLegalDocuments(uid, setLegalDocs);
    const unsubElig = subscribeEligibilityChecks(uid, setEligibilityChecks);
    const unsubVisits = subscribeSiteVisits(uid, setSiteVisits);
    const unsubNeg = subscribeNegotiations(uid, setNegotiations);
    const unsubTickets = subscribeManagementTickets(uid, setTickets);
    const unsubCustomizations = subscribeCustomizationRequests(uid, setCustomizationRequests);
    const unsubMarketing = subscribeMarketingSubscription(uid, (fsSub) => {
      if (fsSub) setMarketingSubscription(fsSub);
    });
    return () => {
      unsubTx();
      unsubDocs();
      unsubElig();
      unsubVisits();
      unsubNeg();
      unsubTickets();
      unsubCustomizations();
      unsubMarketing();
    };
  }, [authReady, user?.uid]);

  // Subscribe to active chat thread messages
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const targetId = activeThreadId || negotiations[0]?.id;
    if (!targetId) {
      setThreadMessages([]);
      return;
    }
    return subscribeThreadMessages(targetId, setThreadMessages);
  }, [authReady, user?.uid, activeThreadId, negotiations]);

  // Load comments, reviews, and user like status for the currently selected 360 reel
  useEffect(() => {
    let active = true;
    const lid = selectedListing.id;
    const loadEngagement = async () => {
      try {
        const [cmtList, revList] = await Promise.all([
          fetchReelComments(lid),
          fetchReelReviews(lid),
        ]);
        if (!active) return;
        setComments(cmtList);
        setReviews(revList);
        if (user?.uid) {
          const liked = await checkUserLikedReel(lid, user.uid);
          if (active) {
            setLikedMap((prev) => ({ ...prev, [lid]: liked }));
          }
        }
      } catch {
        if (active) {
          setComments([]);
          setReviews([]);
        }
      }
    };
    void loadEngagement();
    return () => {
      active = false;
    };
  }, [selectedListing.id, user?.uid]);

  const handleSignIn = async () => {
    try {
      setAuthNotice(null);
      await signInWithGoogle();
    } catch (err) {
      setAuthNotice(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    }
  };

  const handleToggleLike = async (listing: Listing) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const currentlyLiked = Boolean(likedMap[listing.id]);
    setLikedMap((prev) => ({ ...prev, [listing.id]: !currentlyLiked }));
    setListings((prev) =>
      prev.map((l) =>
        l.id === listing.id
          ? { ...l, likesCount: Math.max(0, l.likesCount + (currentlyLiked ? -1 : 1)) }
          : l
      )
    );
    try {
      await toggleReelLike(listing, currentlyLiked);
    } catch {
      // rollback on failure
      setLikedMap((prev) => ({ ...prev, [listing.id]: currentlyLiked }));
    }
  };

  const handleToggleSave = async (listing: Listing) => {
    if (!user || !userProfile) {
      await handleSignIn();
      return;
    }
    const currentlySaved = userProfile.savedListingIds.includes(listing.id);
    const nextIds = await toggleSavedListing(
      user.uid,
      listing.id,
      currentlySaved,
      userProfile.savedListingIds
    );
    setUserProfile((prev) => (prev ? { ...prev, savedListingIds: nextIds } : prev));
  };

  const handleSubmitComment = async (listing: Listing, text: string) => {
    const newComment = await addReelComment(listing, text);
    setComments((prev) => [newComment, ...prev]);
    setListings((prev) =>
      prev.map((l) => (l.id === listing.id ? { ...l, commentsCount: l.commentsCount + 1 } : l))
    );
  };

  const handleSubmitReview = async (listing: Listing, stars: number, reviewText: string) => {
    const newRev = await submitReelReview(listing, stars, reviewText);
    setReviews((prev) => [newRev, ...prev.filter((r) => r.userId !== newRev.userId)]);
  };

  const handlePublishListing = async (newListing: Listing, newDeveloper?: Developer) => {
    await publishDeveloperListing(newListing, newDeveloper);
    if (newDeveloper) {
      setDevelopers((prev) => [newDeveloper, ...prev]);
    }
    setListings((prev) => [newListing, ...prev]);
    setSelectedListingId(newListing.id);
    setSection('reels');
  };

  const handleOpenNegotiation = async (listing: Listing) => {
    if (!user) {
      setChatOpen(true);
      return;
    }
    setBrokerError(null);
    const threadId = await openOrCreateNegotiation({
      listing,
      representativeType: 'Freelance Broker',
      representativeName:
        listing.freelanceBrokerName || 'Marcus Sterling (AI Robot Freelance Broker)',
    });
    setActiveThreadId(threadId);
    setChatOpen(true);
  };

  const handleSendNegotiationMessage = async (params: {
    threadId: string;
    text: string;
    messageType: 'text' | 'offer' | 'visit_ref';
    offerAmount?: number;
  }) => {
    setBrokerError(null);
    await sendNegotiationMessage({
      ...params,
      senderRole: 'buyer',
    });

    const thread = negotiations.find((t) => t.id === params.threadId);
    const isAiRobotBrokerActive =
      thread &&
      (thread.handoverStatus === 'ai_robot_broker' ||
        (!thread.handoverStatus && thread.representativeType === 'Freelance Broker'));

    if (!thread || !isAiRobotBrokerActive) return;

    const listingForThread = listings.find((l) => l.id === thread.listingId);
    const elig = eligibilityChecks.find((c) => c.listingId === thread.listingId);
    const eligStatusText = elig
      ? `Soft-Copy: ${elig.softCopyStatus}, Gov Double Verify: ${elig.govVerificationStatus}`
      : 'Not Started';

    setBrokerReplying(true);
    try {
      const brokerReply = await requestAiRobotBrokerReply({
        listingTitle: thread.listingTitle,
        developerName: thread.developerName,
        companyAgentName:
          listingForThread?.companyAgentName || `${thread.developerName} Direct Specialist`,
        brokerName: thread.representativeName,
        askingPrice: thread.askingPrice,
        monthlyRent: listingForThread?.monthlyRent || 0,
        latestOfferAmount: params.offerAmount ?? thread.latestOfferAmount,
        buyerMessage: params.text,
        messageType: params.messageType,
        eligibilityStatus: eligStatusText,
        history: threadMessages.slice(-6).map((m) => ({
          senderRole: m.senderRole,
          senderName: m.senderName,
          text: m.text,
        })),
      });

      await sendNegotiationMessage({
        threadId: thread.id,
        text: `${brokerReply.replyText} Next step: ${brokerReply.recommendedAction}`,
        messageType: 'text',
        senderRole: 'broker',
        senderNameOverride: `${thread.representativeName} (AI Robot Broker)`,
      });
    } catch (err) {
      setBrokerError(
        err instanceof Error ? err.message : 'AI Robot Freelance Broker failed to respond.'
      );
    } finally {
      setBrokerReplying(false);
    }
  };

  const handleScheduleVisit = async (params: {
    listing: Listing;
    visitMode: SiteVisitRecord['visitMode'];
    representativeType: SiteVisitRecord['representativeType'];
    representativeName: string;
    scheduledDate: string;
    scheduledTime: string;
    eligibilityCheckId: string;
    govCertificateId?: string;
    handedOverFromBroker: boolean;
    brokerName: string;
    notes?: string;
    openChatAfter?: boolean;
  }) => {
    await createSiteVisit(params);
    const threadId = await handoverThreadToCompanyAgent({
      listing: params.listing,
      companyAgentName: params.representativeName,
      brokerName: params.brokerName,
      scheduledDate: params.scheduledDate,
      scheduledTime: params.scheduledTime,
      visitMode: params.visitMode,
      govCertificateId: params.govCertificateId,
    });
    if (params.openChatAfter) {
      setActiveThreadId(threadId);
      setVisitModalListing(null);
      setChatOpen(true);
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-white text-slate-900 flex flex-col">
        {/* Google Maps Demo Quota Banner (Case A) */}
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single-element Brand wordmark */}
            <button
              type="button"
              onClick={() => setSection('reels')}
              className="whitespace-nowrap shrink-0"
              aria-label="living.com home"
            >
              <LivingLogo />
            </button>

            {/* Zone 2: 5 concise single-line nav links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setSection('reels')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'reels'
                    ? 'text-teal-700 border-teal-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                360 Reels
              </button>
              <button
                type="button"
                onClick={() => setSection('map')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'map'
                    ? 'text-teal-700 border-teal-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Explore Map
              </button>
              <button
                type="button"
                onClick={() => setSection('developers')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'developers'
                    ? 'text-teal-700 border-teal-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Developers
              </button>
              <button
                type="button"
                onClick={() => setSection('transactions')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'transactions'
                    ? 'text-teal-700 border-teal-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Transactions
              </button>
              <button
                type="button"
                onClick={() => setSection('dashboard')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'dashboard'
                    ? 'text-teal-700 border-teal-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Dashboard
              </button>
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-4 py-2 text-xs font-medium text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  title={`Signed in as ${user.email || user.displayName}`}
                >
                  {user.displayName?.split(' ')[0] || 'Account'} · Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          {/* Mobile navigation strip (compact, under 15% viewport height) */}
          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-slate-600">
            {(
              [
                ['reels', '360 Reels'],
                ['map', 'Explore Map'],
                ['developers', 'Developers'],
                ['transactions', 'Transactions'],
                ['dashboard', 'Dashboard'],
              ] as [MainSection, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`whitespace-nowrap shrink-0 ${
                  section === id ? 'text-teal-700 font-semibold' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {authNotice && (
          <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 pt-3">
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-2 rounded-lg">
              {authNotice}
            </div>
          </div>
        )}

        {/* Main Workspace Content */}
        <main className="flex-1 max-w-[1440px] mx-auto w-full px-4 sm:px-6 py-6 space-y-5">
          {/* Browsing Invite Strip for Official WhatsApp Group & Email Newsletter/Ads Permission */}
          {!marketingSubscription && !communityBannerDismissed && (
            <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-800">
                <BellRing className="w-4 h-4 text-teal-700 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <span className="font-semibold text-slate-900">living.com WhatsApp Group &amp; Email Club:</span>{' '}
                  All notifications and promotions go to our official WhatsApp group &amp; email. Join and tick permission if you want newsletters &amp; builder offers.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGuidedModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1"
                >
                  <Compass className="w-3.5 h-3.5 text-teal-700" />
                  <span>Guided Finder</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCommunityModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Join WhatsApp &amp; Email
                </button>
                <button
                  type="button"
                  onClick={() => setCommunityBannerDismissed(true)}
                  className="p-1 text-slate-500 hover:text-slate-900"
                  aria-label="Dismiss WhatsApp group banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {section === 'reels' && (
            <ReelsFeedView
              listings={listings}
              selectedListing={selectedListing}
              onSelectListing={(l) => setSelectedListingId(l.id)}
              filters={filters}
              onChangeFilters={handleApplyMarketplaceFilters}
              onOpenGuidedFinder={() => setGuidedModalOpen(true)}
              onOpenCommunityOptIn={() => setCommunityModalOpen(true)}
              likedListingIds={likedMap}
              savedListingIds={userProfile?.savedListingIds || []}
              onToggleLike={(l) => void handleToggleLike(l)}
              onToggleSave={(l) => void handleToggleSave(l)}
              comments={comments}
              reviews={reviews}
              onSubmitComment={handleSubmitComment}
              onSubmitReview={handleSubmitReview}
              onOpenSiteVisit={(l) => setVisitModalListing(l)}
              onOpenNegotiation={(l) => void handleOpenNegotiation(l)}
              onCustomizeListing={(l) => setCustomizeModalListing(l)}
              onStartFinancing={(l) => {
                setSelectedListingId(l.id);
                setSection('transactions');
              }}
              onViewOnMap={(l) => {
                setSelectedListingId(l.id);
                setSection('map');
              }}
              onSelectDeveloper={(devId) => {
                setSelectedDeveloperFilter(devId);
                setSection('developers');
              }}
              isAuthenticated={Boolean(user)}
              onRequestSignIn={() => void handleSignIn()}
            />
          )}

          {section === 'map' && (
            <ExploreMapView
              listings={listings}
              developers={developers}
              selectedListing={selectedListing}
              filters={filters}
              onChangeFilters={handleApplyMarketplaceFilters}
              onOpenGuidedFinder={() => setGuidedModalOpen(true)}
              onSelectListing={(l) => setSelectedListingId(l.id)}
              onWatch360Reel={(l) => {
                setSelectedListingId(l.id);
                setSection('reels');
              }}
              onBookSiteVisit={(l) => setVisitModalListing(l)}
              onCustomizeListing={(l) => setCustomizeModalListing(l)}
            />
          )}

          {section === 'developers' && (
            <DevelopersDirectoryView
              developers={developers}
              listings={listings}
              selectedDeveloperId={selectedDeveloperFilter}
              onFilterByDeveloper={setSelectedDeveloperFilter}
              onWatchReel={(l) => {
                setSelectedListingId(l.id);
                setSection('reels');
              }}
              onPublishListing={handlePublishListing}
              isAuthenticated={Boolean(user)}
              onRequestSignIn={() => void handleSignIn()}
              openUploadStudioInitially={openUploadStudio}
              onConsumeOpenUploadStudio={() => setOpenUploadStudio(false)}
            />
          )}

          {section === 'transactions' && (
            <TransactionsAndLegalView
              listings={listings}
              selectedListing={selectedListing}
              onSelectListing={(l) => setSelectedListingId(l.id)}
              transactions={transactions}
              legalDocuments={legalDocs}
              tickets={tickets}
              onCreateTransaction={createTransaction}
              onAdvanceTransaction={advanceTransactionStatus}
              onCreateLegalDoc={createLegalDocument}
              onUpdateLegalDoc={updateLegalDocumentStatus}
              onCreateTicket={createManagementTicket}
              onUpdateTicketStatus={updateManagementTicketStatus}
              isAuthenticated={Boolean(user)}
              userDisplayName={user?.displayName || ''}
              onRequestSignIn={() => void handleSignIn()}
            />
          )}

          {section === 'dashboard' && (
            <ZillowDashboardsView
              listings={listings}
              developers={developers}
              savedListingIds={userProfile?.savedListingIds || []}
              transactions={transactions}
              legalDocuments={legalDocs}
              eligibilityChecks={eligibilityChecks}
              siteVisits={siteVisits}
              negotiations={negotiations}
              tickets={tickets}
              customizationRequests={customizationRequests}
              marketingSubscription={marketingSubscription}
              onWatchReel={(l) => {
                setSelectedListingId(l.id);
                setSection('reels');
              }}
              onOpenTransactions={() => setSection('transactions')}
              onOpenChatThread={(threadId) => {
                setActiveThreadId(threadId);
                setChatOpen(true);
              }}
              onOpenCommunityOptIn={() => setCommunityModalOpen(true)}
              onUpdateVisitStatus={updateSiteVisitStatus}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="bg-white border-t border-slate-200 mt-10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <LivingLogo size="sm" />
              <span>Apartment Construction &amp; 360° Video Reel Marketplace</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => setGuidedModalOpen(true)} className="hover:text-slate-900">
                Guided Property Finder
              </button>
              <button type="button" onClick={() => setCommunityModalOpen(true)} className="hover:text-slate-900">
                WhatsApp Group &amp; Email Alerts
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenUploadStudio(true);
                  setSection('developers');
                }}
                className="hover:text-slate-900"
              >
                Builder 360° Upload Studio
              </button>
              <button type="button" onClick={() => setSection('transactions')} className="hover:text-slate-900">
                Escrow &amp; Legal Pipeline
              </button>
              <button type="button" onClick={() => setChatOpen(true)} className="hover:text-slate-900">
                Negotiation Desk
              </button>
            </div>
          </div>
        </footer>

        {/* Floating Quick Access: 24/7 AI Customer Care & Negotiation Room */}
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCareOpen(true)}
            className="px-4 py-3 rounded-full bg-teal-700 hover:bg-teal-800 text-white shadow-lg flex items-center gap-2 text-xs font-medium transition-colors"
            aria-label="Open 24/7 AI customer care"
          >
            <Headphones className="w-4 h-4" />
            <span>24/7 AI Care</span>
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="px-4 py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-lg flex items-center gap-2 text-xs font-medium transition-colors"
            aria-label="Open negotiation chat"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Negotiate ({negotiations.length})</span>
          </button>
        </div>

        {/* Site Visit Scheduling Modal (Gated on Eligibility & Double Verification) */}
        {visitModalListing && (
          <SiteVisitModal
            listing={visitModalListing}
            eligibilityCheck={eligibilityChecks.find((c) => c.listingId === visitModalListing.id)}
            onSaveSoftCopyEligibility={saveSoftCopyEligibilityResult}
            onCompleteGovDoubleVerify={completeGovDoubleVerification}
            onClose={() => setVisitModalListing(null)}
            onSchedule={handleScheduleVisit}
            isAuthenticated={Boolean(user)}
            onRequestSignIn={() => void handleSignIn()}
          />
        )}

        {/* Real-Time In-App Negotiation Chat Drawer (AI Robot Broker -> Company Agent Handover) */}
        <NegotiationChatDrawer
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
          threads={negotiations}
          activeThreadId={activeThreadId}
          onSelectThread={(id) => {
            setBrokerError(null);
            setActiveThreadId(id);
          }}
          messages={threadMessages}
          onSendMessage={handleSendNegotiationMessage}
          onScheduleSiteVisitFromThread={(lid) => {
            const target = listings.find((l) => l.id === lid);
            if (target) setVisitModalListing(target);
          }}
          onProceedToFinancing={(lid) => {
            setSelectedListingId(lid);
            setSection('transactions');
          }}
          brokerReplying={brokerReplying}
          brokerError={brokerError}
          isAuthenticated={Boolean(user)}
          onRequestSignIn={() => void handleSignIn()}
        />

        {/* 24/7 AI Customer Care Chatbot Drawer */}
        <CustomerCareChatDrawer
          isOpen={careOpen}
          onClose={() => setCareOpen(false)}
          activeListing={selectedListing}
          displayName={user?.displayName || undefined}
          isAuthenticated={Boolean(user)}
        />

        {/* Sequential Guided Property Finder Popup (Residential/Commercial -> Buy/Rent -> Subcategory & Spaces) */}
        <GuidedPreferenceModal
          isOpen={guidedModalOpen}
          listings={listings}
          currentFilters={filters}
          onApplyFilters={handleApplyMarketplaceFilters}
          onOpenCommunityOptIn={() => setCommunityModalOpen(true)}
          onClose={closeGuidedModal}
        />

        {/* Property Customization & Construction Agent Email/WhatsApp Chart Sheet Modal */}
        {customizeModalListing && (
          <PropertyCustomizationModal
            listing={customizeModalListing}
            userDisplayName={user?.displayName || undefined}
            userEmail={user?.email || undefined}
            isAuthenticated={Boolean(user)}
            onRequestSignIn={() => void handleSignIn()}
            onSubmitCustomization={createCustomizationRequest}
            onClose={() => setCustomizeModalListing(null)}
          />
        )}

        {/* Official living.com WhatsApp Group & Permission-Gated Email Opt-In Modal */}
        <CommunityOptInModal
          isOpen={communityModalOpen}
          existingSubscription={marketingSubscription}
          defaultName={user?.displayName || undefined}
          defaultEmail={user?.email || undefined}
          isAuthenticated={Boolean(user)}
          onSaveFirestoreSubscription={saveMarketingSubscription}
          onSavedLocal={(sub) => setMarketingSubscription(sub)}
          onClose={() => setCommunityModalOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}
