import React, { useState } from 'react';
import {
  BadgeCheck,
  BellRing,
  Briefcase,
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Mail,
  MessageSquareHeart,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MarketingSubscriptionRecord,
  MemberPositionOption,
  MembershipState,
  MembershipTierId,
  PaymentPlatform,
} from '../types/marketplace';
import { LivingLogo } from './LivingLogo';
import { YOUTUBE_STYLE_MEMBERSHIP_TIERS } from '../services/memberAndLoyaltyService';

interface CommunityOptInModalProps {
  isOpen: boolean;
  existingSubscription: MarketingSubscriptionRecord | null;
  defaultName?: string;
  defaultEmail?: string;
  isAuthenticated: boolean;
  positions: MemberPositionOption[];
  selectedPosition: string;
  membership: MembershipState;
  onSelectPosition: (positionTitle: string) => Promise<void> | void;
  onAddBackendPosition: (params: {
    title: string;
    category: MemberPositionOption['category'];
  }) => Promise<void>;
  onActivateMembership: (
    tierId: Exclude<MembershipTierId, 'none'>,
    paymentPlatform: PaymentPlatform
  ) => Promise<void>;
  onSaveFirestoreSubscription?: (params: {
    fullName: string;
    email: string;
    whatsappNumber: string;
    memberPosition?: string;
    preferredCategory: 'Residential' | 'Business' | 'Both';
    whatsappGroupOptIn: boolean;
    newsletterOptIn: boolean;
    adsOptIn: boolean;
    referredToMembership?: boolean;
  }) => Promise<MarketingSubscriptionRecord>;
  onSavedLocal: (sub: MarketingSubscriptionRecord, awardedPoints: number) => void;
  onClose: () => void;
}

const LOCAL_STORAGE_KEY = 'living_community_opt_in';

export function loadLocalCommunitySubscription(): MarketingSubscriptionRecord | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MarketingSubscriptionRecord;
  } catch {
    return null;
  }
}

export const CommunityOptInModal: React.FC<CommunityOptInModalProps> = ({
  isOpen,
  existingSubscription,
  defaultName,
  defaultEmail,
  isAuthenticated,
  positions,
  selectedPosition,
  membership,
  onSelectPosition,
  onAddBackendPosition,
  onActivateMembership,
  onSaveFirestoreSubscription,
  onSavedLocal,
  onClose,
}) => {
  const [fullName, setFullName] = useState(
    existingSubscription?.fullName || defaultName || ''
  );
  const [email, setEmail] = useState(
    existingSubscription?.email || defaultEmail || ''
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    existingSubscription?.whatsappNumber || ''
  );
  const [memberPosition, setMemberPosition] = useState<string>(
    existingSubscription?.memberPosition || selectedPosition || 'Buyer'
  );
  const [preferredCategory, setPreferredCategory] = useState<'Residential' | 'Business' | 'Both'>(
    existingSubscription?.preferredCategory || 'Both'
  );
  const [whatsappGroupOptIn, setWhatsappGroupOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.whatsappGroupOptIn : true
  );
  const [newsletterOptIn, setNewsletterOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.newsletterOptIn : false
  );
  const [adsOptIn, setAdsOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.adsOptIn : false
  );

  // Inline Backend Custom Position Entry
  const [showCustomAdd, setShowCustomAdd] = useState(false);
  const [customPosInput, setCustomPosInput] = useState('');
  const [addingCustomPos, setAddingCustomPos] = useState(false);

  // Step 2: YouTube-Style Membership Conversion Push
  const [step, setStep] = useState<'register' | 'membership_push'>('register');
  const [recommendedTier, setRecommendedTier] =
    useState<Exclude<MembershipTierId, 'none'>>('gold');
  const [activatingTier, setActivatingTier] =
    useState<Exclude<MembershipTierId, 'none'> | null>(null);
  const [membershipActivatedMsg, setMembershipActivatedMsg] = useState<string | null>(null);
  const [awardedBonusPoints, setAwardedBonusPoints] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groupInviteUrl, setGroupInviteUrl] = useState<string>(
    'https://chat.whatsapp.com/LivingComOfficialAlerts'
  );

  if (!isOpen) return null;

  const handleAddInlineBackendPos = async () => {
    const clean = customPosInput.trim();
    if (clean.length < 2) return;
    setAddingCustomPos(true);
    setError(null);
    try {
      await onAddBackendPosition({ title: clean, category: 'Custom Backend' });
      setMemberPosition(clean);
      setCustomPosInput('');
      setShowCustomAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add backend position.');
    } finally {
      setAddingCustomPos(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedWhatsapp = whatsappNumber.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      setSubmitting(false);
      return;
    }
    if (!trimmedWhatsapp || trimmedWhatsapp.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid WhatsApp phone number with country code.');
      setSubmitting(false);
      return;
    }
    if (!whatsappGroupOptIn && !newsletterOptIn && !adsOptIn) {
      setError(
        'Tick at least one permission box (WhatsApp Group notifications, Email Newsletter, or Marketing Advertisements).'
      );
      setSubmitting(false);
      return;
    }

    try {
      await onSelectPosition(memberPosition);
      const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
      interface SubscribeApiResponse {
        error?: string;
        subscriptionId?: string;
        fullName?: string;
        email?: string;
        whatsappNumber?: string;
        memberPosition?: string;
        preferredCategory?: 'Residential' | 'Business' | 'Both';
        whatsappGroupOptIn?: boolean;
        newsletterOptIn?: boolean;
        adsOptIn?: boolean;
        recommendedMembershipTier?: Exclude<MembershipTierId, 'none'>;
        whatsappGroupInviteUrl?: string;
        enrolledAt?: string;
      }
      let data: SubscribeApiResponse | null = null;

      try {
        const resp = await fetch(`${apiBase}/api/community/subscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: trimmedEmail,
            whatsappNumber: trimmedWhatsapp,
            memberPosition,
            preferredCategory,
            whatsappGroupOptIn,
            newsletterOptIn,
            adsOptIn,
          }),
        });
        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const parsed = (await resp.json()) as SubscribeApiResponse;
          if (!resp.ok) {
            throw new Error(parsed.error || 'Could not complete subscription.');
          }
          data = parsed;
        }
      } catch (fetchErr) {
        if (fetchErr instanceof Error && !fetchErr.message.includes('Failed to fetch')) {
          throw fetchErr;
        }
      }

      const nowIso = data?.enrolledAt || new Date().toISOString();
      const record: MarketingSubscriptionRecord = {
        id: data?.subscriptionId || `sub-${Date.now().toString(36)}`,
        fullName: data?.fullName || fullName.trim() || trimmedEmail.split('@')[0],
        email: data?.email || trimmedEmail,
        whatsappNumber: data?.whatsappNumber || trimmedWhatsapp,
        memberPosition: data?.memberPosition || memberPosition,
        preferredCategory: data?.preferredCategory || preferredCategory,
        whatsappGroupOptIn: data ? Boolean(data.whatsappGroupOptIn) : whatsappGroupOptIn,
        newsletterOptIn: data ? Boolean(data.newsletterOptIn) : newsletterOptIn,
        adsOptIn: data ? Boolean(data.adsOptIn) : adsOptIn,
        referredToMembership: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      let finalRecord = record;
      if (isAuthenticated && onSaveFirestoreSubscription) {
        finalRecord = await onSaveFirestoreSubscription({
          fullName: record.fullName,
          email: record.email,
          whatsappNumber: record.whatsappNumber,
          memberPosition: record.memberPosition,
          preferredCategory: record.preferredCategory,
          whatsappGroupOptIn: record.whatsappGroupOptIn,
          newsletterOptIn: record.newsletterOptIn,
          adsOptIn: record.adsOptIn,
          referredToMembership: true,
        });
      }

      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(finalRecord));
      } catch {
        // Storage quota ignored
      }

      const welcomePts = existingSubscription ? 50 : 300;
      setAwardedBonusPoints(welcomePts);
      onSavedLocal(finalRecord, welcomePts);

      const recTier =
        data?.recommendedMembershipTier ||
        (memberPosition === 'Building Company Agent' || memberPosition === 'Manager'
          ? 'platinum'
          : 'gold');
      setRecommendedTier(recTier);
      setGroupInviteUrl(
        data?.whatsappGroupInviteUrl || 'https://chat.whatsapp.com/LivingComOfficialAlerts'
      );
      setStep('membership_push');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinFromPush = async (tierId: Exclude<MembershipTierId, 'none'>) => {
    setActivatingTier(tierId);
    setMembershipActivatedMsg(null);
    try {
      await onActivateMembership(tierId, 'Stripe');
      const def = YOUTUBE_STYLE_MEMBERSHIP_TIERS.find((t) => t.id === tierId);
      setMembershipActivatedMsg(
        `Welcome to ${def?.name}! Badge "${def?.badgeLabel}" and +${def?.welcomePoints.toLocaleString()} Loyalty Points activated.`
      );
    } finally {
      setActivatingTier(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Register role, community alerts & membership push"
    >
      <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 bg-[#FAF8F5] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <LivingLogo size="sm" />
            <span className="text-xs font-semibold text-emerald-900">
              {step === 'register'
                ? 'Step 1 · Role Registration & Club Alerts'
                : 'Step 2 · Channel Membership Invitation'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200 hover:text-stone-950"
            aria-label="Close registration modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 'membership_push' ? (
            <div className="space-y-5">
              {/* Confirmed Registration + Loyalty Bonus */}
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-emerald-950">
                    Registered as {memberPosition} · +{awardedBonusPoints} Loyalty Points Credited
                  </div>
                  <p className="text-xs text-emerald-900">
                    Your alerts for <span className="font-mono font-semibold">{email}</span> and <span className="font-mono font-semibold">{whatsappNumber}</span> are saved.
                  </p>
                </div>
              </div>

              {/* YouTube-Style Membership Conversion Push Funnel */}
              <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-stone-950">
                    <Crown className="w-5 h-5 text-amber-700" />
                    <span>Unlock Paid Member Perks (Like Channel Memberships)</span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1">
                    <BadgeCheck className="w-4 h-4" />
                    <span>Earn up to 3x Loyalty Points</span>
                  </span>
                </div>

                {/* Live Member Comment Badge Preview */}
                <div className="p-3 bg-white border border-stone-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500">Badge Preview in 360° Comments &amp; Deals:</span>
                  <span className="font-bold text-stone-950 flex items-center gap-1.5">
                    <span>{fullName || 'You'}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-900 text-white font-semibold flex items-center gap-1">
                      <BadgeCheck className="w-3 h-3 text-amber-300" />
                      <span>
                        {memberPosition} · {membership.tierId === 'none' ? 'Gold VIP Preview' : membership.badgeLabel}
                      </span>
                    </span>
                  </span>
                </div>

                {membershipActivatedMsg && (
                  <div className="p-3 rounded-xl bg-emerald-800 text-white text-xs font-semibold">
                    {membershipActivatedMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {YOUTUBE_STYLE_MEMBERSHIP_TIERS.map((tier) => {
                    const isRec = tier.id === recommendedTier;
                    const isActive = membership.tierId === tier.id;
                    return (
                      <div
                        key={tier.id}
                        className={`p-3.5 rounded-xl border bg-white flex flex-col justify-between space-y-3 ${
                          isRec
                            ? 'border-emerald-800 ring-1 ring-emerald-800'
                            : 'border-stone-200'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold text-amber-800">
                            {isRec ? `Recommended for ${memberPosition}` : tier.badgeLabel}
                          </div>
                          <div className="text-sm font-bold text-stone-950">{tier.name}</div>
                          <div className="text-lg font-bold font-mono text-stone-950 tabular-nums">
                            ${tier.monthlyPriceUsd.toFixed(2)}
                            <span className="text-[11px] font-sans font-normal text-stone-500">/mo</span>
                          </div>
                          <ul className="space-y-1 pt-1 text-[11px] text-stone-600">
                            <li className="flex items-start gap-1">
                              <Check className="w-3.5 h-3.5 text-emerald-800 shrink-0 mt-0.5" />
                              <span>{tier.multiplier}x Sales Loyalty Points</span>
                            </li>
                            <li className="flex items-start gap-1">
                              <Check className="w-3.5 h-3.5 text-emerald-800 shrink-0 mt-0.5" />
                              <span>+{tier.welcomePoints.toLocaleString()} Welcome Points</span>
                            </li>
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={isActive || activatingTier === tier.id}
                          onClick={() => void handleJoinFromPush(tier.id)}
                          className={`w-full min-h-[38px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                            isActive
                              ? 'bg-stone-200 text-stone-600'
                              : isRec
                              ? 'bg-emerald-800 hover:bg-emerald-900 text-white'
                              : 'bg-stone-950 hover:bg-stone-800 text-white'
                          }`}
                        >
                          {isActive
                            ? 'Active Plan'
                            : activatingTier === tier.id
                            ? 'Activating...'
                            : 'Join Now'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {whatsappGroupOptIn && (
                <a
                  href={groupInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageSquareHeart className="w-4 h-4" />
                  <span>Open living.com Official WhatsApp Group</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              <div className="flex justify-between items-center pt-1">
                <button
                  type="button"
                  onClick={() => setStep('register')}
                  className="px-3.5 py-2 text-xs font-medium text-stone-700 border border-stone-200 rounded-lg hover:bg-stone-50"
                >
                  Edit Registration Info
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-stone-950 rounded-xl hover:bg-stone-800"
                >
                  Continue to Marketplace
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-bold font-display text-stone-950">
                  Register Your Role, Community Alerts &amp; Earn +300 Loyalty Points
                </h2>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Select your position (Buyer, Broker, Rental Payer, Rental Giver, Building Company Agent, Manager, or any backend-added role) to tailor deal alerts and membership perks.
                </p>
              </div>

              {/* Position / Role Dropdown + Inline Manual Backend Entry */}
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-emerald-800" />
                    <span>
                      Your Role / Position <span className="text-rose-700">*</span>
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCustomAdd((prev) => !prev)}
                    className="text-[11px] font-semibold text-emerald-800 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{showCustomAdd ? 'Close' : 'Add Custom Role in Backend'}</span>
                  </button>
                </div>

                <select
                  value={memberPosition}
                  onChange={(e) => setMemberPosition(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-semibold border border-stone-300 rounded-xl bg-white text-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-800 min-h-[44px]"
                  aria-label="Select member position or role"
                >
                  {positions.map((pos) => (
                    <option key={pos.id} value={pos.title}>
                      {pos.title} ({pos.category})
                    </option>
                  ))}
                </select>

                {showCustomAdd && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={customPosInput}
                      onChange={(e) => setCustomPosInput(e.target.value)}
                      placeholder="New backend position (e.g. Site Supervisor, Appraiser)..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800"
                    />
                    <button
                      type="button"
                      disabled={addingCustomPos || customPosInput.trim().length < 2}
                      onClick={() => void handleAddInlineBackendPos()}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-50"
                    >
                      {addingCustomPos ? 'Adding...' : 'Save to Backend'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Property Focus
                  </label>
                  <select
                    value={preferredCategory}
                    onChange={(e) =>
                      setPreferredCategory(e.target.value as 'Residential' | 'Business' | 'Both')
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="Both">Residential &amp; Commercial</option>
                    <option value="Residential">Residential (Apartments, Flats, Houses)</option>
                    <option value="Business">Commercial / Business Purpose</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Email Address <span className="text-rose-700">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    WhatsApp Number <span className="text-rose-700">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+1 555 234 5678"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800"
                  />
                </div>
              </div>

              {/* Permission Checkboxes */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-800" />
                  <span>Communication Permissions (Tick to Opt In)</span>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappGroupOptIn}
                    onChange={(e) => setWhatsappGroupOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-stone-950">
                      Add me to the living.com Official WhatsApp Group
                    </span>{' '}
                    for real-time 360° reel drops, builder price alerts, and site-visit slots.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsletterOptIn}
                    onChange={(e) => setNewsletterOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-800 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-stone-950">
                      Permission to send Email Newsletter &amp; Property Notifications
                    </span>{' '}
                    (weekly market reports, new towers, and eligibility reminders).
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adsOptIn}
                    onChange={(e) => setAdsOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-800 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-stone-950">
                      Permission to send Marketing Promotions &amp; Advertisements
                    </span>{' '}
                    (construction developer discounts &amp; featured partner offers).
                  </span>
                </label>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-medium text-stone-500 hover:text-stone-950"
                >
                  Maybe later
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl disabled:opacity-50 flex items-center gap-2 min-h-[44px]"
                >
                  <BellRing className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Saving Registration...'
                      : 'Complete Registration & Claim +300 Pts'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
