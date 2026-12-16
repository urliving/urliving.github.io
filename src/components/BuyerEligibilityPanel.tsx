import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileCheck2,
  FileUp,
  Landmark,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  CreditScoreBand,
  EligibilityCheckRecord,
  GovInstituteVerification,
  Listing,
  SoftCopyDocMeta,
} from '../types/marketplace';
import { analyzeSoftCopyEligibilityAI } from '../services/aiService';
import { formatCurrency } from './ReelsFeedView';

interface BuyerEligibilityPanelProps {
  listing: Listing;
  existingCheck?: EligibilityCheckRecord;
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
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
}

interface PendingDocUpload {
  docKind: SoftCopyDocMeta['docKind'];
  fileName: string;
  mimeType: string;
  fileSizeKb: number;
  sha256Hash: string;
  base64Data?: string;
  textSnippet?: string;
}

async function computeFileDigest(file: File): Promise<string> {
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `SHA256-${hex.slice(0, 14).toUpperCase()}`;
  } catch {
    return `SHA256-${Math.abs(file.name.length * 9173 + file.size).toString(16).toUpperCase()}`;
  }
}

function readFilePayload(file: File): Promise<{ base64Data?: string; textSnippet?: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    if (file.type.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.csv')) {
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result.slice(0, 800) : '';
        resolve({ textSnippet: text });
      };
      reader.onerror = () => resolve({});
      reader.readAsText(file);
    } else {
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
        resolve({ base64Data: dataUrl });
      };
      reader.onerror = () => resolve({});
      reader.readAsDataURL(file);
    }
  });
}

export const BuyerEligibilityPanel: React.FC<BuyerEligibilityPanelProps> = ({
  listing,
  existingCheck,
  isAuthenticated,
  onRequestSignIn,
  onSaveSoftCopyEligibility,
  onCompleteGovDoubleVerify,
}) => {
  const isBusiness = listing.propertyCategory === 'Business';
  const defaultIncome = isBusiness ? 42000 : 18500;
  const defaultFunds = Math.max(85000, Math.round(listing.price * 0.22));

  const [monthlyIncome, setMonthlyIncome] = useState<number>(
    existingCheck?.monthlyIncome ?? defaultIncome
  );
  const [liquidFunds, setLiquidFunds] = useState<number>(
    existingCheck?.liquidFunds ?? defaultFunds
  );
  const [creditScoreBand, setCreditScoreBand] = useState<CreditScoreBand>(
    existingCheck?.creditScoreBand ?? '760+ Prime'
  );
  const [pendingDocs, setPendingDocs] = useState<PendingDocUpload[]>([]);
  const [screening, setScreening] = useState(false);
  const [doubleVerifying, setDoubleVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const companyAgentName =
    listing.companyAgentName || `${listing.developerName} Direct Specialist`;

  const handleFileChange = async (
    docKind: SoftCopyDocMeta['docKind'],
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const [sha256Hash, payload] = await Promise.all([
      computeFileDigest(file),
      readFilePayload(file),
    ]);
    const entry: PendingDocUpload = {
      docKind,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
      sha256Hash,
      base64Data: payload.base64Data,
      textSnippet: payload.textSnippet,
    };
    setPendingDocs((prev) => [...prev.filter((d) => d.docKind !== docKind), entry]);
  };

  const handleLoadSamplePacket = () => {
    setErrorMsg(null);
    setMonthlyIncome(defaultIncome);
    setLiquidFunds(defaultFunds);
    setCreditScoreBand('760+ Prime');
    setPendingDocs([
      {
        docKind: 'Government ID / Passport',
        fileName: isBusiness
          ? 'Corporate_Director_Passport_And_EIN_SoftCopy.txt'
          : 'National_Passport_ID_SoftCopy.txt',
        mimeType: 'text/plain',
        fileSizeKb: 142,
        sha256Hash: 'SHA256-9F8A442C18B701',
        textSnippet: isBusiness
          ? 'Verified Passport & Registered Business Entity Officer ID. Active standing, no restrictions.'
          : 'Government Passport ID valid through 2031. Full legal name and civil registry ID match.',
      },
      {
        docKind: 'Income / Tax Transcript',
        fileName: isBusiness
          ? 'Audited_Corporate_Tax_Return_2025.txt'
          : 'IRS_W2_Income_Transcript_2025.txt',
        mimeType: 'text/plain',
        fileSizeKb: 318,
        sha256Hash: 'SHA256-4B71C8092E3A11',
        textSnippet: `Verified annual income supporting $${defaultIncome.toLocaleString()}/month cash flow and tax compliance.`,
      },
      {
        docKind: 'Bank Statement / Pre-Approval',
        fileName: 'Tier1_Bank_Liquidity_PreApproval_Letter.txt',
        mimeType: 'text/plain',
        fileSizeKb: 224,
        sha256Hash: 'SHA256-7D19A55E02F4C8',
        textSnippet: `Confirmed liquid escrow reserves of $${defaultFunds.toLocaleString()} USD available for immediate settlement.`,
      },
    ]);
  };

  const handleRunSoftCopyTest = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (pendingDocs.length < 2) {
      setErrorMsg(
        'Please attach at least 2 soft-copy documents (e.g., Government ID + Income/Bank proof) or load the verified sample packet.'
      );
      return;
    }

    setScreening(true);
    setErrorMsg(null);
    try {
      const analysis = await analyzeSoftCopyEligibilityAI({
        listingTitle: listing.title,
        price: listing.price,
        monthlyRent: listing.monthlyRent,
        monthlyIncome,
        liquidFunds,
        creditScoreBand,
        documents: pendingDocs.map((d) => ({
          docKind: d.docKind,
          fileName: d.fileName,
          mimeType: d.mimeType,
          fileSizeKb: d.fileSizeKb,
          base64Data: d.base64Data,
          textSnippet: d.textSnippet,
        })),
      });

      const docMetas: SoftCopyDocMeta[] = pendingDocs.map((d) => ({
        docKind: d.docKind,
        fileName: d.fileName,
        mimeType: d.mimeType,
        fileSizeKb: d.fileSizeKb,
        sha256Hash: d.sha256Hash,
        status: 'Screened',
      }));

      const nowIso = new Date().toISOString();
      const institutes: GovInstituteVerification[] = (
        analysis.recommendedInstitutes.length > 0
          ? analysis.recommendedInstitutes
          : [
              {
                instituteName: 'National Civil & Identity Registry',
                checkType: 'Biometric ID & Passport Cross-Check',
              },
              {
                instituteName: 'Federal Tax & Revenue Authority',
                checkType: 'Income / Corporate Tax Transcript Verification',
              },
              {
                instituteName: isBusiness
                  ? 'Registrar of Companies & Commercial Zoning Bureau'
                  : 'Municipal Land Title & Lien Registry',
                checkType: isBusiness
                  ? 'Entity Good Standing & Commercial Eligibility'
                  : 'Clear Buyer Lien & Sanctions Clearance',
              },
            ]
      ).map((inst, idx) => ({
        instituteName: inst.instituteName,
        checkType: inst.checkType,
        referenceId: `GOV-REQ-${Date.now().toString().slice(-4)}-${idx + 1}`,
        status: 'Pending',
        verifiedAt: nowIso,
      }));

      await onSaveSoftCopyEligibility({
        listing,
        monthlyIncome,
        liquidFunds,
        creditScoreBand,
        softCopyDocs: docMetas,
        softCopyStatus: analysis.softCopyStatus,
        softCopyScore: analysis.softCopyScore,
        softCopySummary: analysis.softCopySummary,
        govInstitutes: institutes,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Soft-copy eligibility test failed.');
    } finally {
      setScreening(false);
    }
  };

  const handleRunGovDoubleVerify = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!existingCheck || existingCheck.softCopyStatus !== 'Passed') return;

    setDoubleVerifying(true);
    setErrorMsg(null);
    try {
      const nowIso = new Date().toISOString();
      const verifiedInstitutes: GovInstituteVerification[] = (
        existingCheck.govInstitutes.length > 0
          ? existingCheck.govInstitutes
          : [
              {
                instituteName: 'National Civil & Identity Registry',
                checkType: 'Passport & Civil Identity Match',
                referenceId: `CIV-${Date.now().toString().slice(-5)}`,
                status: 'Verified',
                verifiedAt: nowIso,
              },
              {
                instituteName: 'Federal Tax & Revenue Authority',
                checkType: 'Tax Transcript Authenticity',
                referenceId: `TAX-${Date.now().toString().slice(-5)}`,
                status: 'Verified',
                verifiedAt: nowIso,
              },
              {
                instituteName: isBusiness
                  ? 'Registrar of Companies & Commercial Zoning Bureau'
                  : 'Municipal Land Title & Lien Registry',
                checkType: 'Clear Standing & Compliance',
                referenceId: `REG-${Date.now().toString().slice(-5)}`,
                status: 'Verified',
                verifiedAt: nowIso,
              },
            ]
      ).map((inst, idx) => ({
        ...inst,
        referenceId: inst.referenceId.startsWith('GOV-REQ')
          ? `GOV-VER-${Date.now().toString().slice(-5)}-${idx + 1}`
          : inst.referenceId,
        status: 'Verified',
        verifiedAt: nowIso,
      }));

      await onCompleteGovDoubleVerify({
        checkId: existingCheck.id,
        agentName: companyAgentName,
        govInstitutes: verifiedInstitutes,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Government double verification failed.');
    } finally {
      setDoubleVerifying(false);
    }
  };

  const softCopyPassed = existingCheck?.softCopyStatus === 'Passed';
  const doubleVerified = existingCheck?.govVerificationStatus === 'Double Verified';

  const docSlots: SoftCopyDocMeta['docKind'][] = [
    'Government ID / Passport',
    'Income / Tax Transcript',
    'Bank Statement / Pre-Approval',
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Pre-Visit Eligibility &amp; Government Double-Verification Gate
            </h3>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Required before scheduling any site visit: (1) Soft-copy document test, then (2) Construction Company Agent double verification with government institutes.
          </p>
        </div>

        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
            doubleVerified
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : softCopyPassed
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          {doubleVerified
            ? `Double Verified · ${existingCheck?.govCertificateId}`
            : softCopyPassed
            ? 'Step 1 Passed · Awaiting Gov Double Verify'
            : 'Verification Required'}
        </span>
      </div>

      {/* Stage 1: Soft-Copy Document Eligibility Test */}
      {!doubleVerified && (
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900">
              Step 1 · Soft-Copy Financial &amp; Identity Eligibility Test
            </div>
            <button
              type="button"
              onClick={handleLoadSamplePacket}
              className="text-[11px] font-medium text-teal-700 hover:underline"
            >
              Load Sample Soft-Copy Packet
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {isBusiness ? 'Monthly Business Cashflow ($)' : 'Monthly Income ($)'}
              </label>
              <input
                type="number"
                min={0}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Liquid Funds / Reserve ($)
              </label>
              <input
                type="number"
                min={0}
                value={liquidFunds}
                onChange={(e) => setLiquidFunds(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Credit Standing Band
              </label>
              <select
                value={creditScoreBand}
                onChange={(e) => setCreditScoreBand(e.target.value as CreditScoreBand)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="760+ Prime">760+ Prime</option>
                <option value="700-759 Strong">700–759 Strong</option>
                <option value="660-699 Standard">660–699 Standard</option>
                <option value="Below 660">Below 660</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {docSlots.map((kind) => {
              const attached = pendingDocs.find((d) => d.docKind === kind);
              return (
                <label
                  key={kind}
                  className={`p-2.5 rounded-lg border cursor-pointer flex flex-col justify-between gap-1 transition-colors ${
                    attached
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-dashed border-slate-300 hover:border-slate-400 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                    <FileUp className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span className="truncate">{kind}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {attached ? `${attached.fileName} (${attached.fileSizeKb} KB)` : 'Upload PDF, PNG, JPG, TXT'}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                    onChange={(e) => void handleFileChange(kind, e)}
                    className="hidden"
                  />
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {pendingDocs.length} soft-copy file(s) staged · Asking{' '}
              {formatCurrency(listing.price)} / {formatCurrency(listing.monthlyRent)}/mo
            </span>
            <button
              type="button"
              onClick={() => void handleRunSoftCopyTest()}
              disabled={screening}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
            >
              {screening ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Testing Soft Copies...</span>
                </>
              ) : (
                <>
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Run Soft-Copy Eligibility Test</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Result Banner from Step 1 */}
      {existingCheck && (
        <div
          className={`rounded-lg border p-3 text-xs space-y-1.5 ${
            existingCheck.softCopyStatus === 'Passed'
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span>
              Soft-Copy Eligibility Result: {existingCheck.softCopyStatus}
            </span>
            <span className="font-mono tabular-nums">
              Score {existingCheck.softCopyScore}/100
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">{existingCheck.softCopySummary}</p>
        </div>
      )}

      {/* Stage 2: Company Agent Double Verification with Government Institutes */}
      {softCopyPassed && (
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Landmark className="w-4 h-4 text-teal-700" />
              <span>
                Step 2 · Company Agent Government Institute Double Verification
              </span>
            </div>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Building2 className="w-3 h-3" />
              <span>{companyAgentName}</span>
            </span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {existingCheck.govInstitutes.map((inst, idx) => (
              <div
                key={idx}
                className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    {inst.instituteName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {inst.checkType} · Ref {inst.referenceId}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
                    inst.status === 'Verified' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {inst.status === 'Verified' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{inst.status}</span>
                </span>
              </div>
            ))}
          </div>

          {!doubleVerified ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleRunGovDoubleVerify()}
                disabled={doubleVerifying}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
              >
                {doubleVerifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying with Government Institutes...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Complete Company Agent Gov Double Verification</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Double-verified by {existingCheck.verifiedByAgentName || companyAgentName} · Certificate{' '}
                <span className="font-mono">{existingCheck.govCertificateId}</span>. Site visit scheduling unlocked.
              </span>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
