import {
  LoyaltyPointEvent,
  LoyaltyRewardItem,
  LoyaltyState,
  LoyaltyTierName,
  MemberPositionOption,
  MembershipState,
  MembershipTierDefinition,
  MembershipTierId,
  PaymentPlatform,
} from '../types/marketplace';

export const BUILTIN_MEMBER_POSITIONS: MemberPositionOption[] = [
  { id: 'pos-buyer', title: 'Buyer', category: 'Client', isBuiltIn: true },
  { id: 'pos-broker', title: 'Broker', category: 'Brokerage', isBuiltIn: true },
  { id: 'pos-rental-payer', title: 'Rental Payer', category: 'Client', isBuiltIn: true },
  { id: 'pos-rental-giver', title: 'Rental Giver', category: 'Client', isBuiltIn: true },
  { id: 'pos-builder-agent', title: 'Building Company Agent', category: 'Developer & Ops', isBuiltIn: true },
  { id: 'pos-manager', title: 'Manager', category: 'Developer & Ops', isBuiltIn: true },
  { id: 'pos-architect', title: 'Architect & Engineer', category: 'Developer & Ops', isBuiltIn: true },
  { id: 'pos-investor', title: 'Real Estate Investor', category: 'Client', isBuiltIn: true },
  { id: 'pos-legal', title: 'Legal & Escrow Officer', category: 'Developer & Ops', isBuiltIn: true },
];

export const YOUTUBE_STYLE_MEMBERSHIP_TIERS: MembershipTierDefinition[] = [
  {
    id: 'silver',
    name: 'Silver Explorer',
    monthlyPriceUsd: 9.99,
    badgeLabel: 'Verified Explorer',
    multiplier: 1.5,
    welcomePoints: 500,
    tagline: 'YouTube-style early access & badge identity',
    perks: [
      'Verified Explorer emblem next to your name in 360° Reel comments & chats',
      '48-hour early access to discounted 360° builder drops before public listing',
      '1.5x Loyalty Points multiplier on every site visit, lease, and closing',
      'Monthly member-only AI property market digest & WhatsApp group VIP alerts',
    ],
  },
  {
    id: 'gold',
    name: 'Gold VIP Partner',
    monthlyPriceUsd: 29.99,
    badgeLabel: 'VIP Member',
    multiplier: 2,
    welcomePoints: 1200,
    featured: true,
    tagline: 'Most popular for serious buyers, renters & brokers',
    perks: [
      'Gold VIP badge & priority highlighting on 360° discussions and broker threads',
      '2.0x Loyalty Points multiplier on all property purchases, rentals & ad boosts',
      'Direct priority routing to Senior Building Company Agents + faster Gov verification',
      'Member-exclusive 1.5%–4% developer closing rebates on flagship developments',
    ],
  },
  {
    id: 'platinum',
    name: 'Platinum Builder Circle',
    monthlyPriceUsd: 79.99,
    badgeLabel: 'Pro Partner',
    multiplier: 3,
    welcomePoints: 2500,
    tagline: 'Built for Builders, Managers, Rental Givers & Brokers',
    perks: [
      'Platinum Pro emblem across all listings, 360° reels, and direct negotiation rooms',
      '3.0x Loyalty Points multiplier on every transaction and Paid 360° Reel Ad campaign',
      '$150 monthly included credit toward Spotlight 360° Reel Ad placement & legal reviews',
      'Private live stream walkthroughs with construction directors & dedicated escrow concierge',
    ],
  },
];

export const LOYALTY_REWARDS_CATALOG: LoyaltyRewardItem[] = [
  {
    id: 'rew-legal-150',
    title: '$150 Legal & Escrow Closing Rebate',
    description: 'Applies directly toward deed notarization, legal packet review, or settlement fees.',
    pointsCost: 500,
    usdValue: 150,
    rewardCategory: 'Legal Fee Credit',
  },
  {
    id: 'rew-ad-boost',
    title: 'Spotlight 360° Reel Ad Boost Credit',
    description: 'Promote your property listing or rental tower with 7 days of priority placement.',
    pointsCost: 1000,
    usdValue: 499,
    rewardCategory: '360° Ad Boost',
  },
  {
    id: 'rew-closing-500',
    title: '$500 Purchase or Security Deposit Credit',
    description: 'Instant credit applied toward earnest escrow, down payment, or first month rent.',
    pointsCost: 1800,
    usdValue: 500,
    rewardCategory: 'Closing Rebate',
  },
  {
    id: 'rew-vip-concierge',
    title: 'Zero-Fee Express Closing + Chauffeur Tour Pass',
    description: 'Includes expedited dual-verification desk handling and private in-person architectural tour.',
    pointsCost: 3500,
    usdValue: 1200,
    rewardCategory: 'VIP Concierge',
  },
];

const STORAGE_CUSTOM_POSITIONS = 'living_custom_positions_v1';
const STORAGE_MEMBERSHIP = 'living_membership_state_v1';
const STORAGE_LOYALTY = 'living_loyalty_state_v1';

function getApiBase(): string {
  return ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
}

export function loadLocalCustomPositions(): MemberPositionOption[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_POSITIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getMergedLocalPositions(): MemberPositionOption[] {
  const custom = loadLocalCustomPositions();
  const seen = new Set(BUILTIN_MEMBER_POSITIONS.map((p) => p.title.toLowerCase()));
  const uniqueCustom = custom.filter((p) => !seen.has(p.title.toLowerCase()));
  return [...BUILTIN_MEMBER_POSITIONS, ...uniqueCustom];
}

export async function fetchPositionsFromBackend(): Promise<MemberPositionOption[]> {
  const fallback = getMergedLocalPositions();
  try {
    const resp = await fetch(`${getApiBase()}/api/positions`);
    const ct = resp.headers.get('content-type') || '';
    if (!resp.ok || !ct.includes('application/json')) {
      return fallback;
    }
    const data = (await resp.json()) as { positions?: MemberPositionOption[] };
    if (!Array.isArray(data.positions) || data.positions.length === 0) {
      return fallback;
    }
    const localCustom = loadLocalCustomPositions();
    const serverTitles = new Set(data.positions.map((p) => p.title.toLowerCase()));
    const extraLocal = localCustom.filter((p) => !serverTitles.has(p.title.toLowerCase()));
    return [...data.positions, ...extraLocal];
  } catch {
    return fallback;
  }
}

export async function addBackendPosition(params: {
  title: string;
  category?: MemberPositionOption['category'];
  addedBy?: string;
}): Promise<MemberPositionOption[]> {
  const cleanTitle = params.title.trim().slice(0, 80);
  if (cleanTitle.length < 2) {
    throw new Error('Position title must be at least 2 characters.');
  }

  let backendList: MemberPositionOption[] | null = null;
  try {
    const resp = await fetch(`${getApiBase()}/api/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: cleanTitle,
        category: params.category || 'Custom Backend',
        addedBy: params.addedBy || 'Backend Admin',
      }),
    });
    const ct = resp.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = (await resp.json()) as { error?: string; positions?: MemberPositionOption[] };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not add backend position.');
      }
      if (Array.isArray(data.positions)) {
        backendList = data.positions;
      }
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err;
    }
  }

  const existingLocal = loadLocalCustomPositions();
  if (!backendList) {
    const merged = getMergedLocalPositions();
    const exists = merged.some((p) => p.title.toLowerCase() === cleanTitle.toLowerCase());
    if (!exists) {
      const created: MemberPositionOption = {
        id: `pos-custom-${Date.now().toString(36)}`,
        title: cleanTitle,
        category: params.category || 'Custom Backend',
        isBuiltIn: false,
        addedBy: params.addedBy || 'Backend Admin',
        createdAt: new Date().toISOString(),
      };
      const nextLocal = [...existingLocal, created];
      try {
        localStorage.setItem(STORAGE_CUSTOM_POSITIONS, JSON.stringify(nextLocal));
      } catch {
        // Ignore storage error
      }
    }
    return getMergedLocalPositions();
  }

  const customFromBackend = backendList.filter((p) => !p.isBuiltIn);
  try {
    localStorage.setItem(STORAGE_CUSTOM_POSITIONS, JSON.stringify(customFromBackend));
  } catch {
    // Ignore storage error
  }
  return backendList;
}

export async function deleteBackendPosition(positionId: string): Promise<MemberPositionOption[]> {
  try {
    await fetch(`${getApiBase()}/api/positions/${encodeURIComponent(positionId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Local fallback handles static GitHub Pages
  }
  const filteredLocal = loadLocalCustomPositions().filter((p) => p.id !== positionId);
  try {
    localStorage.setItem(STORAGE_CUSTOM_POSITIONS, JSON.stringify(filteredLocal));
  } catch {
    // Ignore
  }
  return fetchPositionsFromBackend();
}

export function loadMembershipState(): MembershipState {
  try {
    const raw = localStorage.getItem(STORAGE_MEMBERSHIP);
    if (raw) {
      return JSON.parse(raw) as MembershipState;
    }
  } catch {
    // Ignore
  }
  return {
    tierId: 'none',
    tierName: 'Free Member',
    badgeLabel: 'Community Member',
    monthlyPriceUsd: 0,
    memberPosition: 'Buyer',
  };
}

export function saveMembershipState(next: MembershipState): MembershipState {
  try {
    localStorage.setItem(STORAGE_MEMBERSHIP, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getMembershipMultiplier(tierId: MembershipTierId): number {
  const found = YOUTUBE_STYLE_MEMBERSHIP_TIERS.find((t) => t.id === tierId);
  return found ? found.multiplier : 1;
}

export async function enrollPaidMembership(params: {
  tierId: Exclude<MembershipTierId, 'none'>;
  memberPosition: string;
  paymentPlatform: PaymentPlatform;
  email?: string;
}): Promise<{ membership: MembershipState; welcomePoints: number }> {
  const def = YOUTUBE_STYLE_MEMBERSHIP_TIERS.find((t) => t.id === params.tierId);
  if (!def) throw new Error('Invalid membership plan selected.');

  const now = new Date();
  const renewal = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  let refCode = `MEM-${params.tierId.toUpperCase()}-${Date.now().toString().slice(-6)}`;
  let activatedAt = now.toISOString();
  let renewalDate = renewal.toISOString();

  try {
    const resp = await fetch(`${getApiBase()}/api/membership/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const ct = resp.headers.get('content-type') || '';
    if (resp.ok && ct.includes('application/json')) {
      const apiData = (await resp.json()) as {
        referenceCode?: string;
        activatedAt?: string;
        renewalDate?: string;
      };
      if (apiData.referenceCode) refCode = apiData.referenceCode;
      if (apiData.activatedAt) activatedAt = apiData.activatedAt;
      if (apiData.renewalDate) renewalDate = apiData.renewalDate;
    }
  } catch {
    // Static fallback proceeds cleanly
  }

  const state: MembershipState = {
    tierId: def.id,
    tierName: def.name,
    badgeLabel: def.badgeLabel,
    monthlyPriceUsd: def.monthlyPriceUsd,
    activatedAt,
    renewalDate,
    paymentPlatform: params.paymentPlatform,
    referenceCode: refCode,
    memberPosition: params.memberPosition || 'Buyer',
  };
  saveMembershipState(state);
  return { membership: state, welcomePoints: def.welcomePoints };
}

export function loadLoyaltyState(): LoyaltyState {
  try {
    const raw = localStorage.getItem(STORAGE_LOYALTY);
    if (raw) {
      return JSON.parse(raw) as LoyaltyState;
    }
  } catch {
    // Ignore
  }
  return {
    pointsBalance: 250,
    lifetimePointsEarned: 250,
    redeemedRewardCodes: [],
    history: [
      {
        id: 'loy-welcome',
        actionType: 'Community Registration',
        description: 'living.com Welcome Property Explorer Bonus',
        basePoints: 250,
        multiplierApplied: 1,
        pointsDelta: 250,
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export function saveLoyaltyState(next: LoyaltyState): LoyaltyState {
  try {
    localStorage.setItem(STORAGE_LOYALTY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getLoyaltyTierMeta(lifetimePoints: number): {
  tierName: LoyaltyTierName;
  nextTierName: LoyaltyTierName | null;
  nextThreshold: number | null;
  progressPct: number;
} {
  if (lifetimePoints >= 10000) {
    return { tierName: 'Platinum', nextTierName: null, nextThreshold: null, progressPct: 100 };
  }
  if (lifetimePoints >= 4500) {
    return {
      tierName: 'Gold',
      nextTierName: 'Platinum',
      nextThreshold: 10000,
      progressPct: Math.min(100, Math.round(((lifetimePoints - 4500) / 5500) * 100)),
    };
  }
  if (lifetimePoints >= 1500) {
    return {
      tierName: 'Silver',
      nextTierName: 'Gold',
      nextThreshold: 4500,
      progressPct: Math.min(100, Math.round(((lifetimePoints - 1500) / 3000) * 100)),
    };
  }
  return {
    tierName: 'Bronze',
    nextTierName: 'Silver',
    nextThreshold: 1500,
    progressPct: Math.min(100, Math.round((lifetimePoints / 1500) * 100)),
  };
}

export function awardLoyaltyPoints(
  current: LoyaltyState,
  params: {
    actionType: LoyaltyPointEvent['actionType'];
    description: string;
    basePoints: number;
    membershipTierId: MembershipTierId;
    applyMultiplier?: boolean;
  }
): { nextState: LoyaltyState; awardedPoints: number } {
  const multiplier = params.applyMultiplier === false ? 1 : getMembershipMultiplier(params.membershipTierId);
  const earned = Math.max(10, Math.round(params.basePoints * multiplier));
  const event: LoyaltyPointEvent = {
    id: `loy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    actionType: params.actionType,
    description: params.description,
    basePoints: params.basePoints,
    multiplierApplied: multiplier,
    pointsDelta: earned,
    createdAt: new Date().toISOString(),
  };

  const nextState: LoyaltyState = {
    ...current,
    pointsBalance: current.pointsBalance + earned,
    lifetimePointsEarned: current.lifetimePointsEarned + earned,
    history: [event, ...current.history].slice(0, 40),
  };
  saveLoyaltyState(nextState);
  return { nextState, awardedPoints: earned };
}

export function redeemLoyaltyReward(
  current: LoyaltyState,
  reward: LoyaltyRewardItem
): { nextState: LoyaltyState; voucherCode: string } {
  if (current.pointsBalance < reward.pointsCost) {
    throw new Error(`You need ${reward.pointsCost - current.pointsBalance} more points to redeem this reward.`);
  }
  const voucherCode = `LIV-${reward.id.slice(4, 8).toUpperCase()}-${Date.now().toString().slice(-5)}`;
  const event: LoyaltyPointEvent = {
    id: `loy-red-${Date.now().toString(36)}`,
    actionType: 'Reward Redemption',
    description: `Redeemed: ${reward.title} (${voucherCode})`,
    basePoints: reward.pointsCost,
    multiplierApplied: 1,
    pointsDelta: -reward.pointsCost,
    createdAt: new Date().toISOString(),
  };

  const nextState: LoyaltyState = {
    pointsBalance: current.pointsBalance - reward.pointsCost,
    lifetimePointsEarned: current.lifetimePointsEarned,
    redeemedRewardCodes: [
      {
        code: voucherCode,
        rewardTitle: reward.title,
        pointsSpent: reward.pointsCost,
        usdValue: reward.usdValue,
        redeemedAt: new Date().toISOString(),
      },
      ...current.redeemedRewardCodes,
    ].slice(0, 20),
    history: [event, ...current.history].slice(0, 40),
  };
  saveLoyaltyState(nextState);
  return { nextState, voucherCode };
}
