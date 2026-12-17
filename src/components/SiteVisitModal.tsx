import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  Lock,
  MessageSquare,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CreditScoreBand,
  EligibilityCheckRecord,
  GovInstituteVerification,
  Listing,
  RepresentativeType,
  SoftCopyDocMeta,
  VisitMode,
} from '../types/marketplace';
import { BuyerEligibilityPanel } from './BuyerEligibilityPanel';
import { SiteVisitLiveMapPanel } from './SiteVisitLiveMapPanel';

interface SiteVisitModalProps {
  listing: Listing;
  eligibilityCheck?: EligibilityCheckRecord;
  onSaveSoftCopyEligibility: (params: {
    listing: Listing;
    monthlyIncome: number;
    liquidFunds: number;
    creditScoreBand: CreditScoreBand;
    softCopyDocs: SoftCopyDocMeta[];
    softCopyStatus: EligibilityCheckRecord['softCopyStatus'];
    softCopyScore: number;
    softCopySummary: string;
    govInstitutes: GovInstituteVerification[];
  }) => Promise<string>;
  onCompleteGovDoubleVerify: (params: {
    checkId: string;
    agentName: string;
    govInstitutes: GovInstituteVerification[];
  }) => Promise<string>;
  onClose: () => void;
  onSchedule: (params: {
    listing: Listing;
    visitMode: VisitMode;
    representativeType: RepresentativeType;
    representativeName: string;
    scheduledDate: string;
    scheduledTime: string;
    eligibilityCheckId: string;
    govCertificateId?: string;
    handedOverFromBroker: boolean;
    brokerName: string;
    notes?: string;
    openChatAfter?: boolean;
  }) => Promise<string | void>;
  onOpenHandoverChat?: (threadId: string) => void;
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
}

export const SiteVisitModal: React.FC<SiteVisitModalProps> = ({
  listing,
  eligibilityCheck,
  onSaveSoftCopyEligibility,
  onCompleteGovDoubleVerify,
  onClose,
  onSchedule,
  onOpenHandoverChat,
  isAuthenticated,
  onRequestSignIn,
}) => {
  const [visitMode, setVisitMode] = useState<VisitMode>('In-Person Tour');
  const [scheduledDate, setScheduledDate] = useState('2026-12-22');
  const [scheduledTime, setScheduledTime] = useState('11:00 AM');
  const [notes, setNotes] = useState('');
  const [openChatAfter, setOpenChatAfter] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [handedOverThreadId, setHandedOverThreadId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const companyAgent = listing.companyAgentName || `${listing.developerName} Direct Specialist`;
  const freelanceBroker =
    listing.freelanceBrokerName || 'Marcus Sterling (AI Robot Freelance Broker)';

  const isDoubleVerified =
    eligibilityCheck?.softCopyStatus === 'Passed' &&
    eligibilityCheck?.govVerificationStatus === 'Double Verified';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!isDoubleVerified || !eligibilityCheck) {
      setSubmitError(
        'Complete both Step 1 (Soft-Copy Eligibility Test) and Step 2 (Government Institute Double Verification) before scheduling.'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const threadId = await onSchedule({
        listing,
        visitMode,
        representativeType: 'Construction Company Agent',
        representativeName: companyAgent,
        scheduledDate,
        scheduledTime,
        eligibilityCheckId: eligibilityCheck.id,
        govCertificateId: eligibilityCheck.govCertificateId,
        handedOverFromBroker: true,
        brokerName: freelanceBroker,
        notes: notes.trim() || undefined,
        openChatAfter,
      });
      if (typeof threadId === 'string' && threadId) {
        setHandedOverThreadId(threadId);
      }
      setConfirmed(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to confirm site visit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl my-6">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Schedule Property Site Visit &amp; Agent Handover
            </h2>
            <p className="text-xs text-slate-500 truncate max-w-md">
              {listing.buildingName} · {listing.unitNumber} ({listing.propertyCategory} · {listing.propertySubtype})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close site visit modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmed ? (
          <div className="p-6 space-y-5 max-h-[84vh] overflow-y-auto">
            <div className="text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-semibold text-slate-900">
                Site Visit Confirmed &amp; Live Google Map Activated
              </h3>
              <p className="text-sm text-slate-600">
                {visitMode} scheduled for {scheduledDate} at {scheduledTime} with{' '}
                <strong>{companyAgent}</strong>.
              </p>
              <p className="text-xs text-emerald-700 font-medium">
                AI Robot Broker ({freelanceBroker}) handed over your verified eligibility dossier (Cert{' '}
                <span className="font-mono">{eligibilityCheck?.govCertificateId}</span>).
              </p>
            </div>

            {/* Live Google Map Activation to Scheduled Property */}
            <SiteVisitLiveMapPanel
              listing={listing}
              scheduledDate={scheduledDate}
              scheduledTime={scheduledTime}
              visitMode={visitMode}
              agentName={companyAgent}
            />

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {handedOverThreadId && onOpenHandoverChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHandoverChat(handedOverThreadId);
                  }}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Open Chat with {companyAgent}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
            {/* Mandatory Buyer Eligibility & Gov Institute Double Verification */}
            <BuyerEligibilityPanel
              listing={listing}
              existingCheck={eligibilityCheck}
              isAuthenticated={isAuthenticated}
              onRequestSignIn={onRequestSignIn}
              onSaveSoftCopyEligibility={onSaveSoftCopyEligibility}
              onCompleteGovDoubleVerify={onCompleteGovDoubleVerify}
            />

            {/* AI Robot Freelance Broker -> Company Agent Handover Explainability */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span className="flex items-center gap-1.5">
                  <ArrowRightLeft className="w-4 h-4 text-teal-700" />
                  <span>Automatic Broker-to-Company-Agent Handover</span>
                </span>
                <span className="text-[11px] font-medium text-teal-700">
                  0% buyer brokerage fee
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <Bot className="w-3.5 h-3.5 text-slate-600" />
                    <span>Pre-Visit Stage (Completed on Book)</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">{freelanceBroker}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Handled initial AI guidance, offers &amp; eligibility prep.
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-teal-50/70 border border-teal-700">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Building2 className="w-3.5 h-3.5 text-teal-700" />
                    <span>Site Visit &amp; Closing Assignee</span>
                  </div>
                  <div className="text-[11px] text-teal-900 font-medium mt-1">{companyAgent}</div>
                  <div className="text-[11px] text-teal-700 mt-0.5">
                    Takes full ownership upon site visit confirmation.
                  </div>
                </div>
              </div>
            </div>

            {/* Tour Format */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">Tour Format</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['In-Person Tour', 'Live 360 Guided Tour'] as VisitMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisitMode(mode)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      visitMode === mode
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">{mode}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {mode === 'In-Person Tour'
                        ? 'Private physical walkthrough on-site'
                        : 'Remote live video walk with company agent'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Date
                </label>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Time Slot</label>
                <select
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                >
                  <option value="09:30 AM">09:30 AM</option>
                  <option value="11:00 AM">11:00 AM</option>
                  <option value="02:00 PM">02:00 PM</option>
                  <option value="04:30 PM">04:30 PM</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Notes or Questions for {companyAgent}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Inspect building amenities, EV stall/loading access, and closing timeline..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={openChatAfter}
                onChange={(e) => setOpenChatAfter(e.target.checked)}
                className="rounded accent-teal-700"
              />
              <span>
                Open negotiation room immediately with {companyAgent} after handover
              </span>
            </label>

            {submitError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                {isDoubleVerified ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">
                      Gov Double-Verified · Ready to schedule
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Complete Step 1 &amp; Step 2 above to unlock booking</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !isDoubleVerified}
                  className="px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Calendar className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Confirming & Handing Over...'
                      : 'Confirm Site Visit & Hand Over'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
