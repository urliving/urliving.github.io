import React, { useMemo, useState } from 'react';
import {
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileSignature,
  FileText,
  Globe2,
  Handshake,
  Landmark,
  Send,
  ShieldCheck,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  BrokerBargainRecord,
  CreditScoreBand,
  EligibilityCheckRecord,
  FinancingMode,
  GLOBAL_FIXED_BROKER_FEE_RATE,
  GovInstituteVerification,
  LegalDocStatus,
  LegalDocType,
  LegalDocumentRecord,
  Listing,
  ManagementTicket,
  PaymentPlatform,
  PaymentStage,
  PurchasePlanType,
  SoftCopyDocMeta,
  TransactionRecord,
  TransactionStatus,
} from '../types/marketplace';
import {
  COUNTRY_PURCHASE_RULES,
  getCountryPurchaseRule,
  getEffectiveDiscountedPrice,
} from '../data/countryPurchaseRules';
import { useLocale } from '../contexts/LocaleContext';
import { formatCurrency } from '../services/currencyStore';

interface TransactionsAndLegalViewProps {
  listings: Listing[];
  selectedListing: Listing;
  onSelectListing: (listing: Listing) => void;
  transactions: TransactionRecord[];
  legalDocuments: LegalDocumentRecord[];
  tickets: ManagementTicket[];
  eligibilityChecks: EligibilityCheckRecord[];
  brokerBargains: BrokerBargainRecord[];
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
  onHireBrokerBargain: (params: {
    listing: Listing;
    negotiatedDiscountPct: number;
    status?: BrokerBargainRecord['status'];
    paymentReference?: string;
  }) => Promise<BrokerBargainRecord>;
  onEscalateToBuilderAgent: (listing: Listing, note: string) => Promise<void>;
  onCreateTransaction: (params: {
    listing: Listing;
    transactionType: 'purchase' | 'rent' | 'ad';
    purchasePlan?: PurchasePlanType;
    countryCode?: string;
    paymentPlatform: PaymentPlatform;
    paymentStage: PaymentStage;
    financingMode: FinancingMode;
    amount: number;
    referenceCode: string;
    bankDispatchRef?: string;
    govDispatchRef?: string;
    brokerFeeAmount?: number;
    negotiatedDiscountPct?: number;
    recipientParty?: string;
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

const PLATFORMS: { name: PaymentPlatform; speed: string }[] = [
  { name: 'Wire / ACH', speed: 'Same-day Escrow Wire' },
  { name: 'Stripe', speed: 'Instant Card / ACH' },
  { name: 'Wise', speed: 'Global Mid-Market FX' },
  { name: 'PayPal', speed: 'Buyer Protected' },
  { name: 'Revolut', speed: 'Zero Markup IBAN' },
  { name: 'Apple Pay', speed: '1-Tap Biometric' },
  { name: 'USDC Escrow', speed: 'Smart Escrow' },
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
  eligibilityChecks,
  brokerBargains,
  onSaveSoftCopyEligibility,
  onCompleteGovDoubleVerify,
  onHireBrokerBargain,
  onEscalateToBuilderAgent,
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
  const { detectedLocation } = useLocale();

  const [subTab, setSubTab] = useState<'purchase' | 'legal' | 'management'>('purchase');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Country & Plan State
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(
    detectedLocation?.countryCode || 'US'
  );
  const countryRule = useMemo(
    () =>
      getCountryPurchaseRule(
        selectedCountryCode,
        selectedCountryCode === detectedLocation?.countryCode ? detectedLocation?.countryName : undefined
      ),
    [selectedCountryCode, detectedLocation]
  );

  const [txType, setTxType] = useState<'purchase' | 'rent'>(
    selectedListing.listingType === 'rent' ? 'rent' : 'purchase'
  );
  const [purchasePlan, setPurchasePlan] = useState<PurchasePlanType>('Loan');

  // Step 1: Country Eligibility Inputs
  const [monthlyIncome, setMonthlyIncome] = useState(14500);
  const [liquidFunds, setLiquidFunds] = useState(280000);
  const [creditBand, setCreditBand] = useState<CreditScoreBand>('760+ Prime');
  const [downPct, setDownPct] = useState(20);
  const [termYears, setTermYears] = useState(25);
  const [installmentMonths, setInstallmentMonths] = useState(36);

  // Step 2: Soft Copy Documents
  const requiredDocNames = countryRule.docsByPlan[purchasePlan];
  const [uploadedSoftCopies, setUploadedSoftCopies] = useState<Record<string, SoftCopyDocMeta>>({});
  const [eligibilityCheckId, setEligibilityCheckId] = useState<string | null>(
    eligibilityChecks.find((c) => c.listingId === selectedListing.id)?.id || null
  );
  const [eligBusy, setEligBusy] = useState(false);

  // Step 3: Government Verification
  const [govBusy, setGovBusy] = useState(false);
  const [govCertId, setGovCertId] = useState<string | null>(
    eligibilityChecks.find((c) => c.listingId === selectedListing.id)?.govCertificateId || null
  );

  // Step 4: Dispatch to Bank & Gov Institutes + AI-to-Builder Escalation
  const [bankDispatchRef, setBankDispatchRef] = useState<string>('');
  const [govDispatchRef, setGovDispatchRef] = useState<string>('');
  const [escalationNote, setEscalationNote] = useState('');
  const [escalateNotice, setEscalateNotice] = useState<string | null>(null);
  const [escalateBusy, setEscalateBusy] = useState(false);

  // Step 5: Optional Human Broker Bargain (1.5% Fixed Fee) + Online Payment Collection
  const activeBargain = brokerBargains.find((b) => b.listingId === selectedListing.id) || null;
  const [brokerTargetPct, setBrokerTargetPct] = useState(5);
  const [brokerBusy, setBrokerBusy] = useState(false);
  const [includeHumanBroker, setIncludeHumanBroker] = useState<boolean>(Boolean(activeBargain));
  const [platform, setPlatform] = useState<PaymentPlatform>('Wire / ACH');
  const [payParty, setPayParty] = useState<'Builder Escrow' | 'Partner Bank' | 'Broker 1.5% Fixed Fee'>(
    'Builder Escrow'
  );
  const [stage, setStage] = useState<PaymentStage>('Down Payment');
  const [customRef, setCustomRef] = useState('');
  const [txBusy, setTxBusy] = useState(false);
  const [txNotice, setTxNotice] = useState<string | null>(null);

  // Legal & Management sub-tabs state
  const [selectedDocType, setSelectedDocType] = useState<LegalDocType>('Purchase & Sale Agreement');
  const [signerName, setSignerName] = useState(userDisplayName || '');
  const [docBusy, setDocBusy] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<ManagementTicket['category']>('Maintenance');
  const [ticketPriority, setTicketPriority] = useState<ManagementTicket['priority']>('Standard');
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketBusy, setTicketBusy] = useState(false);

  // Price Calculations (including Listing Discount + Optional Human Broker Bargain Discount)
  const listingBaseOfferPrice = getEffectiveDiscountedPrice(selectedListing);
  const bargainPct = activeBargain
    ? activeBargain.negotiatedDiscountPct
    : includeHumanBroker
    ? brokerTargetPct
    : 0;
  const finalBargainedPrice = Math.round(listingBaseOfferPrice * (1 - bargainPct / 100));
  const fixedBrokerFeeUsd = Math.round(finalBargainedPrice * GLOBAL_FIXED_BROKER_FEE_RATE);

  const eligibilityEvaluation = useMemo(() => {
    const requiredLiquid =
      purchasePlan === 'Full Payment'
        ? finalBargainedPrice
        : purchasePlan === 'Installment'
        ? Math.round(finalBargainedPrice * 0.25)
        : Math.round(finalBargainedPrice * ((100 - countryRule.maxLoanLtvPct) / 100));

    const monthlyPaymentEstimate =
      purchasePlan === 'Full Payment'
        ? 0
        : purchasePlan === 'Installment'
        ? Math.round((finalBargainedPrice * 0.75) / Math.max(12, installmentMonths))
        : (() => {
            const principal = finalBargainedPrice * (1 - downPct / 100);
            const r = countryRule.typicalLoanRatePct / 100 / 12;
            const n = termYears * 12;
            return Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
          })();

    const incomeRatioOk =
      purchasePlan === 'Full Payment' || monthlyIncome >= monthlyPaymentEstimate * 2.1;
    const fundsOk = liquidFunds >= requiredLiquid * 0.8;
    const creditOk = creditBand !== 'Below 660' || purchasePlan === 'Full Payment';
    const eligible = incomeRatioOk && fundsOk && creditOk;

    return {
      requiredLiquid,
      monthlyPaymentEstimate,
      eligible,
      score: Math.min(99, (fundsOk ? 40 : 18) + (incomeRatioOk ? 35 : 15) + (creditOk ? 24 : 8)),
      summary: eligible
        ? `Eligible for ${purchasePlan} in ${countryRule.countryName} via ${countryRule.partnerBank}.`
        : `Needs extra down payment or Builder Agent review for ${countryRule.countryName} ${purchasePlan}.`,
    };
  }, [
    purchasePlan,
    finalBargainedPrice,
    countryRule,
    installmentMonths,
    downPct,
    termYears,
    monthlyIncome,
    liquidFunds,
    creditBand,
  ]);

  const checkoutAmount = useMemo(() => {
    if (txType === 'rent') {
      return selectedListing.monthlyRent * 2;
    }
    if (payParty === 'Broker 1.5% Fixed Fee') {
      return fixedBrokerFeeUsd;
    }
    if (purchasePlan === 'Full Payment') {
      return finalBargainedPrice;
    }
    if (purchasePlan === 'Installment') {
      return stage === 'Earnest Deposit'
        ? Math.round(finalBargainedPrice * 0.05)
        : Math.round(finalBargainedPrice * 0.25);
    }
    return stage === 'Earnest Deposit'
      ? Math.round(finalBargainedPrice * 0.03)
      : Math.round(finalBargainedPrice * (downPct / 100));
  }, [txType, payParty, fixedBrokerFeeUsd, purchasePlan, finalBargainedPrice, stage, downPct, selectedListing]);

  const handleUploadSoftCopy = (docName: string, file?: File) => {
    const cleanName = file?.name || `${docName.replace(/[^a-z0-9]/gi, '_')}.pdf`;
    const sizeKb = file ? Math.max(12, Math.round(file.size / 1024)) : 420;
    const mappedKind: SoftCopyDocMeta['docKind'] = docName.toLowerCase().includes('tax') || docName.toLowerCase().includes('income') || docName.toLowerCase().includes('w-2')
      ? 'Income / Tax Transcript'
      : docName.toLowerCase().includes('bank') || docName.toLowerCase().includes('funds')
      ? 'Bank Statement / Pre-Approval'
      : docName.toLowerCase().includes('credit') || docName.toLowerCase().includes('crib') || docName.toLowerCase().includes('aecb')
      ? 'Residency / Credit Clearance'
      : 'Government ID / Passport';

    setUploadedSoftCopies((prev) => ({
      ...prev,
      [docName]: {
        docKind: mappedKind,
        fileName: cleanName,
        mimeType: file?.type || 'application/pdf',
        fileSizeKb: sizeKb,
        sha256Hash: `SHA256-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
        status: 'Screened',
      },
    }));
  };

  const handleAttachSamplePacket = () => {
    requiredDocNames.forEach((docName) => {
      handleUploadSoftCopy(docName);
    });
  };

  const handleSaveStep2Eligibility = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    const docsList: SoftCopyDocMeta[] = requiredDocNames.map((docName) => {
      if (uploadedSoftCopies[docName]) return uploadedSoftCopies[docName];
      return {
        docKind: 'Government ID / Passport',
        fileName: `${docName.replace(/[^a-z0-9]/gi, '_')}_softcopy.pdf`,
        mimeType: 'application/pdf',
        fileSizeKb: 380,
        sha256Hash: `SHA256-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
        status: 'Screened',
      };
    });

    setEligBusy(true);
    try {
      const id = await onSaveSoftCopyEligibility({
        listing: selectedListing,
        monthlyIncome,
        liquidFunds,
        creditScoreBand: creditBand,
        softCopyDocs: docsList,
        softCopyStatus: eligibilityEvaluation.eligible ? 'Passed' : 'Needs Review',
        softCopyScore: eligibilityEvaluation.score,
        softCopySummary: eligibilityEvaluation.summary,
        govInstitutes: [
          {
            instituteName: countryRule.landRegistryAuthority,
            checkType: 'Property Title & Buyer Identity Clearance',
            referenceId: `REG-${Date.now().toString().slice(-6)}`,
            status: 'Pending',
            verifiedAt: new Date().toISOString(),
          },
          {
            instituteName: countryRule.taxRevenueAuthority,
            checkType: 'Tax & AML Compliance Check',
            referenceId: `TAX-${Date.now().toString().slice(-6)}`,
            status: 'Pending',
            verifiedAt: new Date().toISOString(),
          },
        ],
      });
      setEligibilityCheckId(id);
      setWizardStep(3);
    } finally {
      setEligBusy(false);
    }
  };

  const handleRunGovVerification = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setGovBusy(true);
    try {
      const checkId =
        eligibilityCheckId ||
        (await onSaveSoftCopyEligibility({
          listing: selectedListing,
          monthlyIncome,
          liquidFunds,
          creditScoreBand: creditBand,
          softCopyDocs: Object.values(uploadedSoftCopies),
          softCopyStatus: 'Passed',
          softCopyScore: eligibilityEvaluation.score,
          softCopySummary: eligibilityEvaluation.summary,
          govInstitutes: [],
        }));
      setEligibilityCheckId(checkId);

      const verifiedInstitutes: GovInstituteVerification[] = [
        {
          instituteName: countryRule.landRegistryAuthority,
          checkType: 'Land Registry & Buyer Title Check',
          referenceId: `GOV-LAND-${Date.now().toString().slice(-5)}`,
          status: 'Verified',
          verifiedAt: new Date().toISOString(),
        },
        {
          instituteName: countryRule.taxRevenueAuthority,
          checkType: 'Revenue / AML Compliance Check',
          referenceId: `GOV-TAX-${Date.now().toString().slice(-5)}`,
          status: 'Verified',
          verifiedAt: new Date().toISOString(),
        },
        {
          instituteName: countryRule.centralCreditBureau,
          checkType: 'National Credit Registry Check',
          referenceId: `GOV-CRD-${Date.now().toString().slice(-5)}`,
          status: 'Verified',
          verifiedAt: new Date().toISOString(),
        },
      ];

      const cert = await onCompleteGovDoubleVerify({
        checkId,
        agentName: selectedListing.companyAgentName || `${selectedListing.developerName} Direct Agent`,
        govInstitutes: verifiedInstitutes,
      });
      setGovCertId(cert);
      setWizardStep(4);
    } finally {
      setGovBusy(false);
    }
  };

  const handleDispatchBankAndGov = () => {
    const suffix = Date.now().toString().slice(-6);
    setBankDispatchRef(`BANK-${countryRule.countryCode}-${suffix}`);
    setGovDispatchRef(`GOV-${countryRule.countryCode}-${suffix}`);
    setWizardStep(5);
  };

  const handleTriggerHumanBrokerBargain = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setBrokerBusy(true);
    try {
      await onHireBrokerBargain({
        listing: selectedListing,
        negotiatedDiscountPct: brokerTargetPct,
        status: 'Discount Locked',
      });
      setIncludeHumanBroker(true);
    } finally {
      setBrokerBusy(false);
    }
  };

  const handleEscalateClick = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setEscalateBusy(true);
    setEscalateNotice(null);
    try {
      await onEscalateToBuilderAgent(
        selectedListing,
        escalationNote.trim() ||
          `AI Robot Agent escalated ${purchasePlan} dossier (${countryRule.countryName}) for direct Building Builder Company Agent review.`
      );
      setEscalateNotice(
        `Handed over to ${selectedListing.companyAgentName || `${selectedListing.developerName} Company Agent`} inside live chat.`
      );
      setEscalationNote('');
    } finally {
      setEscalateBusy(false);
    }
  };

  const handleExecutePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setTxBusy(true);
    setTxNotice(null);
    const refCode =
      customRef.trim() ||
      `${platform.replace(/[^A-Z]/gi, '').slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`;
    const financingMode: FinancingMode =
      txType === 'rent'
        ? 'Monthly Lease'
        : purchasePlan === 'Full Payment'
        ? 'Cash'
        : purchasePlan === 'Installment'
        ? 'Developer Installment'
        : 'Mortgage';

    const recipientLabel =
      payParty === 'Partner Bank'
        ? countryRule.partnerBank
        : payParty === 'Broker 1.5% Fixed Fee'
        ? `${selectedListing.freelanceBrokerName || 'Certified Global Broker'} (1.5% Fixed Fee)`
        : `${selectedListing.developerName} Escrow Desk`;

    try {
      const txId = await onCreateTransaction({
        listing: selectedListing,
        transactionType: txType,
        purchasePlan,
        countryCode: countryRule.countryCode,
        paymentPlatform: platform,
        paymentStage:
          payParty === 'Broker 1.5% Fixed Fee'
            ? 'Broker Fixed Fee Settlement'
            : txType === 'rent'
            ? 'Security Deposit + 1st Month'
            : purchasePlan === 'Full Payment'
            ? 'Closing Settlement'
            : purchasePlan === 'Installment'
            ? 'Installment Milestone'
            : stage,
        financingMode,
        amount: checkoutAmount,
        referenceCode: refCode,
        bankDispatchRef: bankDispatchRef || `BANK-${countryRule.countryCode}-AUTO`,
        govDispatchRef: govDispatchRef || govCertId || `GOV-${countryRule.countryCode}-AUTO`,
        brokerFeeAmount: includeHumanBroker ? fixedBrokerFeeUsd : 0,
        negotiatedDiscountPct: bargainPct,
        recipientParty: recipientLabel,
      });

      if (payParty === 'Broker 1.5% Fixed Fee') {
        await onHireBrokerBargain({
          listing: selectedListing,
          negotiatedDiscountPct: bargainPct || brokerTargetPct,
          status: 'Fee Paid',
          paymentReference: refCode,
        });
      }

      await onCreateLegalDoc({
        listing: selectedListing,
        docType: txType === 'rent' ? 'Residential Lease Agreement' : 'Purchase & Sale Agreement',
        transactionId: txId,
      });

      setTxNotice(
        `Payment of ${formatCurrency(checkoutAmount)} via ${platform} sent to ${recipientLabel} (Ref ${refCode}). Legal agreement generated.`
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
      {/* Clear Top Header with Property & Country Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Buy &amp; Close · 3 Payment Plans, Gov Verification &amp; Online Checkout
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Guided step-by-step purchase or lease workflow adapted to your country&apos;s bank &amp; government offices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
              Property
            </label>
            <select
              value={selectedListing.id}
              onChange={(e) => {
                const found = listings.find((l) => l.id === e.target.value);
                if (found) onSelectListing(found);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white max-w-[230px] min-h-[40px]"
            >
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.buildingName} ({l.unitNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
              Country Rules
            </label>
            <select
              value={selectedCountryCode}
              onChange={(e) => setSelectedCountryCode(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white min-h-[40px]"
            >
              {detectedLocation?.countryCode &&
                !COUNTRY_PURCHASE_RULES[detectedLocation.countryCode] && (
                  <option value={detectedLocation.countryCode}>
                    {detectedLocation.countryName} ({detectedLocation.countryCode})
                  </option>
                )}
              {Object.values(COUNTRY_PURCHASE_RULES).map((r) => (
                <option key={r.countryCode} value={r.countryCode}>
                  {r.countryName} ({r.countryCode})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('purchase')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 min-h-[40px] ${
            subTab === 'purchase' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-4 h-4 text-teal-700" />
          <span>5-Step Purchase &amp; Closing</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('legal')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 min-h-[40px] ${
            subTab === 'legal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSignature className="w-4 h-4 text-teal-700" />
          <span>Legal Deeds &amp; E-Sign ({legalDocuments.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('management')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 min-h-[40px] ${
            subTab === 'management' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wrench className="w-4 h-4 text-teal-700" />
          <span>Property Care ({tickets.length})</span>
        </button>
      </div>

      {/* TAB 1: GUIDED 5-STEP ALL-IN-APP PURCHASE PIPELINE */}
      {subTab === 'purchase' && (
        <div className="space-y-6">
          {/* Numbered Elder-Friendly Stepper */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { id: 1, label: '1. Plan & Eligibility' },
              { id: 2, label: '2. Soft-Copy Docs' },
              { id: 3, label: '3. Gov Verification' },
              { id: 4, label: '4. Send Bank & Gov' },
              { id: 5, label: '5. Broker & Pay Online' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setWizardStep(s.id as 1 | 2 | 3 | 4 | 5)}
                className={`p-3 rounded-xl border text-left text-xs font-semibold transition-colors min-h-[48px] flex items-center justify-between gap-2 ${
                  wizardStep === s.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : wizardStep > s.id
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                <span>{s.label}</span>
                {wizardStep > s.id && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Main Step Card (8 cols) */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
              {/* STEP 1: Choose Full Payment / Installment / Loan + Country Eligibility Check */}
              {wizardStep === 1 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Step 1: Choose Payment Plan &amp; Check Country Eligibility
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600">
                        Rules active for <span className="font-semibold text-teal-700">{countryRule.countryName}</span> ({countryRule.partnerBank}).
                      </p>
                    </div>
                    <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['purchase', 'rent'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTxType(t)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                            txType === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {t === 'purchase' ? 'Buy Property' : 'Rent / Lease'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3 Purchase Plan Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(
                      [
                        {
                          id: 'Full Payment',
                          title: 'Full Payment',
                          desc: '100% direct escrow wire settlement with fastest deed transfer.',
                        },
                        {
                          id: 'Installment',
                          title: 'Builder Installment',
                          desc: `25% down + monthly milestones up to ${countryRule.installmentMaxMonths} months.`,
                        },
                        {
                          id: 'Loan',
                          title: 'Country Bank Loan',
                          desc: `Up to ${countryRule.maxLoanLtvPct}% LTV · ~${countryRule.typicalLoanRatePct}% APR via partner bank.`,
                        },
                      ] as const
                    ).map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setPurchasePlan(plan.id)}
                        className={`p-4 rounded-xl border-2 text-left transition-colors min-h-[110px] ${
                          purchasePlan === plan.id
                            ? 'border-teal-700 bg-teal-50/50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-bold text-slate-900">{plan.title}</div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{plan.desc}</p>
                      </button>
                    ))}
                  </div>

                  {/* Financial Eligibility Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Monthly Net Income (USD equiv.)
                      </label>
                      <input
                        type="number"
                        min={500}
                        value={monthlyIncome}
                        onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Liquid Savings / Proof of Funds
                      </label>
                      <input
                        type="number"
                        min={1000}
                        value={liquidFunds}
                        onChange={(e) => setLiquidFunds(Number(e.target.value))}
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Credit Rating Band
                      </label>
                      <select
                        value={creditBand}
                        onChange={(e) => setCreditBand(e.target.value as CreditScoreBand)}
                        className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="760+ Prime">760+ Prime</option>
                        <option value="700-759 Strong">700–759 Strong</option>
                        <option value="660-699 Standard">660–699 Standard</option>
                        <option value="Below 660">Below 660 (Builder Agent Review)</option>
                      </select>
                    </div>
                  </div>

                  {purchasePlan === 'Loan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                          <span>Down Payment</span>
                          <span className="font-mono">{downPct}%</span>
                        </div>
                        <input
                          type="range"
                          min={100 - countryRule.maxLoanLtvPct}
                          max={60}
                          step={5}
                          value={downPct}
                          onChange={(e) => setDownPct(Number(e.target.value))}
                          className="w-full accent-teal-700"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Loan Term
                        </label>
                        <select
                          value={termYears}
                          onChange={(e) => setTermYears(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                        >
                          <option value={15}>15 Years</option>
                          <option value={20}>20 Years</option>
                          <option value={25}>25 Years</option>
                          <option value={30}>30 Years</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {purchasePlan === 'Installment' && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                        <span>Installment Duration (Direct Builder)</span>
                        <span className="font-mono">{installmentMonths} months</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={countryRule.installmentMaxMonths}
                        step={6}
                        value={installmentMonths}
                        onChange={(e) => setInstallmentMonths(Number(e.target.value))}
                        className="w-full accent-teal-700"
                      />
                    </div>
                  )}

                  {/* Instant Country Eligibility Output */}
                  <div
                    className={`p-4 rounded-xl border space-y-1.5 ${
                      eligibilityEvaluation.eligible
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        AI Eligibility Check · Score {eligibilityEvaluation.score}/100 ({purchasePlan})
                      </span>
                      <span className="font-mono tabular-nums">
                        {eligibilityEvaluation.eligible ? 'ELIGIBLE' : 'REVIEW NEEDED'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed">{eligibilityEvaluation.summary}</p>
                    <div className="text-xs font-mono pt-1 tabular-nums">
                      Min Required Funds: {formatCurrency(eligibilityEvaluation.requiredLiquid)}
                      {eligibilityEvaluation.monthlyPaymentEstimate > 0
                        ? ` · Est. Monthly Payment: ${formatCurrency(eligibilityEvaluation.monthlyPaymentEstimate)}/mo`
                        : ''}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl min-h-[44px]"
                    >
                      Continue to Step 2: Collect Soft Copies
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: Collect Required Soft Copies */}
              {wizardStep === 2 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Step 2: Collect Required Soft-Copy Documents ({countryRule.countryName})
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600">
                        Tailored checklist for <span className="font-semibold">{purchasePlan}</span> in {countryRule.countryName}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAttachSamplePacket}
                      className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg"
                    >
                      Attach Verified Sample Soft Copies
                    </button>
                  </div>

                  <div className="space-y-3">
                    {requiredDocNames.map((docName) => {
                      const uploaded = uploadedSoftCopies[docName];
                      return (
                        <div
                          key={docName}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-slate-900">{docName}</div>
                            {uploaded ? (
                              <div className="text-xs font-mono text-emerald-700">
                                Attached: {uploaded.fileName} ({uploaded.fileSizeKb} KB · {uploaded.sha256Hash})
                              </div>
                            ) : (
                              <div className="text-xs text-slate-500">
                                Upload PDF / JPG / PNG soft copy
                              </div>
                            )}
                          </div>
                          <label className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer inline-flex items-center gap-1.5 shrink-0 min-h-[38px]">
                            <Upload className="w-3.5 h-3.5 text-teal-700" />
                            <span>{uploaded ? 'Replace File' : 'Upload Soft Copy'}</span>
                            <input
                              type="file"
                              accept=".pdf,image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadSoftCopy(docName, file);
                              }}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
                    >
                      Back to Step 1
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveStep2Eligibility()}
                      disabled={eligBusy}
                      className="px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl disabled:opacity-50 min-h-[44px]"
                    >
                      {eligBusy
                        ? 'Saving Soft Copies...'
                        : 'Save Soft Copies & Proceed to Gov Verify'}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Government Institute Verification */}
              {wizardStep === 3 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Step 3: Government Institute Verification ({countryRule.countryName})
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Cross-checks buyer ID, title deed, credit file, and tax clearance with official country registries.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        org: countryRule.landRegistryAuthority,
                        role: 'Land Title & Ownership Registry',
                      },
                      {
                        org: countryRule.taxRevenueAuthority,
                        role: 'Tax Clearance & AML Screening',
                      },
                      {
                        org: countryRule.centralCreditBureau,
                        role: 'National Credit Registry',
                      },
                    ].map((gov) => (
                      <div
                        key={gov.org}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
                      >
                        <ShieldCheck
                          className={`w-5 h-5 ${
                            govCertId ? 'text-emerald-600' : 'text-teal-700'
                          }`}
                        />
                        <div className="text-xs font-bold text-slate-900">{gov.org}</div>
                        <div className="text-[11px] text-slate-600">{gov.role}</div>
                        <div className="text-[11px] font-mono font-semibold text-emerald-700 pt-1">
                          {govCertId ? 'VERIFIED' : 'READY TO VERIFY'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {govCertId && (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Government Double-Verification Certificate Issued: <span className="font-mono">{govCertId}</span>
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
                    >
                      Back to Step 2
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRunGovVerification()}
                      disabled={govBusy}
                      className="px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl disabled:opacity-50 min-h-[44px]"
                    >
                      {govBusy
                        ? 'Verifying with Government Bureaus...'
                        : govCertId
                        ? 'Re-Verify & Continue to Step 4'
                        : 'Run Government Institute Verification'}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: Dispatch Verified Packet to Bank & Gov Institutes + Builder Agent Escalation */}
              {wizardStep === 4 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Step 4: Send Verified Packet to Bank &amp; Government Institutes
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      AI Robot Agent packages your verified soft copies &amp; certificate for instant submission to your local partner bank and land/tax authorities.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <Landmark className="w-4 h-4 text-teal-700" />
                        <span>Partner Bank Destination</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{countryRule.partnerBank}</div>
                      <div className="text-xs text-slate-600">
                        Plan: {purchasePlan} · {countryRule.stampDutyHint}
                      </div>
                      {bankDispatchRef && (
                        <div className="text-xs font-mono font-bold text-emerald-700 pt-1">
                          Dispatched Ref: {bankDispatchRef}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <Globe2 className="w-4 h-4 text-teal-700" />
                        <span>Government Filing Destination</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{countryRule.landRegistryAuthority}</div>
                      <div className="text-xs text-slate-600">{countryRule.taxRevenueAuthority}</div>
                      {govDispatchRef && (
                        <div className="text-xs font-mono font-bold text-emerald-700 pt-1">
                          Filed Ref: {govDispatchRef}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDispatchBankAndGov}
                    className="w-full py-3.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl flex items-center justify-center gap-2 min-h-[48px]"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      AI Robot Agent: Send Verified Documents to Bank &amp; Gov Institutes
                    </span>
                  </button>

                  {/* Explicit AI-to-Human Builder Company Agent Escalation */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Building2 className="w-5 h-5 text-slate-900 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Need Special Builder Exception? Hand Over to Building Builder Company Agent
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Anything the AI chatbot cannot approve automatically (custom installment terms, corporate bulk deed, or manual bank exception) goes straight to{' '}
                          <span className="font-semibold">
                            {selectedListing.companyAgentName || `${selectedListing.developerName} Company Agent`}
                          </span>.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={escalationNote}
                        onChange={(e) => setEscalationNote(e.target.value)}
                        placeholder="Optional message for the construction company agent..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => void handleEscalateClick()}
                        disabled={escalateBusy}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap min-h-[38px]"
                      >
                        {escalateBusy ? 'Handing Over...' : 'Escalate to Builder Agent'}
                      </button>
                    </div>

                    {escalateNotice && (
                      <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {escalateNotice}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 5: Hire Human Broker (1.5% Fixed Fee) & Online Payment Collection */}
              {wizardStep === 5 && (
                <form onSubmit={handleExecutePayment} className="space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Step 5: Human Broker Bargain &amp; Online Payment Collection
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Optionally hire a Human Broker to bargain a lower builder price (1.5% globally fixed fee) and complete secure online checkout to the relevant party.
                    </p>
                  </div>

                  {/* Optional Human Broker Bargain Card */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Handshake className="w-5 h-5 text-teal-700" />
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            Hire Human Broker to Bargain Discount
                          </div>
                          <div className="text-xs text-slate-600">
                            Globally Fixed Broker Fee: <span className="font-mono font-bold text-slate-900">1.5%</span> of bargained property price
                          </div>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeHumanBroker}
                          onChange={(e) => setIncludeHumanBroker(e.target.checked)}
                          className="w-4 h-4 accent-teal-700"
                        />
                        <span>Include Human Broker</span>
                      </label>
                    </div>

                    {includeHumanBroker && (
                      <div className="pt-2 border-t border-slate-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">
                              Target Builder Discount (%)
                            </label>
                            <select
                              value={brokerTargetPct}
                              onChange={(e) => setBrokerTargetPct(Number(e.target.value))}
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                            >
                              <option value={3}>3% Broker Bargain</option>
                              <option value={5}>5% Broker Bargain</option>
                              <option value={7}>7% Broker Bargain</option>
                              <option value={10}>10% Bulk / Early Bargain</option>
                            </select>
                          </div>
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                            <div className="text-slate-500">New Bargained Price</div>
                            <div className="font-mono font-bold text-slate-900 text-sm tabular-nums mt-0.5">
                              {formatCurrency(finalBargainedPrice)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                            <div className="text-slate-500">Fixed 1.5% Broker Fee</div>
                            <div className="font-mono font-bold text-teal-800 text-sm tabular-nums mt-0.5">
                              {formatCurrency(fixedBrokerFeeUsd)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-600">
                            Broker: {selectedListing.freelanceBrokerName || 'Marcus Sterling (Certified Global Broker)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleTriggerHumanBrokerBargain()}
                            disabled={brokerBusy}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                          >
                            {brokerBusy
                              ? 'Locking Discount...'
                              : activeBargain
                              ? `Update Bargain (${activeBargain.status})`
                              : 'Lock Broker Bargain & 1.5% Fee'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Recipient Party Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Relevant Receiving Party
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'Builder Escrow', sub: selectedListing.developerName },
                          { id: 'Partner Bank', sub: countryRule.partnerBank },
                          { id: 'Broker 1.5% Fixed Fee', sub: 'Human Broker Settlement' },
                        ] as const
                      ).map((party) => (
                        <button
                          key={party.id}
                          type="button"
                          onClick={() => setPayParty(party.id)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            payParty === party.id
                              ? 'border-teal-700 bg-teal-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900">{party.id}</div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">{party.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Payment Platform Grid */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Select Online Payment Method
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {PLATFORMS.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => setPlatform(p.name)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            platform === p.name
                              ? 'border-teal-700 bg-teal-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900">{p.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{p.speed}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {payParty !== 'Broker 1.5% Fixed Fee' && txType === 'purchase' && purchasePlan !== 'Full Payment' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Stage
                        </label>
                        <select
                          value={stage}
                          onChange={(e) => setStage(e.target.value as PaymentStage)}
                          className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="Earnest Deposit">Earnest Deposit (3%–5%)</option>
                          <option value="Down Payment">Down Payment ({downPct}%)</option>
                          <option value="Installment Milestone">Installment Milestone</option>
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Reference (Optional)
                      </label>
                      <input
                        type="text"
                        value={customRef}
                        onChange={(e) => setCustomRef(e.target.value)}
                        placeholder="Auto-generated"
                        className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Online Collection Amount
                      </label>
                      <div className="px-3 py-2.5 rounded-lg bg-slate-100 border border-slate-200 font-mono text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrency(checkoutAmount)}
                      </div>
                    </div>
                  </div>

                  {txNotice && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{txNotice}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={txBusy}
                    className="w-full py-3.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors disabled:opacity-50 min-h-[48px]"
                  >
                    {txBusy
                      ? 'Processing Secure Online Payment...'
                      : `Collect & Pay ${formatCurrency(checkoutAmount)} via ${platform}`}
                  </button>
                </form>
              )}
            </div>

            {/* Right Summary Sidebar (4 cols) */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-teal-700" />
                <h3 className="text-base font-bold text-slate-900">
                  Live Deal &amp; AI Verification Summary
                </h3>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-semibold text-teal-700">
                  {selectedListing.developerName} · {selectedListing.city}
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {selectedListing.buildingName} · {selectedListing.unitNumber}
                </div>
                <div className="flex items-baseline gap-2 pt-1 font-mono tabular-nums">
                  <span className="text-lg font-bold text-slate-900">
                    {formatCurrency(finalBargainedPrice)}
                  </span>
                  {finalBargainedPrice < selectedListing.price && (
                    <span className="text-xs text-slate-400 line-through">
                      {formatCurrency(selectedListing.price)}
                    </span>
                  )}
                </div>
                {includeHumanBroker && (
                  <div className="text-xs font-mono text-emerald-700 pt-0.5 tabular-nums">
                    Includes {bargainPct}% Broker Bargain · 1.5% Fixed Fee: {formatCurrency(fixedBrokerFeeUsd)}
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Purchase Plan</span>
                  <span className="font-semibold text-slate-900">{purchasePlan}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Country Jurisdiction</span>
                  <span className="font-semibold text-slate-900">{countryRule.countryName}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Soft Copies Attached</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {Object.keys(uploadedSoftCopies).length} / {requiredDocNames.length}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Gov Certificate</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {govCertId || 'Pending Step 3'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500">Bank &amp; Gov Dispatch</span>
                  <span className="font-mono font-semibold text-teal-700">
                    {bankDispatchRef ? 'Sent' : 'Pending Step 4'}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-slate-700 flex items-start gap-2">
                <Briefcase className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>
                  {countryRule.stampDutyHint}. Everything happens inside this app with full escrow audit trail.
                </span>
              </div>
            </aside>
          </div>

          {/* Escrow & Dispatch Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Completed &amp; Ongoing Online Payments Ledger
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {transactions.length} records
              </span>
            </div>
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isAuthenticated
                  ? 'No online transfers recorded yet. Complete Step 5 above to initiate escrow, bank, or broker settlement.'
                  : 'Sign in with Google to track live escrow payments and verification certificates.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Ref</th>
                      <th className="py-3 px-4 font-semibold">Property</th>
                      <th className="py-3 px-4 font-semibold">Plan / Country</th>
                      <th className="py-3 px-4 font-semibold">Receiving Party</th>
                      <th className="py-3 px-4 font-semibold">Dispatch Refs</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs text-slate-700">{tx.referenceCode}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 truncate max-w-[180px]">{tx.listingTitle}</div>
                          <div className="text-xs text-slate-500">{tx.paymentPlatform}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {tx.purchasePlan || tx.financingMode} {tx.countryCode ? `· ${tx.countryCode}` : ''}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {tx.recipientParty || tx.developerName}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {tx.bankDispatchRef || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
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
                                void onAdvanceTransaction(
                                  tx.id,
                                  tx.status === 'Escrow Locked'
                                    ? 'Underwriting'
                                    : tx.status === 'Underwriting'
                                    ? 'Cleared'
                                    : 'Completed'
                                )
                              }
                              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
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
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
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
              onClick={() => void handleGenerateDoc()}
              disabled={docBusy}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {docBusy ? 'Generating...' : 'Generate Legal Document'}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Active Legal Document Statuses
              </h3>
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" />
                <span>SHA-256 Verified Deeds</span>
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
                            void onUpdateLegalDoc(
                              docItem.id,
                              'Signed & Notarized',
                              signerName.trim() || userDisplayName || 'Verified Signatory'
                            )
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                        >
                          E-Sign &amp; Notarize
                        </button>
                      )}
                      {docItem.status === 'Signed & Notarized' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateLegalDoc(docItem.id, 'Recorded')}
                          className="px-3.5 py-1.5 text-xs font-semibold text-teal-700 border border-teal-200 hover:bg-teal-50 rounded-lg whitespace-nowrap"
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
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Submit Property Care &amp; HOA Request
            </h2>
            <p className="text-xs text-slate-500">
              Maintenance, HOA reservations, smart utilities, inspections, and renewals.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Request Title</label>
              <input
                type="text"
                required
                value={ticketTitle}
                onChange={(e) => setTicketTitle(e.target.value)}
                placeholder="e.g. Inspect balcony acoustic seal"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Details</label>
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
              className="w-full py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {ticketBusy ? 'Dispatching...' : 'Create Management Ticket'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Active Resident &amp; Asset Operations
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{tickets.length} tickets</span>
            </div>

            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No active property care tickets yet.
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
                            void onUpdateTicketStatus(
                              tk.id,
                              tk.status === 'Open'
                                ? 'Dispatched'
                                : tk.status === 'Dispatched'
                                ? 'In Progress'
                                : 'Resolved'
                            )
                          }
                          className="text-xs font-semibold text-slate-700 border border-slate-200 px-2.5 py-1 rounded hover:bg-slate-100 whitespace-nowrap"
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
