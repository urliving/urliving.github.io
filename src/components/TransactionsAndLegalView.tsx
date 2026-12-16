import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileSignature,
  FileText,
  Landmark,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  FinancingMode,
  LegalDocStatus,
  LegalDocType,
  LegalDocumentRecord,
  Listing,
  ManagementTicket,
  PaymentPlatform,
  PaymentStage,
  TransactionRecord,
  TransactionStatus,
} from '../types/marketplace';
import { formatCurrency } from './ReelsFeedView';

interface TransactionsAndLegalViewProps {
  listings: Listing[];
  selectedListing: Listing;
  onSelectListing: (listing: Listing) => void;
  transactions: TransactionRecord[];
  legalDocuments: LegalDocumentRecord[];
  tickets: ManagementTicket[];
  onCreateTransaction: (params: {
    listing: Listing;
    transactionType: 'purchase' | 'rent';
    paymentPlatform: PaymentPlatform;
    paymentStage: PaymentStage;
    financingMode: FinancingMode;
    amount: number;
    referenceCode: string;
  }) => Promise<string>;
  onAdvanceTransaction: (txId: string, nextStatus: TransactionStatus) => Promise<void>;
  onCreateLegalDoc: (params: {
    listing: Listing;
    docType: LegalDocType;
    transactionId?: string;
  }) => Promise<string>;
  onUpdateLegalDoc: (docId: string, status: LegalDocStatus, signerName?: string) => Promise<void>;
  onCreateTicket: (params: {
    listing: Listing;
    category: ManagementTicket['category'];
    title: string;
    description: string;
    priority: ManagementTicket['priority'];
  }) => Promise<string>;
  onUpdateTicketStatus: (ticketId: string, status: ManagementTicket['status']) => Promise<void>;
  isAuthenticated: boolean;
  userDisplayName: string;
  onRequestSignIn: () => void;
}

const PLATFORMS: { name: PaymentPlatform; speed: string; feeNote: string }[] = [
  { name: 'Wire / ACH', speed: 'Same-day Fedwire', feeNote: '$0 Escrow Wire' },
  { name: 'Stripe', speed: 'Instant Card / ACH', feeNote: 'Instant Clearing' },
  { name: 'Wise', speed: 'Multi-Currency FX', feeNote: 'Mid-market FX' },
  { name: 'PayPal', speed: 'Instant Wallet', feeNote: 'Buyer Protected' },
  { name: 'Revolut', speed: 'Instant Global IBAN', feeNote: 'Zero Markup' },
  { name: 'Apple Pay', speed: 'Biometric Touch', feeNote: 'Instant Deposit' },
  { name: 'USDC Escrow', speed: 'On-Chain Finality', feeNote: 'Smart Escrow' },
];

const DOC_TYPES: LegalDocType[] = [
  'Purchase & Sale Agreement',
  'Residential Lease Agreement',
  'Title Deed & Encumbrance',
  'Escrow & Financing Disclosure',
  'Structural 10-Yr Warranty',
  'HOA & Bylaws Packet',
];

export const TransactionsAndLegalView: React.FC<TransactionsAndLegalViewProps> = ({
  listings,
  selectedListing,
  onSelectListing,
  transactions,
  legalDocuments,
  tickets,
  onCreateTransaction,
  onAdvanceTransaction,
  onCreateLegalDoc,
  onUpdateLegalDoc,
  onCreateTicket,
  onUpdateTicketStatus,
  isAuthenticated,
  userDisplayName,
  onRequestSignIn,
}) => {
  const [subTab, setSubTab] = useState<'financing' | 'legal' | 'management'>('financing');

  // Financing & Transfer State
  const [txType, setTxType] = useState<'purchase' | 'rent'>(
    selectedListing.listingType === 'rent' ? 'rent' : 'purchase'
  );
  const [platform, setPlatform] = useState<PaymentPlatform>('Wire / ACH');
  const [stage, setStage] = useState<PaymentStage>('Earnest Deposit');
  const [financingMode, setFinancingMode] = useState<FinancingMode>('Mortgage');
  const [downPct, setDownPct] = useState(20);
  const [interestRate, setInterestRate] = useState(5.75);
  const [termYears, setTermYears] = useState(30);
  const [customRef, setCustomRef] = useState('');
  const [txBusy, setTxBusy] = useState(false);
  const [txNotice, setTxNotice] = useState<string | null>(null);

  // Legal state
  const [selectedDocType, setSelectedDocType] = useState<LegalDocType>('Purchase & Sale Agreement');
  const [signerName, setSignerName] = useState(userDisplayName || '');
  const [docBusy, setDocBusy] = useState(false);

  // Property Management state
  const [ticketCategory, setTicketCategory] = useState<ManagementTicket['category']>('Maintenance');
  const [ticketPriority, setTicketPriority] = useState<ManagementTicket['priority']>('Standard');
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketBusy, setTicketBusy] = useState(false);

  const computedAmount = useMemo(() => {
    if (txType === 'rent') {
      return stage === 'Monthly Rent'
        ? selectedListing.monthlyRent
        : selectedListing.monthlyRent * 2; // 1st month + security deposit
    }
    if (stage === 'Earnest Deposit') return Math.round(selectedListing.price * 0.03);
    if (stage === 'Down Payment') return Math.round(selectedListing.price * (downPct / 100));
    return selectedListing.price;
  }, [txType, stage, selectedListing, downPct]);

  const monthlyMortgageEst = useMemo(() => {
    const principal = selectedListing.price * (1 - downPct / 100);
    const r = interestRate / 100 / 12;
    const n = termYears * 12;
    if (r <= 0 || n <= 0) return 0;
    const pAndI = (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    return Math.round(pAndI + selectedListing.hoaMonthly + (selectedListing.price * 0.011) / 12);
  }, [selectedListing, downPct, interestRate, termYears]);

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setTxBusy(true);
    setTxNotice(null);
    const refCode =
      customRef.trim() || `${platform.replace(/[^A-Z]/gi, '').slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`;
    try {
      const txId = await onCreateTransaction({
        listing: selectedListing,
        transactionType: txType,
        paymentPlatform: platform,
        paymentStage: stage,
        financingMode: txType === 'rent' ? 'Monthly Lease' : financingMode,
        amount: computedAmount,
        referenceCode: refCode,
      });
      // Automatically generate paired escrow disclosure document
      await onCreateLegalDoc({
        listing: selectedListing,
        docType: txType === 'rent' ? 'Residential Lease Agreement' : 'Purchase & Sale Agreement',
        transactionId: txId,
      });
      setTxNotice(
        `Transfer of ${formatCurrency(computedAmount)} via ${platform} locked in Escrow (${refCode}). Legal agreement generated.`
      );
      setCustomRef('');
    } finally {
      setTxBusy(false);
    }
  };

  const handleGenerateDoc = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setDocBusy(true);
    try {
      await onCreateLegalDoc({ listing: selectedListing, docType: selectedDocType });
    } finally {
      setDocBusy(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!ticketTitle.trim()) return;
    setTicketBusy(true);
    try {
      await onCreateTicket({
        listing: selectedListing,
        category: ticketCategory,
        title: ticketTitle.trim(),
        description: ticketDesc.trim(),
        priority: ticketPriority,
      });
      setTicketTitle('');
      setTicketDesc('');
    } finally {
      setTicketBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Property Context Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Financing, Money Transfer, Legal &amp; Property Management
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Seamless end-to-end closing across any online payment transfer platform, automated legal documentation, and resident operations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Active Property:</label>
          <select
            value={selectedListing.id}
            onChange={(e) => {
              const found = listings.find((l) => l.id === e.target.value);
              if (found) onSelectListing(found);
            }}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white max-w-xs"
          >
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.buildingName} ({l.unitNumber}) — {l.developerName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('financing')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
            subTab === 'financing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Financing &amp; Money Transfer</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('legal')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
            subTab === 'legal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSignature className="w-4 h-4" />
          <span>Legal Documentation ({legalDocuments.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('management')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
            subTab === 'management' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Property Management ({tickets.length})</span>
        </button>
      </div>

      {/* TAB 1: Financing & Online Money Transfer */}
      {subTab === 'financing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Transfer & Financing Builder */}
          <form
            onSubmit={handleExecuteTransfer}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Execute Escrow / Rent Money Transfer
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['purchase', 'rent'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTxType(t);
                      setStage(t === 'rent' ? 'Security Deposit + 1st Month' : 'Earnest Deposit');
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      txType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t === 'purchase' ? 'Buy Apartment' : 'Rent Apartment'}
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Platform Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Select Online Financial Money Transferring Platform
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PLATFORMS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setPlatform(p.name)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      platform === p.name
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.speed}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Transfer Milestone Stage
                </label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as PaymentStage)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {txType === 'purchase' ? (
                    <>
                      <option value="Earnest Deposit">Earnest Deposit (3%)</option>
                      <option value="Down Payment">Down Payment ({downPct}%)</option>
                      <option value="Closing Settlement">Full Closing Settlement</option>
                    </>
                  ) : (
                    <>
                      <option value="Security Deposit + 1st Month">Security Deposit + 1st Month</option>
                      <option value="Monthly Rent">Monthly Rent</option>
                    </>
                  )}
                </select>
              </div>

              {txType === 'purchase' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Financing Structure
                  </label>
                  <select
                    value={financingMode}
                    onChange={(e) => setFinancingMode(e.target.value as FinancingMode)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Mortgage">Conventional / Jumbo Mortgage</option>
                    <option value="Developer Installment">Direct Builder Installment Plan</option>
                    <option value="Cash">All-Cash Wire Settlement</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  External Transfer / Wallet Reference (Optional)
                </label>
                <input
                  type="text"
                  value={customRef}
                  onChange={(e) => setCustomRef(e.target.value)}
                  placeholder="Auto-generated if left blank"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Escrow Transfer Amount
                </label>
                <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(computedAmount)}
                </div>
              </div>
            </div>

            {txNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{txNotice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={txBusy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-50"
            >
              {txBusy
                ? 'Processing Escrow Transfer...'
                : `Transfer ${formatCurrency(computedAmount)} via ${platform}`}
            </button>
          </form>

          {/* Right: Zillow-Grade Mortgage & Financing Calculator */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-teal-700" />
              <h2 className="text-lg font-semibold text-slate-900">
                Financing &amp; Monthly Payment Breakdown
              </h2>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Estimated Monthly Ownership Cost</div>
              <div className="text-3xl font-bold font-mono text-slate-900 tabular-nums mt-1">
                {formatCurrency(monthlyMortgageEst)}/mo
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Includes P&amp;I + HOA ({formatCurrency(selectedListing.hoaMonthly)}/mo) + Est. Property Tax
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Down Payment</span>
                  <span className="font-mono tabular-nums">{downPct}% ({formatCurrency((selectedListing.price * downPct) / 100)})</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={downPct}
                  onChange={(e) => setDownPct(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">APR (%)</label>
                  <input
                    type="number"
                    step={0.125}
                    min={2}
                    max={12}
                    value={interestRate}
                    onChange={(e) => setInterestRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Term (Years)</label>
                  <select
                    value={termYears}
                    onChange={(e) => setTermYears(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                  >
                    <option value={15}>15 Years</option>
                    <option value={20}>20 Years</option>
                    <option value="30">30 Years</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Escrow Ledger Table */}
          <div className="lg:col-span-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Your Ongoing Money Transfers &amp; Escrow Ledger
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{transactions.length} transactions</span>
            </div>
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isAuthenticated
                  ? 'No escrow transfers yet. Initiate a deposit or rent transfer above to track live statuses.'
                  : 'Sign in with Google to create and track live escrow transfers.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-medium">Reference</th>
                      <th className="py-3 px-4 font-medium">Property</th>
                      <th className="py-3 px-4 font-medium">Platform</th>
                      <th className="py-3 px-4 font-medium">Stage &amp; Mode</th>
                      <th className="py-3 px-4 font-medium text-right">Amount</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs text-slate-700">{tx.referenceCode}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 truncate max-w-[220px]">{tx.listingTitle}</div>
                          <div className="text-xs text-slate-500">{tx.developerName}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-800">{tx.paymentPlatform}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {tx.paymentStage} · {tx.financingMode}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(tx.amount)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              tx.status === 'Completed'
                                ? 'text-emerald-700'
                                : tx.status === 'Escrow Locked'
                                ? 'text-teal-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {tx.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() =>
                                onAdvanceTransaction(
                                  tx.id,
                                  tx.status === 'Escrow Locked'
                                    ? 'Underwriting'
                                    : tx.status === 'Underwriting'
                                    ? 'Cleared'
                                    : 'Completed'
                                )
                              }
                              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                            >
                              Advance Stage
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Legal Documentation Pipeline */}
      {subTab === 'legal' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Document Packet Type
                </label>
                <select
                  value={selectedDocType}
                  onChange={(e) => setSelectedDocType(e.target.value as LegalDocType)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {DOC_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Legal Signatory Full Name
                </label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Enter full legal name for e-signature"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateDoc}
              disabled={docBusy}
              className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {docBusy ? 'Generating...' : 'Generate Legal Document'}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Active Legal Document Statuses
              </h3>
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Immutable SHA-256 Audit Trail</span>
              </span>
            </div>

            {legalDocuments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No legal packets generated yet. Generate a Purchase Agreement, Lease, or Title Deed packet above.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {legalDocuments.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3">
                      <FileText className="w-5 h-5 text-slate-700 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{docItem.docType}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {docItem.listingTitle} · {docItem.developerName}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                          Hash: {docItem.documentHash}
                          {docItem.signerName ? ` · Signed by ${docItem.signerName}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          docItem.status === 'Recorded' || docItem.status === 'Signed & Notarized'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {docItem.status}
                      </span>

                      {docItem.status === 'Awaiting Signature' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLegalDoc(
                              docItem.id,
                              'Signed & Notarized',
                              signerName.trim() || userDisplayName || 'Verified Signatory'
                            )
                          }
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                        >
                          E-Sign &amp; Notarize
                        </button>
                      )}
                      {docItem.status === 'Signed & Notarized' && (
                        <button
                          type="button"
                          onClick={() => onUpdateLegalDoc(docItem.id, 'Recorded')}
                          className="px-3.5 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 hover:bg-teal-50 rounded-lg whitespace-nowrap"
                        >
                          Record Deed
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Property Management Console */}
      {subTab === 'management' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitTicket}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Submit Property Management Request
            </h2>
            <p className="text-xs text-slate-500">
              Manage maintenance, HOA amenity reservations, smart utility metering, inspections, and lease renewals.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as ManagementTicket['category'])}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Maintenance">Maintenance</option>
                  <option value="HOA & Amenities">HOA &amp; Amenities</option>
                  <option value="Utility & Metering">Utility &amp; Metering</option>
                  <option value="Lease Renewal">Lease Renewal</option>
                  <option value="Inspection">Inspection</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={ticketPriority}
                  onChange={(e) => setTicketPriority(e.target.value as ManagementTicket['priority'])}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Standard">Standard (24h SLA)</option>
                  <option value="Urgent">Urgent (2h Dispatch)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Request Title</label>
              <input
                type="text"
                required
                value={ticketTitle}
                onChange={(e) => setTicketTitle(e.target.value)}
                placeholder="e.g. Calibrate ERV climate zone 2 sensor"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
              <textarea
                rows={3}
                value={ticketDesc}
                onChange={(e) => setTicketDesc(e.target.value)}
                placeholder="Access instructions or unit details..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={ticketBusy}
              className="w-full py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {ticketBusy ? 'Dispatching...' : 'Create Management Ticket'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Active Resident &amp; Asset Operations
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{tickets.length} tickets</span>
            </div>

            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No active property management tickets. Submit a request on the left to track dispatch and resolution.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {tickets.map((tk) => (
                  <div key={tk.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        {tk.category} · {tk.priority} · {tk.unitNumber}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">{tk.title}</div>
                      {tk.description && (
                        <p className="text-xs text-slate-600 mt-0.5">{tk.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          tk.status === 'Resolved' ? 'text-emerald-700' : 'text-teal-700'
                        }`}
                      >
                        {tk.status}
                      </span>
                      {tk.status !== 'Resolved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTicketStatus(
                              tk.id,
                              tk.status === 'Open'
                                ? 'Dispatched'
                                : tk.status === 'Dispatched'
                                ? 'In Progress'
                                : 'Resolved'
                            )
                          }
                          className="text-xs font-medium text-slate-700 border border-slate-200 px-2.5 py-1 rounded hover:bg-slate-100 whitespace-nowrap"
                        >
                          Advance
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
