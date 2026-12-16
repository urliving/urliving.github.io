import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Mail,
  MessageSquare,
  Minus,
  Plus,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CustomizationRequestRecord,
  Listing,
  ListingSpaceSpecs,
} from '../types/marketplace';
import {
  COMMERCIAL_SPACE_FIELDS,
  RESIDENTIAL_SPACE_FIELDS,
  SpaceSpecKey,
  getListingSpaceValue,
} from '../utils/spaceFilters';
import { formatCurrency } from './ReelsFeedView';

interface PropertyCustomizationModalProps {
  listing: Listing;
  userDisplayName?: string;
  userEmail?: string;
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  onSubmitCustomization: (params: {
    listing: Listing;
    buyerEmail: string;
    buyerWhatsapp: string;
    requestedSpaces: ListingSpaceSpecs;
    finishPackage: string;
    smartAndStructuralNotes: string;
    estimatedAdjustmentUsd: number;
    deliveryChannels: ('Email' | 'WhatsApp')[];
  }) => Promise<CustomizationRequestRecord>;
  onClose: () => void;
}

const RESIDENTIAL_FINISHES = [
  { name: 'Acoustic Limestone & White Oak', deltaUsd: 0 },
  { name: 'Obsidian Minimalist Glass & Walnut', deltaUsd: 28000 },
  { name: 'Biophilic Smart-Home Bespoke Suite', deltaUsd: 46000 },
];

const COMMERCIAL_FINISHES = [
  { name: 'Executive Glass Partitioning & Acoustic Baffles', deltaUsd: 0 },
  { name: 'Turnkey Enterprise IT & Boardroom AV Fit-Out', deltaUsd: 54000 },
  { name: 'Flagship Showroom & Hospitality Specification', deltaUsd: 82000 },
];

export const PropertyCustomizationModal: React.FC<PropertyCustomizationModalProps> = ({
  listing,
  userDisplayName,
  userEmail,
  isAuthenticated,
  onRequestSignIn,
  onSubmitCustomization,
  onClose,
}) => {
  const isBusiness = listing.propertyCategory === 'Business';
  const fields = isBusiness ? COMMERCIAL_SPACE_FIELDS : RESIDENTIAL_SPACE_FIELDS;
  const finishOptions = isBusiness ? COMMERCIAL_FINISHES : RESIDENTIAL_FINISHES;

  const initialSpaces = useMemo(() => {
    const out: ListingSpaceSpecs = {};
    fields.forEach((f) => {
      out[f.key] = getListingSpaceValue(listing, f.key);
    });
    return out;
  }, [listing, fields]);

  const [requestedSpaces, setRequestedSpaces] = useState<ListingSpaceSpecs>(initialSpaces);
  const [finishPackage, setFinishPackage] = useState<string>(finishOptions[0].name);
  const [notes, setNotes] = useState('');
  const [buyerEmail, setBuyerEmail] = useState(userEmail || '');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState('');
  const [sendViaEmail, setSendViaEmail] = useState(true);
  const [sendViaWhatsapp, setSendViaWhatsapp] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedChart, setSubmittedChart] = useState<CustomizationRequestRecord | null>(null);
  const [copied, setCopied] = useState(false);

  const estimatedAdjustmentUsd = useMemo(() => {
    let spaceDeltaCost = 0;
    fields.forEach((f) => {
      const baseVal = Number(initialSpaces[f.key] || 0);
      const reqVal = Number(requestedSpaces[f.key] || 0);
      const diff = reqVal - baseVal;
      if (diff !== 0) {
        const unitCost =
          f.key === 'workstations'
            ? 1400
            : f.key === 'conferenceRooms' || f.key === 'serverRooms' || f.key === 'kitchens'
            ? 18500
            : 11500;
        spaceDeltaCost += diff * unitCost;
      }
    });
    const finishDelta = finishOptions.find((o) => o.name === finishPackage)?.deltaUsd || 0;
    return Math.round(spaceDeltaCost + finishDelta);
  }, [fields, initialSpaces, requestedSpaces, finishOptions, finishPackage]);

  const adjustField = (key: SpaceSpecKey, delta: number, maxVal = 500) => {
    setRequestedSpaces((prev) => {
      const curr = Number(prev[key] || 0);
      const next = Math.max(0, Math.min(maxVal, Number((curr + delta).toFixed(1))));
      return { ...prev, [key]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }

    const emailClean = buyerEmail.trim();
    const waClean = buyerWhatsapp.trim();
    if (!emailClean.includes('@') && sendViaEmail) {
      setError('Enter a valid email address to receive your agent chart sheet.');
      return;
    }
    if (waClean.replace(/\D/g, '').length < 7 && sendViaWhatsapp) {
      setError('Enter a valid WhatsApp phone number with country code.');
      return;
    }
    if (!sendViaEmail && !sendViaWhatsapp) {
      setError('Select at least one chart sheet delivery channel (Email or WhatsApp).');
      return;
    }

    const channels: ('Email' | 'WhatsApp')[] = [];
    if (sendViaEmail) channels.push('Email');
    if (sendViaWhatsapp) channels.push('WhatsApp');

    setSubmitting(true);
    try {
      const record = await onSubmitCustomization({
        listing,
        buyerEmail: emailClean,
        buyerWhatsapp: waClean,
        requestedSpaces,
        finishPackage,
        smartAndStructuralNotes:
          notes.trim() ||
          `Custom ${listing.propertyCategory} configuration requested via living.com specification studio.`,
        estimatedAdjustmentUsd,
        deliveryChannels: channels,
      });
      setSubmittedChart(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customization request.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildChartSummaryText = (rec: CustomizationRequestRecord) => {
    const spaceLines = fields
      .map((f) => `- ${f.label}: ${rec.requestedSpaces[f.key] ?? 0} (Standard: ${initialSpaces[f.key] ?? 0})`)
      .join('\n');
    return [
      `living.com CONSTRUCTION AGENT CHART SHEET (${rec.chartSheetCode})`,
      `Property: ${rec.listingTitle} (${rec.propertyCategory} · ${rec.propertySubtype})`,
      `Builder: ${rec.developerName}`,
      `Assigned Construction Agent: ${rec.companyAgentName}`,
      `Customer: ${rec.buyerName} | Email: ${rec.buyerEmail} | WhatsApp: ${rec.buyerWhatsapp}`,
      `Finish Spec: ${rec.finishPackage}`,
      `Estimated Price Adjustment: ${rec.estimatedAdjustmentUsd >= 0 ? '+' : ''}${formatCurrency(rec.estimatedAdjustmentUsd)}`,
      `Requested Space Allocation:`,
      spaceLines,
      `Notes: ${rec.smartAndStructuralNotes}`,
    ].join('\n');
  };

  const handleCopyChart = async (rec: CustomizationRequestRecord) => {
    try {
      await navigator.clipboard.writeText(buildChartSummaryText(rec));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Customize property and request agent chart sheet"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Customize {isBusiness ? 'Commercial Space' : 'Residential Layout'} ·{' '}
                {listing.buildingName} {listing.unitNumber}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Construction Agent ({listing.companyAgentName || `${listing.developerName} Direct`}) sends your itemized Chart Sheet via Email &amp; WhatsApp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
            aria-label="Close customization modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {submittedChart ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-emerald-950">
                  Customization Dispatched · Chart Sheet {submittedChart.chartSheetCode}
                </div>
                <p className="text-xs text-emerald-900">
                  Construction Company Agent <span className="font-semibold">{submittedChart.companyAgentName}</span> has prepared and queued your architectural Chart Sheet for{' '}
                  <span className="font-semibold">{submittedChart.deliveryChannels.join(' & ')}</span> delivery.
                </p>
              </div>
            </div>

            {/* Chart Sheet Preview */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                  <span>Construction Agent Chart Sheet · {submittedChart.chartSheetCode}</span>
                </div>
                <span className="text-xs font-mono text-teal-800 font-semibold">
                  {submittedChart.status}
                </span>
              </div>

              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white border-b border-slate-200">
                <div>
                  <span className="text-slate-500">Customer:</span>{' '}
                  <span className="font-semibold text-slate-900">{submittedChart.buyerName}</span>
                </div>
                <div>
                  <span className="text-slate-500">Email &amp; WhatsApp:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {submittedChart.buyerEmail || '—'} · {submittedChart.buyerWhatsapp || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Finish Tier:</span>{' '}
                  <span className="font-semibold text-slate-900">{submittedChart.finishPackage}</span>
                </div>
                <div>
                  <span className="text-slate-500">Est. Structural Adjustment:</span>{' '}
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {submittedChart.estimatedAdjustmentUsd >= 0 ? '+' : ''}
                    {formatCurrency(submittedChart.estimatedAdjustmentUsd)}
                  </span>
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-4 font-medium">Room / Space Unit</th>
                    <th className="py-2 px-4 font-medium text-right">Base Blueprint</th>
                    <th className="py-2 px-4 font-medium text-right">Customized Count</th>
                    <th className="py-2 px-4 font-medium text-right">Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {fields.map((f) => {
                    const baseVal = Number(initialSpaces[f.key] || 0);
                    const reqVal = Number(submittedChart.requestedSpaces[f.key] || 0);
                    const delta = Number((reqVal - baseVal).toFixed(1));
                    return (
                      <tr key={f.key} className={delta !== 0 ? 'bg-teal-50/40' : ''}>
                        <td className="py-2 px-4 font-medium text-slate-900">{f.label}</td>
                        <td className="py-2 px-4 text-right font-mono text-slate-500 tabular-nums">
                          {baseVal}
                        </td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {reqVal}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-mono font-semibold tabular-nums ${
                            delta > 0
                              ? 'text-teal-700'
                              : delta < 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Direct Email & WhatsApp Dispatch Links */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`mailto:${encodeURIComponent(submittedChart.buyerEmail || '')}?subject=${encodeURIComponent(
                    `living.com Custom Property Chart Sheet ${submittedChart.chartSheetCode}`
                  )}&body=${encodeURIComponent(buildChartSummaryText(submittedChart))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Open Email Chart Sheet</span>
                </a>
                <a
                  href={`https://wa.me/${submittedChart.buyerWhatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                    buildChartSummaryText(submittedChart)
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Open WhatsApp Chart Sheet</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyChart(submittedChart)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
                >
                  {copied ? (
                    <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Copied!' : 'Copy Chart Sheet'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-teal-700 hover:underline"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
            {!isAuthenticated && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                <span className="text-xs text-amber-900">
                  Sign in with Google so the Construction Company Agent can tie Chart Sheet {listing.unitNumber} to your account.
                </span>
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}

            {/* Tailored Rooms / Spaces Configurator */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  {isBusiness
                    ? 'Customize Commercial Spaces (Conference, Meeting, Cabins, Server, Pantry...)'
                    : 'Customize Residential Rooms (Living, Bedrooms, Guest, Study, Kids Play, Corridors...)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setRequestedSpaces(initialSpaces)}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  Reset to blueprint
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {fields.map((f) => {
                  const val = Number(requestedSpaces[f.key] || 0);
                  const baseVal = Number(initialSpaces[f.key] || 0);
                  const modified = val !== baseVal;
                  const stepSize = f.step || 1;
                  return (
                    <div
                      key={f.key}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        modified ? 'border-teal-700 bg-teal-50/50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {f.label}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {val} {modified ? `(was ${baseVal})` : '(std)'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustField(f.key, -stepSize, f.max)}
                          disabled={val <= 0}
                          className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 disabled:opacity-35 hover:bg-slate-50"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustField(f.key, stepSize, f.max)}
                          className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Finish Tier & Structural Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Architectural Finish &amp; Fit-Out Package
                </label>
                <select
                  value={finishPackage}
                  onChange={(e) => setFinishPackage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {finishOptions.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.name}{' '}
                      {opt.deltaUsd > 0 ? `(+${formatCurrency(opt.deltaUsd)})` : '(Included)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Estimated Build Adjustment</div>
                  <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                    {estimatedAdjustmentUsd >= 0 ? '+' : ''}
                    {formatCurrency(estimatedAdjustmentUsd)}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div>New Est. Total</div>
                  <div className="font-mono font-semibold text-teal-800 tabular-nums">
                    {formatCurrency(Math.max(50000, listing.price + estimatedAdjustmentUsd))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Structural / Smart-Home / Partition Notes for Construction Agent
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isBusiness
                    ? 'e.g. Soundproof glass partition between Cabin #2 and Conference Room, dual fiber drop to Server Room...'
                    : 'e.g. Expand kids play room next to study, add double-island kitchen & smart acoustic blinds...'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            {/* Customer Contact for Email & WhatsApp Chart Sheet */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                Where should {listing.companyAgentName || 'the Construction Agent'} send your Chart Sheet?
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder={userDisplayName ? `${userDisplayName.toLowerCase().replace(/\s+/g, '.')}@email.com` : 'you@example.com'}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    WhatsApp Number (with country code)
                  </label>
                  <input
                    type="tel"
                    value={buyerWhatsapp}
                    onChange={(e) => setBuyerWhatsapp(e.target.value)}
                    placeholder="+1 555 234 5678"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendViaEmail}
                    onChange={(e) => setSendViaEmail(e.target.checked)}
                    className="w-4 h-4 accent-teal-700 rounded"
                  />
                  <span>Send Chart Sheet via Email</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendViaWhatsapp}
                    onChange={(e) => setSendViaWhatsapp(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>Send Chart Sheet via WhatsApp</span>
                </label>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Generating Chart Sheet...'
                    : 'Request Agent Chart Sheet (Email & WhatsApp)'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
