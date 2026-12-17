import React, { useState } from 'react';
import {
  Award,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  LoyaltyRewardItem,
  LoyaltyState,
  MemberPositionOption,
  MembershipState,
  MembershipTierId,
  PaymentPlatform,
} from '../types/marketplace';
import {
  LOYALTY_REWARDS_CATALOG,
  YOUTUBE_STYLE_MEMBERSHIP_TIERS,
  getLoyaltyTierMeta,
  getMembershipMultiplier,
} from '../services/memberAndLoyaltyService';

interface MembershipAndLoyaltyHubProps {
  mode: 'embedded' | 'modal';
  isOpen?: boolean;
  initialTab?: 'membership' | 'loyalty' | 'positions';
  userName?: string;
  userEmail?: string;
  isAuthenticated: boolean;
  positions: MemberPositionOption[];
  selectedPosition: string;
  membership: MembershipState;
  loyalty: LoyaltyState;
  onSelectPosition: (positionTitle: string) => Promise<void> | void;
  onAddBackendPosition: (params: {
    title: string;
    category: MemberPositionOption['category'];
  }) => Promise<void>;
  onDeleteBackendPosition?: (id: string) => Promise<void>;
  onActivateMembership: (
    tierId: Exclude<MembershipTierId, 'none'>,
    paymentPlatform: PaymentPlatform
  ) => Promise<void>;
  onRedeemReward: (reward: LoyaltyRewardItem) => void;
  onRequestSignIn: () => void;
  onClose?: () => void;
}

const PAYMENT_OPTIONS: PaymentPlatform[] = [
  'Stripe',
  'Apple Pay',
  'Wise',
  'PayPal',
  'Revolut',
  'Wire / ACH',
  'USDC Escrow',
];

export const MembershipAndLoyaltyHub: React.FC<MembershipAndLoyaltyHubProps> = ({
  mode,
  isOpen = true,
  initialTab = 'membership',
  userName,
  userEmail,
  isAuthenticated,
  positions,
  selectedPosition,
  membership,
  loyalty,
  onSelectPosition,
  onAddBackendPosition,
  onDeleteBackendPosition,
  onActivateMembership,
  onRedeemReward,
  onRequestSignIn,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'membership' | 'loyalty' | 'positions'>(initialTab);
  const [paymentPlatform, setPaymentPlatform] = useState<PaymentPlatform>('Stripe');
  const [enrollingTier, setEnrollingTier] = useState<Exclude<MembershipTierId, 'none'> | null>(null);
  const [enrollNotice, setEnrollNotice] = useState<string | null>(null);
  const [rewardNotice, setRewardNotice] = useState<string | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);

  // Backend Manual Position Addition Form
  const [newPosTitle, setNewPosTitle] = useState('');
  const [newPosCategory, setNewPosCategory] =
    useState<MemberPositionOption['category']>('Custom Backend');
  const [addingPosition, setAddingPosition] = useState(false);
  const [positionError, setPositionError] = useState<string | null>(null);
  const [positionSuccess, setPositionSuccess] = useState<string | null>(null);

  if (mode === 'modal' && !isOpen) return null;

  const tierMeta = getLoyaltyTierMeta(loyalty.lifetimePointsEarned);
  const currentMultiplier = getMembershipMultiplier(membership.tierId);
  const displayUser = userName || (userEmail ? userEmail.split('@')[0] : 'living.com Member');

  const handleJoinTier = async (tierId: Exclude<MembershipTierId, 'none'>) => {
    setEnrollNotice(null);
    setEnrollingTier(tierId);
    try {
      await onActivateMembership(tierId, paymentPlatform);
      const def = YOUTUBE_STYLE_MEMBERSHIP_TIERS.find((t) => t.id === tierId);
      setEnrollNotice(
        `${def?.name} activated via ${paymentPlatform}. Your verified member badge and +${def?.welcomePoints} Loyalty Points are now active.`
      );
    } finally {
      setEnrollingTier(null);
    }
  };

  const handleCreateBackendPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setPositionError(null);
    setPositionSuccess(null);
    const trimmed = newPosTitle.trim();
    if (trimmed.length < 2) {
      setPositionError('Please enter a position title (at least 2 characters).');
      return;
    }
    setAddingPosition(true);
    try {
      await onAddBackendPosition({ title: trimmed, category: newPosCategory });
      setPositionSuccess(
        `Added "${trimmed}" to the backend Position Directory and selected it for all registration dropdowns.`
      );
      setNewPosTitle('');
    } catch (err) {
      setPositionError(err instanceof Error ? err.message : 'Unable to save backend position.');
    } finally {
      setAddingPosition(false);
    }
  };

  const handleRedeem = (reward: LoyaltyRewardItem) => {
    setRewardNotice(null);
    setRewardError(null);
    try {
      onRedeemReward(reward);
      setRewardNotice(
        `Redeemed "${reward.title}" for ${reward.pointsCost.toLocaleString()} pts. Your voucher code appears below.`
      );
    } catch (err) {
      setRewardError(err instanceof Error ? err.message : 'Redemption failed.');
    }
  };

  const content = (
    <div className="space-y-6">
      {/* Top Identity, Member Badge & Loyalty Banner */}
      <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-emerald-900 flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-amber-700" />
              <span>living.com Partner Circle &amp; Rewards</span>
            </span>
            <span className="text-stone-300">·</span>
            <span className="text-stone-600 font-mono">
              Position: <strong className="text-stone-950">{selectedPosition}</strong>
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold font-display text-stone-950 flex flex-wrap items-center gap-2.5">
            <span>{displayUser}</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-sans font-semibold rounded-md bg-emerald-900 text-white">
              <BadgeCheck className="w-3.5 h-3.5 text-amber-300" />
              <span>{membership.badgeLabel}</span>
            </span>
          </h2>

          <p className="text-xs sm:text-sm text-stone-600 max-w-2xl">
            Modeled after channel memberships &amp; premier loyalty clubs: upgrade for priority builder access, verified comment/chat badges, and earn up to <strong className="text-stone-900">3.0x Loyalty Points</strong> on every property sale, lease, visit, or 360° ad launch.
          </p>
        </div>

        {/* Live Points Summary Block */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
          <div className="bg-white border border-stone-200 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-stone-500">Available Points</div>
            <div className="text-xl font-bold font-mono text-emerald-900 tabular-nums mt-0.5">
              {loyalty.pointsBalance.toLocaleString()}
            </div>
            <div className="text-[11px] text-amber-700 font-semibold">{tierMeta.tierName} Tier</div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-stone-500">Membership Multiplier</div>
            <div className="text-xl font-bold font-mono text-stone-950 tabular-nums mt-0.5">
              {currentMultiplier.toFixed(1)}x
            </div>
            <div className="text-[11px] text-stone-600 truncate">
              {membership.tierId === 'none' ? 'Upgrade for 1.5x–3x' : membership.tierName}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-white border border-stone-200 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-stone-500">Active Role</div>
            <div className="text-sm font-bold text-stone-950 truncate mt-1">
              {selectedPosition}
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('positions')}
              className="text-[11px] font-semibold text-emerald-800 hover:underline mt-0.5"
            >
              Change / Manage Roles
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3">
        {[
          {
            id: 'membership' as const,
            label: 'Channel Memberships (YouTube Style)',
            icon: Crown,
          },
          {
            id: 'loyalty' as const,
            label: `Sales Loyalty Points (${loyalty.pointsBalance.toLocaleString()} pts)`,
            icon: Coins,
          },
          {
            id: 'positions' as const,
            label: `Role Dropdown & Backend Positions (${positions.length})`,
            icon: Briefcase,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors flex items-center gap-2 ${
                active
                  ? 'bg-stone-950 text-white border-stone-950'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-emerald-800'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: YOUTUBE-STYLE CHANNEL MEMBERSHIP CONVERSION LADDER */}
      {activeTab === 'membership' && (
        <div className="space-y-5">
          {enrollNotice && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-xs sm:text-sm text-emerald-950 flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0" />
              <span>{enrollNotice}</span>
            </div>
          )}

          {/* Checkout Rail Bar */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-stone-700">
              <span className="font-bold text-stone-950 block sm:inline">
                Monthly Membership Billing Method:
              </span>{' '}
              <span>Select a payment method, then click Join on any tier below.</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={paymentPlatform}
                onChange={(e) => setPaymentPlatform(e.target.value as PaymentPlatform)}
                className="px-3 py-2 text-xs font-semibold border border-stone-300 rounded-lg bg-white text-stone-900 min-h-[40px]"
                aria-label="Membership billing payment platform"
              >
                {PAYMENT_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="px-3 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 min-h-[40px]"
                >
                  Sync Google Profile
                </button>
              )}
            </div>
          </div>

          {/* 3-Tier Membership Ladder */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {YOUTUBE_STYLE_MEMBERSHIP_TIERS.map((tier) => {
              const isCurrent = membership.tierId === tier.id;
              return (
                <div
                  key={tier.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 transition-all ${
                    tier.featured
                      ? 'bg-[#FAF8F5] border-emerald-800 ring-1 ring-emerald-800 shadow-md'
                      : 'bg-white border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className="text-amber-800 flex items-center gap-1">
                        <BadgeCheck className="w-4 h-4 text-emerald-800" />
                        <span>{tier.badgeLabel}</span>
                      </span>
                      <span className="font-mono text-emerald-900 tabular-nums">
                        {tier.multiplier}x Points
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold font-display text-stone-950">{tier.name}</h3>
                      <p className="text-xs text-stone-600 mt-0.5">{tier.tagline}</p>
                    </div>

                    <div className="pt-1 flex items-baseline gap-1">
                      <span className="text-3xl font-bold font-mono text-stone-950 tabular-nums">
                        ${tier.monthlyPriceUsd.toFixed(2)}
                      </span>
                      <span className="text-xs text-stone-500">/ month</span>
                    </div>

                    <div className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      Includes +{tier.welcomePoints.toLocaleString()} Welcome Loyalty Points
                    </div>

                    <ul className="space-y-2 pt-1">
                      {tier.perks.map((perk) => (
                        <li
                          key={perk}
                          className="flex items-start gap-2 text-xs text-stone-700 leading-relaxed"
                        >
                          <Check className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || enrollingTier === tier.id}
                    onClick={() => void handleJoinTier(tier.id)}
                    className={`w-full min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 ${
                      isCurrent
                        ? 'bg-stone-200 text-stone-600 cursor-default'
                        : tier.featured
                        ? 'bg-emerald-800 hover:bg-emerald-900 text-white'
                        : 'bg-stone-950 hover:bg-stone-800 text-white'
                    }`}
                  >
                    <Crown className="w-4 h-4" />
                    <span>
                      {isCurrent
                        ? 'Current Active Membership'
                        : enrollingTier === tier.id
                        ? 'Activating Membership...'
                        : `Join ${tier.name}`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: REAL ESTATE SALES LOYALTY POINTS & REWARDS PROGRAM */}
      {activeTab === 'loyalty' && (
        <div className="space-y-6">
          {rewardNotice && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-xs sm:text-sm text-emerald-950 flex items-center gap-2.5">
              <Gift className="w-5 h-5 text-emerald-800 shrink-0" />
              <span>{rewardNotice}</span>
            </div>
          )}
          {rewardError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-900">
              {rewardError}
            </div>
          )}

          {/* Tier Progress & Earning Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-stone-600">Loyalty Standing</div>
                <span className="text-xs font-bold text-amber-800 flex items-center gap-1">
                  <Award className="w-4 h-4" />
                  <span>{tierMeta.tierName} Status</span>
                </span>
              </div>
              <div>
                <div className="text-3xl font-bold font-mono text-stone-950 tabular-nums">
                  {loyalty.pointsBalance.toLocaleString()} pts
                </div>
                <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                  Lifetime earned: {loyalty.lifetimePointsEarned.toLocaleString()} pts
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-stone-600">
                  <span>{tierMeta.tierName}</span>
                  <span>
                    {tierMeta.nextTierName
                      ? `${tierMeta.nextThreshold?.toLocaleString()} pts for ${tierMeta.nextTierName}`
                      : 'Top Platinum Standing'}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-stone-100 rounded-md overflow-hidden border border-stone-200">
                  <div
                    className="h-full bg-emerald-800 transition-all duration-300"
                    style={{ width: `${tierMeta.progressPct}%` }}
                  />
                </div>
              </div>
              <div className="text-xs text-stone-600 pt-1">
                Your current Membership Multiplier:{' '}
                <strong className="font-mono text-emerald-900">{currentMultiplier.toFixed(1)}x</strong>
              </div>
            </div>

            <div className="lg:col-span-2 bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold font-display text-stone-950 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-800" />
                  <span>How You Earn Sales &amp; Engagement Loyalty Points</span>
                </h3>
                <span className="text-xs font-mono text-emerald-900 font-semibold">
                  Auto-credited per action
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'Property Purchase Settlement', pts: '+2,500 base pts' },
                  { label: 'Apartment / Office Rental Closing', pts: '+1,200 base pts' },
                  { label: 'Paid 360° Reel Ad Launch', pts: '+800 base pts' },
                  { label: 'Human Broker Discount Hire', pts: '+600 base pts' },
                  { label: 'Site Visit Booking & Route', pts: '+400 base pts' },
                  { label: 'WhatsApp & Role Registration', pts: '+300 base pts' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className="p-3 bg-white border border-stone-200 rounded-xl space-y-1"
                  >
                    <div className="font-semibold text-stone-900">{rule.label}</div>
                    <div className="font-mono font-bold text-emerald-800 tabular-nums">
                      {rule.pts} × {currentMultiplier}x
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Redeem Rewards Catalog */}
          <div className="space-y-3">
            <h3 className="text-base font-bold font-display text-stone-950">
              Redeem Loyalty Points for Real-World Closing Rebates &amp; 360° Boosts
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {LOYALTY_REWARDS_CATALOG.map((reward) => {
                const canAfford = loyalty.pointsBalance >= reward.pointsCost;
                return (
                  <div
                    key={reward.id}
                    className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-amber-800">{reward.rewardCategory}</span>
                        <span className="font-mono text-stone-900 tabular-nums">
                          {reward.pointsCost.toLocaleString()} pts · ${reward.usdValue} Value
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-stone-950">{reward.title}</h4>
                      <p className="text-xs text-stone-600">{reward.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handleRedeem(reward)}
                      className={`min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
                        canAfford
                          ? 'bg-emerald-800 hover:bg-emerald-900 text-white'
                          : 'bg-stone-100 text-stone-400 cursor-not-allowed'
                      }`}
                    >
                      <Gift className="w-4 h-4" />
                      <span>
                        {canAfford
                          ? `Redeem for ${reward.pointsCost.toLocaleString()} pts`
                          : `Need ${(reward.pointsCost - loyalty.pointsBalance).toLocaleString()} more pts`}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Vouchers + Activity Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-stone-950">
                Active Redeemed Reward Vouchers ({loyalty.redeemedRewardCodes.length})
              </h4>
              {loyalty.redeemedRewardCodes.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Redeem any reward above to generate a verified closing or 360° ad discount voucher.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {loyalty.redeemedRewardCodes.map((v) => (
                    <div
                      key={v.code}
                      className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-stone-950">{v.rewardTitle}</div>
                        <div className="text-stone-600">
                          Value ${v.usdValue} · {new Date(v.redeemedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-emerald-900 bg-white border border-emerald-300 px-2.5 py-1 rounded-md">
                        {v.code}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-stone-950">
                Points Activity Ledger ({loyalty.history.length})
              </h4>
              <div className="divide-y divide-stone-100 max-h-56 overflow-y-auto">
                {loyalty.history.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900 truncate">{ev.actionType}</div>
                      <div className="text-[11px] text-stone-500 truncate">{ev.description}</div>
                    </div>
                    <div
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        ev.pointsDelta >= 0 ? 'text-emerald-800' : 'text-amber-700'
                      }`}
                    >
                      {ev.pointsDelta >= 0 ? `+${ev.pointsDelta}` : ev.pointsDelta} pts
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ROLE DROPDOWN & BACKEND MANUAL POSITION DIRECTORY */}
      {activeTab === 'positions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Active Registration Position Picker */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold font-display text-stone-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-800" />
                <span>Your Marketplace Position / Role</span>
              </h3>
              <p className="text-xs text-stone-600">
                Used across registration, community membership invites, 360° comment threads, and direct negotiation handovers.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1.5">
                Select Position Dropdown
              </label>
              <select
                value={selectedPosition}
                onChange={(e) => void onSelectPosition(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold border border-stone-300 rounded-xl bg-white text-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-800 min-h-[44px]"
              >
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.title}>
                    {pos.title} ({pos.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-stone-900">
                Available Positions in Directory ({positions.length})
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl">
                {positions.map((pos) => {
                  const active = pos.title === selectedPosition;
                  return (
                    <div
                      key={pos.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        active ? 'bg-emerald-50/70' : 'bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void onSelectPosition(pos.title)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="font-semibold text-stone-950 truncate">{pos.title}</div>
                        <div className="text-[11px] text-stone-500">
                          {pos.category} · {pos.isBuiltIn ? 'Core Marketplace Role' : `Added Manually${pos.addedBy ? ` (${pos.addedBy})` : ''}`}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {active && <Check className="w-4 h-4 text-emerald-800" />}
                        {!pos.isBuiltIn && onDeleteBackendPosition && (
                          <button
                            type="button"
                            onClick={() => void onDeleteBackendPosition(pos.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-700"
                            aria-label={`Remove custom position ${pos.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Backend Manual Position Addition Form */}
          <form
            onSubmit={handleCreateBackendPosition}
            className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold font-display text-stone-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-700" />
                  <span>Backend Admin: Add New Position Manually</span>
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Add custom roles directly to the backend position store (<span className="font-mono">/api/positions</span>). Every newly added position is immediately synced to all registration and community dropdowns.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1.5">
                  New Position Title <span className="text-rose-700">*</span>
                </label>
                <input
                  type="text"
                  value={newPosTitle}
                  onChange={(e) => setNewPosTitle(e.target.value)}
                  placeholder="e.g. Site Supervisor, Mortgage Specialist, Property Inspector..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-800 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1.5">
                  Position Group
                </label>
                <select
                  value={newPosCategory}
                  onChange={(e) =>
                    setNewPosCategory(e.target.value as MemberPositionOption['category'])
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-xl min-h-[44px]"
                >
                  <option value="Custom Backend">Custom Backend</option>
                  <option value="Client">Client (Buyer / Rental)</option>
                  <option value="Brokerage">Brokerage</option>
                  <option value="Developer & Ops">Developer &amp; Operations</option>
                </select>
              </div>

              {positionError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
                  {positionError}
                </div>
              )}
              {positionSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  {positionSuccess}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={addingPosition}
              className="w-full min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>
                {addingPosition ? 'Saving Position to Backend...' : 'Add Position to Backend Dropdown'}
              </span>
            </button>
          </form>
        </div>
      )}
    </div>
  );

  if (mode === 'embedded') {
    return content;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="living.com Membership, Loyalty Points & Position Directory"
    >
      <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-700" />
            <span className="text-sm sm:text-base font-bold font-display text-stone-950">
              Membership Club · Loyalty Points · Position Registration
            </span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-stone-500 hover:text-stone-950 hover:bg-stone-100"
              aria-label="Close membership and loyalty hub"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{content}</div>
      </div>
    </div>
  );
};
