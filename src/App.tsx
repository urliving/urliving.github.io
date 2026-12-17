import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { SEED_DEVELOPERS, SEED_LISTINGS } from './data/marketplaceCatalog';
import { rankMarketplaceListings } from './data/countryPurchaseRules';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  addReelComment,
  advanceTransactionStatus,
  checkUserLikedReel,
  completeGovDoubleVerification,
  createCustomizationRequest,
  createLegalDocument,
  createManagementTicket,
  createOrUpdateBrokerBargain,
  createPaidReelAd,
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
  subscribeBrokerBargains,
  subscribeCustomizationRequests,
  subscribeEligibilityChecks,
  subscribeLegalDocuments,
  subscribeManagementTickets,
  subscribeMarketingSubscription,
  subscribeNegotiations,
  subscribePaidReelAds,
  subscribeSiteVisits,
  subscribeThreadMessages,
  subscribeTransactions,
  syncUserProfile,
  toggleReelLike,
  toggleSavedListing,
  updateLegalDocumentStatus,
  updateManagementTicketStatus,
  updateSiteVisitStatus,
  updateUserMemberAccount,
} from './services/firestoreService';
import { requestAiRobotBrokerReply } from './services/aiService';
import {
  addBackendPosition,
  awardLoyaltyPoints,
  deleteBackendPosition,
  enrollPaidMembership,
  fetchPositionsFromBackend,
  getMergedLocalPositions,
  getMembershipMultiplier,
  loadLoyaltyState,
  loadMembershipState,
  redeemLoyaltyReward,
  saveMembershipState,
} from './services/memberAndLoyaltyService';
import {
  BrokerBargainRecord,
  CustomizationRequestRecord,
  Developer,
  EligibilityCheckRecord,
  LegalDocumentRecord,
  Listing,
  LoyaltyPointEvent,
  LoyaltyRewardItem,
  LoyaltyState,
  ManagementTicket,
  MarketingSubscriptionRecord,
  MemberPositionOption,
  MembershipState,
  MembershipTierId,
  NegotiationMessage,
  NegotiationThread,
  PaidReelAdRecord,
  PaymentPlatform,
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
import { ZillowSearchHero } from './components/ZillowSearchHero';
import { RankedPropertyGrid } from './components/RankedPropertyGrid';
import { ReelsFeedView } from './components/ReelsFeedView';
import { ExploreMapView } from './components/ExploreMapView';
import { DevelopersDirectoryView } from './components/DevelopersDirectoryView';
import { TransactionsAndLegalView } from './components/TransactionsAndLegalView';
import { ZillowDashboardsView } from './components/ZillowDashboardsView';
import { ZillowStyleFooter } from './components/ZillowStyleFooter';
import { SiteVisitModal } from './components/SiteVisitModal';
import { NegotiationChatDrawer } from './components/NegotiationChatDrawer';
import { CustomerCareChatDrawer } from './components/CustomerCareChatDrawer';
import { GuidedPreferenceModal } from './components/GuidedPreferenceModal';
import { EasyFinderSideTab } from './components/EasyFinderSideTab';
import { PropertyCustomizationModal } from './components/PropertyCustomizationModal';
import {
  CommunityOptInModal,
  loadLocalCommunitySubscription,
} from './components/CommunityOptInModal';
import { MembershipAndLoyaltyHub } from './components/MembershipAndLoyaltyHub';
import { LivingLogo } from './components/LivingLogo';
import { GlobalLocaleBar } from './components/GlobalLocaleBar';
import { LocaleProvider, useLocale } from './contexts/LocaleContext';
import {
  BadgeCheck,
  BellRing,
  Coins,
  Compass,
  Crown,
  Headphones,
  LayoutGrid,
  Map as MapIcon,
  MessageCircle,
  X,
} from 'lucide-react';

type MainSection = 'discover' | 'buy' | 'builders' | 'myhome';
type DiscoverMode = 'ranked' | 'map';

function MarketplaceShell() {
  const { languageInfo } = useLocale();
  const [section, setSection] = useState<MainSection>('discover');
  const [discoverMode, setDiscoverMode] = useState<DiscoverMode>('ranked');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [developers, setDevelopers] = useState<Developer[]>(SEED_DEVELOPERS);
  const [listings, setListings] = useState<Listing[]>(SEED_LISTINGS);
  const [paidReelAds, setPaidReelAds] = useState<PaidReelAdRecord[]>([]);
  const [brokerBargains, setBrokerBargains] = useState<BrokerBargainRecord[]>([]);
  const [selectedListingId, setSelectedListingId] = useState<string>(SEED_LISTINGS[0].id);
  const [selectedDeveloperFilter, setSelectedDeveloperFilter] = useState<string | null>(null);
  const [openUploadStudio, setOpenUploadStudio] = useState(false);
  const [filters, setFilters] = useState<MarketplaceFilterState>(DEFAULT_MARKETPLACE_FILTERS);
  const [compareIds, setCompareIds] = useState<string[]>([]);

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

  // Modals & Drawers — Search Popup opens automatically on page launch
  const [guidedModalOpen, setGuidedModalOpen] = useState<boolean>(true);
  const [customizeModalListing, setCustomizeModalListing] = useState<Listing | null>(null);
  const [communityModalOpen, setCommunityModalOpen] = useState(false);
  const [membershipHubOpen, setMembershipHubOpen] = useState(false);
  const [membershipHubTab, setMembershipHubTab] = useState<'membership' | 'loyalty' | 'positions'>('membership');
  const [communityBannerDismissed, setCommunityBannerDismissed] = useState(false);
  const [visitModalListing, setVisitModalListing] = useState<Listing | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [careOpen, setCareOpen] = useState(false);
  const [brokerReplying, setBrokerReplying] = useState(false);
  const [brokerError, setBrokerError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Roles Dropdown Directory (Backend Manual Add), Paid Membership & Sales Loyalty Points
  const [positions, setPositions] = useState<MemberPositionOption[]>(() => getMergedLocalPositions());
  const [membership, setMembership] = useState<MembershipState>(() => loadMembershipState());
  const [loyalty, setLoyalty] = useState<LoyaltyState>(() => loadLoyaltyState());
  const [loyaltyToast, setLoyaltyToast] = useState<string | null>(null);

  const reelTheaterRef = useRef<HTMLDivElement | null>(null);
  const discoverResultsRef = useRef<HTMLDivElement | null>(null);

  // Merge active paid 360° reel ads into listings and rank globally (Discounts 1st -> High-Selling/Promoted 2nd)
  const effectiveListings = useMemo(() => {
    const adByListingId: Record<string, PaidReelAdRecord> = {};
    paidReelAds.forEach((ad) => {
      if (ad.status === 'Paid & Active' && !adByListingId[ad.listingId]) {
        adByListingId[ad.listingId] = ad;
      }
    });

    const enriched = listings.map((l) => {
      const ad = adByListingId[l.id];
      if (!ad) return l;
      return {
        ...l,
        isPromotedAd: true,
        adTier: ad.adTier,
        offerHeadline: l.offerHeadline || ad.offerHeadline,
      };
    });

    return rankMarketplaceListings(enriched);
  }, [listings, paidReelAds]);

  const filteredRankedListings = useMemo(
    () => effectiveListings.filter((item) => matchesMarketplaceFilters(item, filters)),
    [effectiveListings, filters]
  );

  const selectedListing =
    effectiveListings.find((l) => l.id === selectedListingId) ||
    filteredRankedListings[0] ||
    effectiveListings[0] ||
    SEED_LISTINGS[0];

  const handleApplyMarketplaceFilters = (nextFilters: MarketplaceFilterState) => {
    setFilters(nextFilters);
    const currentStillMatches = matchesMarketplaceFilters(selectedListing, nextFilters);
    if (!currentStillMatches) {
      const firstMatch = effectiveListings.find((l) => matchesMarketplaceFilters(l, nextFilters));
      if (firstMatch) setSelectedListingId(firstMatch.id);
    }
  };

  const handleToggleCompare = (listingId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(listingId)) return prev.filter((id) => id !== listingId);
      if (prev.length >= 3) return [...prev.slice(1), listingId];
      return [...prev, listingId];
    });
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

  // Load backend positions directory (/api/positions + built-in roles)
  useEffect(() => {
    let active = true;
    void fetchPositionsFromBackend().then((list) => {
      if (active) setPositions(list);
    });
    return () => {
      active = false;
    };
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
          if (profile) {
            setUserProfile(profile);
            if (profile.memberPosition) {
              setMembership((prev) =>
                saveMembershipState({ ...prev, memberPosition: profile.memberPosition! })
              );
            }
          }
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
        setBrokerBargains([]);
      }
    });
    return unsub;
  }, []);

  // Subscribe to public Paid 360° Reel Ads & load published builders/listings
  useEffect(() => {
    const unsubAds = subscribePaidReelAds(setPaidReelAds);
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
      unsubAds();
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
    const unsubBargains = subscribeBrokerBargains(uid, setBrokerBargains);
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
      unsubBargains();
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

  const triggerLoyaltyReward = (
    actionType: LoyaltyPointEvent['actionType'],
    description: string,
    basePoints: number,
    applyMultiplier = true
  ) => {
    const { nextState, awardedPoints } = awardLoyaltyPoints(loyalty, {
      actionType,
      description,
      basePoints,
      membershipTierId: membership.tierId,
      applyMultiplier,
    });
    setLoyalty(nextState);
    setLoyaltyToast(`+${awardedPoints.toLocaleString()} Loyalty Points earned (${actionType})`);
    setTimeout(() => setLoyaltyToast(null), 5000);
    if (user?.uid) {
      void updateUserMemberAccount(user.uid, {
        loyaltyPoints: nextState.pointsBalance,
        lifetimePointsEarned: nextState.lifetimePointsEarned,
      });
    }
    return awardedPoints;
  };

  const handleSelectPosition = async (positionTitle: string) => {
    const updated = saveMembershipState({ ...membership, memberPosition: positionTitle });
    setMembership(updated);
    if (user?.uid) {
      await updateUserMemberAccount(user.uid, { memberPosition: positionTitle });
    }
  };

  const handleAddBackendPosition = async (params: {
    title: string;
    category: MemberPositionOption['category'];
  }) => {
    const updatedList = await addBackendPosition({
      title: params.title,
      category: params.category,
      addedBy: user?.displayName || 'Backend Operator',
    });
    setPositions(updatedList);
    await handleSelectPosition(params.title.trim());
  };

  const handleDeleteBackendPosition = async (id: string) => {
    const updatedList = await deleteBackendPosition(id);
    setPositions(updatedList);
  };

  const handleActivateMembership = async (
    tierId: Exclude<MembershipTierId, 'none'>,
    paymentPlatform: PaymentPlatform
  ) => {
    const { membership: nextMem, welcomePoints } = await enrollPaidMembership({
      tierId,
      memberPosition: membership.memberPosition,
      paymentPlatform,
      email: user?.email || undefined,
    });
    setMembership(nextMem);
    const { nextState, awardedPoints } = awardLoyaltyPoints(loyalty, {
      actionType: 'Membership Activation',
      description: `Activated ${nextMem.tierName} via ${paymentPlatform}`,
      basePoints: welcomePoints,
      membershipTierId: tierId,
      applyMultiplier: false,
    });
    setLoyalty(nextState);
    setLoyaltyToast(
      `${nextMem.tierName} active · +${awardedPoints.toLocaleString()} Loyalty Points credited!`
    );
    setTimeout(() => setLoyaltyToast(null), 5000);
    if (user?.uid) {
      await updateUserMemberAccount(user.uid, {
        memberPosition: nextMem.memberPosition,
        membershipTier: nextMem.tierId,
        membershipStatus: 'Active Paid Member',
        loyaltyPoints: nextState.pointsBalance,
        lifetimePointsEarned: nextState.lifetimePointsEarned,
      });
    }
  };

  const handleRedeemLoyaltyReward = (reward: LoyaltyRewardItem) => {
    const { nextState } = redeemLoyaltyReward(loyalty, reward);
    setLoyalty(nextState);
    if (user?.uid) {
      void updateUserMemberAccount(user.uid, {
        loyaltyPoints: nextState.pointsBalance,
      });
    }
  };

  const handleSignIn = async () => {
    try {
      setAuthNotice(null);
      await signInWithGoogle();
      // Prompt registered user to confirm role dropdown & inspect YouTube-style Membership Push
      setMembershipHubTab('positions');
      setMembershipHubOpen(true);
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
    setSection('discover');
    setDiscoverMode('ranked');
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

  const handleEscalateToBuilderAgent = async (listing: Listing, note: string) => {
    const agentName = listing.companyAgentName || `${listing.developerName} Direct Specialist`;
    const threadId = await handoverThreadToCompanyAgent({
      listing,
      companyAgentName: agentName,
      brokerName: listing.freelanceBrokerName || 'AI Robot Agent',
      scheduledDate: new Date().toISOString().slice(0, 10),
      scheduledTime: 'Immediate Escalation',
      visitMode: 'Live 360 Guided Tour',
      govCertificateId: note,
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

    const listingForThread = effectiveListings.find((l) => l.id === thread.listingId);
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
        preferredLanguageName: languageInfo.name,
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
        senderNameOverride: `${thread.representativeName} (AI Robot Agent)`,
      });
    } catch (err) {
      setBrokerError(
        err instanceof Error ? err.message : 'AI Robot Agent failed to respond.'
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
  }): Promise<string> => {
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
    triggerLoyaltyReward(
      'Site Visit Scheduled',
      `${params.listing.buildingName} (${params.visitMode})`,
      400
    );
    setActiveThreadId(threadId);
    return threadId;
  };

  const handleCreateTransactionWithLoyalty = async (
    params: Parameters<typeof createTransaction>[0]
  ): Promise<string> => {
    const txId = await createTransaction(params);
    const basePts =
      params.transactionType === 'purchase'
        ? 2500
        : params.transactionType === 'rent'
        ? 1200
        : 800;
    const actionType =
      params.transactionType === 'purchase'
        ? 'Property Purchase'
        : params.transactionType === 'rent'
        ? 'Rental Closing'
        : 'Paid 360° Reel Ad';
    triggerLoyaltyReward(actionType, `${params.listing.title} · ${params.paymentStage}`, basePts);
    return txId;
  };

  const handleHireBrokerWithLoyalty = async (
    params: Parameters<typeof createOrUpdateBrokerBargain>[0]
  ) => {
    const res = await createOrUpdateBrokerBargain(params);
    triggerLoyaltyReward('Broker Bargain Hire', `${params.listing.buildingName} 1.5% Fixed Fee`, 600);
    return res;
  };

  const handleLaunchPaidReelAdWithLoyalty = async (
    params: Parameters<typeof createPaidReelAd>[0]
  ) => {
    const res = await createPaidReelAd(params);
    triggerLoyaltyReward('Paid 360° Reel Ad', `${params.listing.buildingName} (${params.adTier})`, 800);
    return res;
  };

  const jumpToReelPlayer = (listing: Listing) => {
    setSelectedListingId(listing.id);
    setSection('discover');
    setDiscoverMode('ranked');
    setTimeout(() => {
      reelTheaterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-white text-slate-900 flex flex-col">
        {/* Google Maps Demo Quota Banner */}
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

        {/* Architectural 3-Zone Top Bar */}
        <header className="bg-white border-b border-stone-200 sticky top-0 z-40">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => {
                setSection('discover');
                setDiscoverMode('ranked');
              }}
              className="whitespace-nowrap shrink-0"
              aria-label="living.com home"
            >
              <LivingLogo />
            </button>

            {/* Zone 2: 4 Clean Navigation Links */}
            <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-stone-600">
              {(
                [
                  { id: 'discover', label: 'Discover' },
                  { id: 'buy', label: 'Buy & Close' },
                  { id: 'builders', label: 'Builders & Ads' },
                  { id: 'myhome', label: 'My Home' },
                ] as { id: MainSection; label: string }[]
              ).map((navItem) => (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setSection(navItem.id)}
                  className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                    section === navItem.id
                      ? 'text-emerald-900 border-emerald-800'
                      : 'border-transparent hover:text-stone-950'
                  }`}
                >
                  {navItem.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: Membership / Loyalty & Primary Account Action */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMembershipHubTab(membership.tierId === 'none' ? 'membership' : 'loyalty');
                  setMembershipHubOpen(true);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-950 bg-[#FAF8F5] border border-stone-300 hover:border-emerald-800 rounded-xl transition-colors whitespace-nowrap min-h-[38px]"
                title="Manage Membership, Role Position & Loyalty Points"
              >
                <Crown className="w-3.5 h-3.5 text-amber-700" />
                <span className="font-mono tabular-nums">{loyalty.pointsBalance.toLocaleString()} pts</span>
                <span className="text-stone-300">|</span>
                <span>{membership.tierId === 'none' ? 'Join VIP' : membership.badgeLabel}</span>
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-4 py-2 text-xs font-semibold text-stone-950 border border-stone-300 rounded-xl hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  title={`Signed in as ${user.email || user.displayName} (${membership.memberPosition})`}
                >
                  {user.displayName?.split(' ')[0] || 'Account'} ({membership.memberPosition}) · Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-xl hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  Register / Sign In
                </button>
              )}
            </div>
          </div>

          {/* Compact Mobile Navigation Bar */}
          <div className="md:hidden border-t border-stone-100 px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-semibold text-stone-600">
            {(
              [
                ['discover', 'Discover'],
                ['buy', 'Buy & Close'],
                ['builders', 'Builders & Ads'],
                ['myhome', 'My Home'],
              ] as [MainSection, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  section === id ? 'text-emerald-900 font-bold' : 'text-stone-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <GlobalLocaleBar />

        {loyaltyToast && (
          <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 pt-3">
            <div className="bg-emerald-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                <span>{loyaltyToast}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setMembershipHubTab('loyalty');
                  setMembershipHubOpen(true);
                }}
                className="underline text-amber-200 hover:text-white shrink-0"
              >
                Redeem Rewards
              </button>
            </div>
          </div>
        )}

        {authNotice && (
          <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 pt-3">
            <div className="bg-amber-50 border border-amber-200 text-amber-950 text-xs px-4 py-2 rounded-lg">
              {authNotice}
            </div>
          </div>
        )}

        {/* Main Workspace Content */}
        <main className="flex-1 max-w-[1440px] mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
          {/* WhatsApp Group, Role & VIP Membership Strip */}
          {!marketingSubscription && !communityBannerDismissed && (
            <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs text-stone-800">
                <BellRing className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <span className="font-semibold text-stone-950">living.com Member &amp; Loyalty Club:</span>{' '}
                  Register your role ({membership.memberPosition}), earn +300 Loyalty Points, and unlock Channel VIP perks.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGuidedModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg flex items-center gap-1"
                >
                  <Compass className="w-3.5 h-3.5 text-emerald-800" />
                  <span>Easy Finder</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCommunityModalOpen(true)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
                >
                  Register &amp; Join Club
                </button>
                <button
                  type="button"
                  onClick={() => setCommunityBannerDismissed(true)}
                  className="p-1 text-stone-500 hover:text-stone-950"
                  aria-label="Dismiss club banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE 1: DISCOVER (Zillow Search Hero + Ranked Deals Grid + 360° Theater / Split Map) */}
          {section === 'discover' && (
            <div className="space-y-6">
              {!guidedModalOpen && (
                <EasyFinderSideTab
                  filters={filters}
                  totalMatching={filteredRankedListings.length}
                  onChangeFilters={handleApplyMarketplaceFilters}
                  onOpenPopupWizard={() => setGuidedModalOpen(true)}
                  onApplyAndScroll={() =>
                    discoverResultsRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    })
                  }
                />
              )}

              <ZillowSearchHero
                listings={effectiveListings}
                filters={filters}
                totalMatching={filteredRankedListings.length}
                selectedPosition={membership.memberPosition}
                loyaltyPoints={loyalty.pointsBalance}
                onChangeFilters={handleApplyMarketplaceFilters}
                onSelectListingAndScroll={(l) => jumpToReelPlayer(l)}
                onOpenGuidedWizard={() => setGuidedModalOpen(true)}
                onSwitchToMap={() => {
                  setDiscoverMode('map');
                  discoverResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onOpenMembershipHub={() => {
                  setMembershipHubTab('membership');
                  setMembershipHubOpen(true);
                }}
                onJumpToStep={(target) => {
                  if (target === 'buy') setSection('buy');
                  else if (target === 'ads') setSection('builders');
                  else discoverResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />

              {/* Clean View Toggle: Ranked Deals & 360° Tour vs Split Map & List */}
              <div
                ref={discoverResultsRef}
                className="flex flex-wrap items-center justify-between gap-3 pt-1"
              >
                <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200">
                  <button
                    type="button"
                    onClick={() => setDiscoverMode('ranked')}
                    className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 min-h-[40px] ${
                      discoverMode === 'ranked'
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4 text-emerald-800" />
                    <span>Ranked Offers &amp; 360° Tour ({filteredRankedListings.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscoverMode('map')}
                    className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 min-h-[40px] ${
                      discoverMode === 'map'
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    <MapIcon className="w-4 h-4 text-emerald-800" />
                    <span>Interactive Split Map &amp; List</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMembershipHubTab('membership');
                      setMembershipHubOpen(true);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl min-h-[40px] flex items-center gap-1.5"
                  >
                    <BadgeCheck className="w-4 h-4 text-emerald-800" />
                    <span>VIP Membership &amp; Rewards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuidedModalOpen(true)}
                    className="px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl min-h-[40px]"
                  >
                    Open Easy Finder Popup
                  </button>
                </div>
              </div>

              {discoverMode === 'ranked' ? (
                <div className="space-y-8">
                  <RankedPropertyGrid
                    listings={filteredRankedListings}
                    selectedListingId={selectedListing.id}
                    savedListingIds={userProfile?.savedListingIds || []}
                    compareListingIds={compareIds}
                    pointsMultiplier={getMembershipMultiplier(membership.tierId)}
                    onToggleCompare={handleToggleCompare}
                    onClearCompare={() => setCompareIds([])}
                    onToggleSave={(l) => void handleToggleSave(l)}
                    onWatch360Reel={(l) => jumpToReelPlayer(l)}
                    onStartPurchasePlan={(l) => {
                      setSelectedListingId(l.id);
                      setSection('buy');
                    }}
                  />

                  <div ref={reelTheaterRef} className="pt-2">
                    <ReelsFeedView
                      listings={effectiveListings}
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
                        setSection('buy');
                      }}
                      onViewOnMap={(l) => {
                        setSelectedListingId(l.id);
                        setDiscoverMode('map');
                      }}
                      onSelectDeveloper={(devId) => {
                        setSelectedDeveloperFilter(devId);
                        setSection('builders');
                      }}
                      isAuthenticated={Boolean(user)}
                      memberBadgeLabel={
                        membership.tierId === 'none' ? undefined : membership.badgeLabel
                      }
                      selectedPosition={membership.memberPosition}
                      onRequestSignIn={() => void handleSignIn()}
                    />
                  </div>
                </div>
              ) : (
                <ExploreMapView
                  listings={effectiveListings}
                  developers={developers}
                  selectedListing={selectedListing}
                  filters={filters}
                  onChangeFilters={handleApplyMarketplaceFilters}
                  onOpenGuidedFinder={() => setGuidedModalOpen(true)}
                  onSelectListing={(l) => setSelectedListingId(l.id)}
                  onWatch360Reel={(l) => jumpToReelPlayer(l)}
                  onBookSiteVisit={(l) => setVisitModalListing(l)}
                  onCustomizeListing={(l) => setCustomizeModalListing(l)}
                />
              )}
            </div>
          )}

          {/* PAGE 2: BUY & CLOSE (3 Plans, Country Rules, Soft-Copy Upload, Gov Verify, Bank Dispatch, 1.5% Broker) */}
          {section === 'buy' && (
            <TransactionsAndLegalView
              listings={effectiveListings}
              selectedListing={selectedListing}
              onSelectListing={(l) => setSelectedListingId(l.id)}
              transactions={transactions}
              legalDocuments={legalDocs}
              tickets={tickets}
              eligibilityChecks={eligibilityChecks}
              brokerBargains={brokerBargains}
              onSaveSoftCopyEligibility={saveSoftCopyEligibilityResult}
              onCompleteGovDoubleVerify={completeGovDoubleVerification}
              onHireBrokerBargain={handleHireBrokerWithLoyalty}
              onEscalateToBuilderAgent={handleEscalateToBuilderAgent}
              onCreateTransaction={handleCreateTransactionWithLoyalty}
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

          {/* PAGE 3: BUILDERS & PAID 360° REEL ADS */}
          {section === 'builders' && (
            <DevelopersDirectoryView
              developers={developers}
              listings={effectiveListings}
              paidReelAds={paidReelAds}
              selectedDeveloperId={selectedDeveloperFilter}
              onFilterByDeveloper={setSelectedDeveloperFilter}
              onWatchReel={(l) => jumpToReelPlayer(l)}
              onPublishListing={handlePublishListing}
              onLaunchPaidReelAd={handleLaunchPaidReelAdWithLoyalty}
              isAuthenticated={Boolean(user)}
              onRequestSignIn={() => void handleSignIn()}
              openUploadStudioInitially={openUploadStudio}
              onConsumeOpenUploadStudio={() => setOpenUploadStudio(false)}
            />
          )}

          {/* PAGE 4: MY HOME (Dashboards, Saved, Zestimates, Membership & Loyalty) */}
          {section === 'myhome' && (
            <ZillowDashboardsView
              listings={effectiveListings}
              developers={developers}
              savedListingIds={userProfile?.savedListingIds || []}
              transactions={transactions}
              legalDocuments={legalDocs}
              eligibilityChecks={eligibilityChecks}
              siteVisits={siteVisits}
              negotiations={negotiations}
              tickets={tickets}
              customizationRequests={customizationRequests}
              paidReelAds={paidReelAds}
              brokerBargains={brokerBargains}
              marketingSubscription={marketingSubscription}
              positions={positions}
              selectedPosition={membership.memberPosition}
              membership={membership}
              loyalty={loyalty}
              userName={user?.displayName || undefined}
              userEmail={user?.email || undefined}
              isAuthenticated={Boolean(user)}
              onSelectPosition={handleSelectPosition}
              onAddBackendPosition={handleAddBackendPosition}
              onDeleteBackendPosition={handleDeleteBackendPosition}
              onActivateMembership={handleActivateMembership}
              onRedeemReward={handleRedeemLoyaltyReward}
              onRequestSignIn={() => void handleSignIn()}
              onWatchReel={(l) => jumpToReelPlayer(l)}
              onOpenTransactions={() => setSection('buy')}
              onOpenChatThread={(threadId) => {
                setActiveThreadId(threadId);
                setChatOpen(true);
              }}
              onOpenCommunityOptIn={() => setCommunityModalOpen(true)}
              onUpdateVisitStatus={updateSiteVisitStatus}
            />
          )}
        </main>

        {/* Full Zillow-Adapted Footer + Architectural Skyline */}
        <ZillowStyleFooter
          onFilterCity={(cityName) => {
            handleApplyMarketplaceFilters({ ...filters, searchQuery: cityName });
            setSection('discover');
            setDiscoverMode('ranked');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onFilterDiscountsOnly={() => {
            handleApplyMarketplaceFilters({ ...filters, onlyDiscounts: true });
            setSection('discover');
            setDiscoverMode('ranked');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateSection={(sec) => {
            setSection(sec);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenGuidedWizard={() => setGuidedModalOpen(true)}
          onOpenCommunityOptIn={() => setCommunityModalOpen(true)}
          onOpenNegotiationDesk={() => setChatOpen(true)}
          onOpenUploadStudio={() => {
            setOpenUploadStudio(true);
            setSection('builders');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Floating Quick Access: 24/7 AI Customer Care & Negotiation Room */}
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCareOpen(true)}
            className="px-4 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white shadow-lg flex items-center gap-2 text-xs font-semibold transition-colors min-h-[44px]"
            aria-label="Open 24/7 AI customer care"
          >
            <Headphones className="w-4 h-4" />
            <span>24/7 AI Care</span>
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="px-4 py-3 rounded-xl bg-stone-950 hover:bg-stone-800 text-white shadow-lg flex items-center gap-2 text-xs font-semibold transition-colors min-h-[44px]"
            aria-label="Open negotiation chat"
          >
            <MessageCircle className="w-4 h-4" />
            <span>AI &amp; Builder Chat ({negotiations.length})</span>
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
            onOpenHandoverChat={(threadId) => {
              setActiveThreadId(threadId);
              setChatOpen(true);
            }}
            isAuthenticated={Boolean(user)}
            onRequestSignIn={() => void handleSignIn()}
          />
        )}

        {/* Real-Time In-App Negotiation Chat Drawer (AI Robot Agent -> Builder Company Agent + Human Broker 1.5% Option) */}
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
            const target = effectiveListings.find((l) => l.id === lid);
            if (target) setVisitModalListing(target);
          }}
          onProceedToFinancing={(lid) => {
            setSelectedListingId(lid);
            setSection('buy');
          }}
          onHireHumanBroker={(lid) => {
            setSelectedListingId(lid);
            setSection('buy');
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

        {/* Sequential Guided Property Finder Popup (Step 1: Zillow Search Bar -> Buy/Rent -> Building & Rooms) */}
        <GuidedPreferenceModal
          isOpen={guidedModalOpen}
          listings={effectiveListings}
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

        {/* Official living.com Registration Role, WhatsApp Club & Membership Push Modal */}
        <CommunityOptInModal
          isOpen={communityModalOpen}
          existingSubscription={marketingSubscription}
          defaultName={user?.displayName || undefined}
          defaultEmail={user?.email || undefined}
          isAuthenticated={Boolean(user)}
          positions={positions}
          selectedPosition={membership.memberPosition}
          membership={membership}
          onSelectPosition={handleSelectPosition}
          onAddBackendPosition={handleAddBackendPosition}
          onActivateMembership={handleActivateMembership}
          onSaveFirestoreSubscription={saveMarketingSubscription}
          onSavedLocal={(sub, pts) => {
            setMarketingSubscription(sub);
            triggerLoyaltyReward(
              'Community Registration',
              `Registered as ${sub.memberPosition || 'Member'}`,
              pts,
              false
            );
          }}
          onClose={() => setCommunityModalOpen(false)}
        />

        {/* YouTube-Style Membership Push, Sales Loyalty Points & Backend Position Manager Modal */}
        <MembershipAndLoyaltyHub
          mode="modal"
          isOpen={membershipHubOpen}
          initialTab={membershipHubTab}
          userName={user?.displayName || undefined}
          userEmail={user?.email || undefined}
          isAuthenticated={Boolean(user)}
          positions={positions}
          selectedPosition={membership.memberPosition}
          membership={membership}
          loyalty={loyalty}
          onSelectPosition={handleSelectPosition}
          onAddBackendPosition={handleAddBackendPosition}
          onDeleteBackendPosition={handleDeleteBackendPosition}
          onActivateMembership={handleActivateMembership}
          onRedeemReward={handleRedeemLoyaltyReward}
          onRequestSignIn={() => void handleSignIn()}
          onClose={() => setMembershipHubOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <LocaleProvider>
      <MarketplaceShell />
    </LocaleProvider>
  );
}
