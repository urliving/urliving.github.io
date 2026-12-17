import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageSquareHeart,
  ShieldCheck,
  X,
} from 'lucide-react';
import { MarketingSubscriptionRecord } from '../types/marketplace';
import { LivingLogo } from './LivingLogo';

interface CommunityOptInModalProps {
  isOpen: boolean;
  existingSubscription: MarketingSubscriptionRecord | null;
  defaultName?: string;
  defaultEmail?: string;
  isAuthenticated: boolean;
  onSaveFirestoreSubscription?: (params: {
    fullName: string;
    email: string;
    whatsappNumber: string;
    preferredCategory: 'Residential' | 'Business' | 'Both';
    whatsappGroupOptIn: boolean;
    newsletterOptIn: boolean;
    adsOptIn: boolean;
  }) => Promise<MarketingSubscriptionRecord>;
  onSavedLocal: (sub: MarketingSubscriptionRecord) => void;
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
  const [preferredCategory, setPreferredCategory] = useState<'Residential' | 'Business' | 'Both'>(
    existingSubscription?.preferredCategory || 'Both'
  );
  // Explicit permission ticks — newsletter & ads ONLY sent to users who tick these
  const [whatsappGroupOptIn, setWhatsappGroupOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.whatsappGroupOptIn : true
  );
  const [newsletterOptIn, setNewsletterOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.newsletterOptIn : false
  );
  const [adsOptIn, setAdsOptIn] = useState<boolean>(
    existingSubscription ? existingSubscription.adsOptIn : false
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedChannels, setConfirmedChannels] = useState<string[] | null>(null);
  const [groupInviteUrl, setGroupInviteUrl] = useState<string>(
    'https://chat.whatsapp.com/LivingComOfficialAlerts'
  );

  if (!isOpen) return null;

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
      const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
      interface SubscribeApiResponse {
        error?: string;
        subscriptionId?: string;
        fullName?: string;
        email?: string;
        whatsappNumber?: string;
        preferredCategory?: 'Residential' | 'Business' | 'Both';
        whatsappGroupOptIn?: boolean;
        newsletterOptIn?: boolean;
        adsOptIn?: boolean;
        activeChannels?: string[];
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

      const channels: string[] = [];
      if (whatsappGroupOptIn) channels.push('living.com Official WhatsApp Group');
      if (newsletterOptIn) channels.push('Email Newsletter & Property Alerts');
      if (adsOptIn) channels.push('Promotional Advertisements & Builder Offers');

      const nowIso = data?.enrolledAt || new Date().toISOString();
      const record: MarketingSubscriptionRecord = {
        id: data?.subscriptionId || `sub-${Date.now().toString(36)}`,
        fullName: data?.fullName || fullName.trim() || trimmedEmail.split('@')[0],
        email: data?.email || trimmedEmail,
        whatsappNumber: data?.whatsappNumber || trimmedWhatsapp,
        preferredCategory: data?.preferredCategory || preferredCategory,
        whatsappGroupOptIn: data ? Boolean(data.whatsappGroupOptIn) : whatsappGroupOptIn,
        newsletterOptIn: data ? Boolean(data.newsletterOptIn) : newsletterOptIn,
        adsOptIn: data ? Boolean(data.adsOptIn) : adsOptIn,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      let finalRecord = record;
      if (isAuthenticated && onSaveFirestoreSubscription) {
        finalRecord = await onSaveFirestoreSubscription({
          fullName: record.fullName,
          email: record.email,
          whatsappNumber: record.whatsappNumber,
          preferredCategory: record.preferredCategory,
          whatsappGroupOptIn: record.whatsappGroupOptIn,
          newsletterOptIn: record.newsletterOptIn,
          adsOptIn: record.adsOptIn,
        });
      }

      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(finalRecord));
      } catch {
        // Storage quota ignored
      }

      onSavedLocal(finalRecord);
      setGroupInviteUrl(
        data?.whatsappGroupInviteUrl || 'https://chat.whatsapp.com/LivingComOfficialAlerts'
      );
      setConfirmedChannels(data?.activeChannels || channels);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save alert preferences.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Join living.com WhatsApp group and email alerts"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LivingLogo size="sm" />
            <span className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-md">
              WhatsApp Group &amp; Email Club
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close WhatsApp and Email subscription modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {confirmedChannels ? (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-emerald-950">
                    Your living.com Notification Permissions Are Active
                  </div>
                  <p className="text-xs text-emerald-900">
                    Only the channels you explicitly ticked have been enabled for <span className="font-mono font-semibold">{email}</span> and <span className="font-mono font-semibold">{whatsappNumber}</span>.
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold text-slate-900">Enrolled Permissions</div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  <li className="flex items-center justify-between">
                    <span>living.com Official WhatsApp Group Notifications</span>
                    <span className={whatsappGroupOptIn ? 'font-semibold text-emerald-700' : 'text-slate-400'}>
                      {whatsappGroupOptIn ? 'Subscribed' : 'Not Ticked'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Email Newsletter &amp; New Developments</span>
                    <span className={newsletterOptIn ? 'font-semibold text-emerald-700' : 'text-slate-400'}>
                      {newsletterOptIn ? 'Permission Granted' : 'Opted Out'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Marketing Promotions &amp; Advertisements</span>
                    <span className={adsOptIn ? 'font-semibold text-emerald-700' : 'text-slate-400'}>
                      {adsOptIn ? 'Permission Granted' : 'Opted Out'}
                    </span>
                  </li>
                </ul>
              </div>

              {whatsappGroupOptIn && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Step 2: Tap below to enter the Official living.com WhatsApp Group
                  </div>
                  <a
                    href={groupInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquareHeart className="w-4 h-4" />
                    <span>Open living.com Official WhatsApp Group</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmedChannels(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Update Preferences
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  Continue Browsing
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-900">
                  Get Instant Property Notifications &amp; Promotions
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All notifications and promotions go to the <span className="font-semibold text-slate-900">living.com Official WhatsApp Group</span> and your registered <span className="font-semibold text-slate-900">Email</span>. Register below and tick only the permissions you want.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Property Focus
                  </label>
                  <select
                    value={preferredCategory}
                    onChange={(e) =>
                      setPreferredCategory(e.target.value as 'Residential' | 'Business' | 'Both')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Both">Residential &amp; Commercial</option>
                    <option value="Residential">Residential (Apartments, Flats, Houses)</option>
                    <option value="Business">Commercial / Business Purpose</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+1 555 234 5678"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
              </div>

              {/* Permission Checkboxes */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>Communication Permissions (Tick to Opt In)</span>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappGroupOptIn}
                    onChange={(e) => setWhatsappGroupOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-slate-900">
                      Add me to the living.com Official WhatsApp Group
                    </span>{' '}
                    for real-time 360° reel drops, builder price alerts, and site-visit slots.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsletterOptIn}
                    onChange={(e) => setNewsletterOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-teal-700 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-slate-900">
                      Permission to send Email Newsletter &amp; Property Notifications
                    </span>{' '}
                    (weekly market reports, new towers, and eligibility reminders — sent only if ticked).
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adsOptIn}
                    onChange={(e) => setAdsOptIn(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-teal-700 rounded shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-slate-900">
                      Permission to send Marketing Promotions &amp; Advertisements
                    </span>{' '}
                    (construction developer discounts &amp; featured partner offers — sent only if ticked).
                  </span>
                </label>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Maybe later
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Saving Permissions...' : 'Save & Join living.com Group'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
