import { Listing, PurchasePlanType } from '../types/marketplace';

export interface CountryPurchaseRule {
  countryCode: string;
  countryName: string;
  partnerBank: string;
  centralCreditBureau: string;
  landRegistryAuthority: string;
  taxRevenueAuthority: string;
  typicalLoanRatePct: number;
  maxLoanLtvPct: number;
  installmentMaxMonths: number;
  stampDutyHint: string;
  docsByPlan: Record<PurchasePlanType, string[]>;
}

export const COUNTRY_PURCHASE_RULES: Record<string, CountryPurchaseRule> = {
  US: {
    countryCode: 'US',
    countryName: 'United States',
    partnerBank: 'JPMorgan Chase & Fannie Mae Mortgage Desk',
    centralCreditBureau: 'Equifax / Experian / FICO Registry',
    landRegistryAuthority: 'County Recorder & Title Deed Bureau',
    taxRevenueAuthority: 'IRS Income & FinCEN AML Verification',
    typicalLoanRatePct: 5.85,
    maxLoanLtvPct: 80,
    installmentMaxMonths: 60,
    stampDutyHint: 'Title insurance + county recording fee (1.1%–1.8%)',
    docsByPlan: {
      'Full Payment': ['Passport / US Driver License', 'Proof of Liquid Escrow Funds', 'FinCEN Source-of-Funds Attestation'],
      Installment: ['Passport / State ID', 'Last 2 Years W-2 / IRS 1040', '3-Month Bank Liquidity Statement'],
      Loan: ['Passport / SSN Verification', 'IRS W-2 & Tax Transcripts (2 Yrs)', 'Bank Pre-Approval & Reserve Statement'],
    },
  },
  LK: {
    countryCode: 'LK',
    countryName: 'Sri Lanka',
    partnerBank: 'Commercial Bank of Ceylon & Sampath Housing Desk',
    centralCreditBureau: 'Credit Information Bureau of Sri Lanka (CRIB)',
    landRegistryAuthority: 'Registrar General Department & Land Registry',
    taxRevenueAuthority: 'Inland Revenue Department (TIN) & Exchange Control',
    typicalLoanRatePct: 9.75,
    maxLoanLtvPct: 75,
    installmentMaxMonths: 48,
    stampDutyHint: 'Stamp duty (3% first LKR 100K, 4% balance) + deed attestation',
    docsByPlan: {
      'Full Payment': ['NIC / Valid Passport', 'Inward Remittance / IIA Bank Proof', 'TIN Tax Clearance Soft Copy'],
      Installment: ['NIC / Passport', 'Employment Salary Slips / EPF Statement', '6-Month Bank Statement'],
      Loan: ['NIC / Passport', 'CRIB Clearance & Tax TIN', 'Employer Confirmation + Bank Statements (6 Mo)'],
    },
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    partnerBank: 'HSBC UK & Barclays Premier Property Lending',
    centralCreditBureau: 'Experian UK & Equifax Credit File',
    landRegistryAuthority: 'HM Land Registry Digital Title Office',
    taxRevenueAuthority: 'HMRC Tax & UK AML Identity Check',
    typicalLoanRatePct: 4.95,
    maxLoanLtvPct: 80,
    installmentMaxMonths: 48,
    stampDutyHint: 'SDLT Stamp Duty Land Tax calculated at completion',
    docsByPlan: {
      'Full Payment': ['UK Passport / Biometric ID', 'Solicitor Source-of-Funds Statement', 'Proof of Address'],
      Installment: ['Passport / Driving Licence', 'P60 & 3 Payslips', 'UK Bank Statement (3 Mo)'],
      Loan: ['Passport / BRP', 'HMRC SA302 / P60 Earnings Proof', 'Agreement in Principle & Bank Statements'],
    },
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    partnerBank: 'Emirates NBD & Abu Dhabi Islamic Home Finance',
    centralCreditBureau: 'Al Etihad Credit Bureau (AECB)',
    landRegistryAuthority: 'Dubai Land Department (DLD) / Abu Dhabi DMT',
    taxRevenueAuthority: 'UAE Federal Identity & Compliance Authority (ICP)',
    typicalLoanRatePct: 4.49,
    maxLoanLtvPct: 80,
    installmentMaxMonths: 72,
    stampDutyHint: '4% DLD Title Registration Fee (zero annual property tax)',
    docsByPlan: {
      'Full Payment': ['Emirates ID / Passport', 'UAE / International IBAN Liquidity Proof', 'KYC Compliance Form'],
      Installment: ['Emirates ID & Visa Copy', 'Salary Certificate / Trade License', '6-Month Bank Statement'],
      Loan: ['Emirates ID & Passport', 'AECB Score Report + Salary Proof', '6-Month Bank Statement & Liabilities Sheet'],
    },
  },
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    partnerBank: 'HDFC Bank & SBI Realty Home Loan Desk',
    centralCreditBureau: 'TransUnion CIBIL Bureau',
    landRegistryAuthority: 'State Sub-Registrar & RERA Project Registry',
    taxRevenueAuthority: 'Income Tax Department (PAN / Form 26AS)',
    typicalLoanRatePct: 8.5,
    maxLoanLtvPct: 80,
    installmentMaxMonths: 60,
    stampDutyHint: 'State Stamp Duty (5%–7%) + RERA Escrow Compliance',
    docsByPlan: {
      'Full Payment': ['Aadhaar / Passport & PAN Card', 'Bank RTGS Solvency Proof', 'TDS Form 26QB Readiness'],
      Installment: ['PAN & Aadhaar / Passport', 'Form 16 / ITR (2 Yrs)', '6-Month Bank Statement'],
      Loan: ['PAN & Aadhaar / Passport', 'ITR + Form 16 (3 Yrs) & CIBIL Report', '6-Month Bank Statement & Sanction Pre-Check'],
    },
  },
  SG: {
    countryCode: 'SG',
    countryName: 'Singapore',
    partnerBank: 'DBS Bank & OCBC Property Financing Desk',
    centralCreditBureau: 'Credit Bureau Singapore (CBS)',
    landRegistryAuthority: 'Singapore Land Authority (SLA)',
    taxRevenueAuthority: 'Inland Revenue Authority of Singapore (IRAS)',
    typicalLoanRatePct: 3.45,
    maxLoanLtvPct: 75,
    installmentMaxMonths: 60,
    stampDutyHint: 'BSD Buyer Stamp Duty + ABSD if applicable',
    docsByPlan: {
      'Full Payment': ['NRIC / FIN / Passport', 'MAS-Compliant Bank Funds Proof', 'IRAS Residency Declaration'],
      Installment: ['NRIC / Passport', 'IRAS Notice of Assessment', 'CPF / Bank Liquidity Statement'],
      Loan: ['NRIC / Passport', 'IRAS Notice of Assessment (2 Yrs)', 'In-Principle Approval (IPA) & CBS Report'],
    },
  },
};

export function getCountryPurchaseRule(countryCode = 'US', countryName = 'United States'): CountryPurchaseRule {
  const code = (countryCode || 'US').toUpperCase();
  if (COUNTRY_PURCHASE_RULES[code]) return COUNTRY_PURCHASE_RULES[code];

  const displayCountry = countryName || code;
  return {
    countryCode: code,
    countryName: displayCountry,
    partnerBank: `${displayCountry} International Partner Bank & Escrow Desk`,
    centralCreditBureau: `${displayCountry} National Credit Registry`,
    landRegistryAuthority: `${displayCountry} Land Title & Deed Registry`,
    taxRevenueAuthority: `${displayCountry} Revenue & AML Compliance Authority`,
    typicalLoanRatePct: 5.95,
    maxLoanLtvPct: 75,
    installmentMaxMonths: 48,
    stampDutyHint: `Standard ${displayCountry} deed transfer & legal registration applies`,
    docsByPlan: {
      'Full Payment': ['National ID / Passport', 'Liquid Bank Escrow Proof', 'Source-of-Funds Attestation'],
      Installment: ['National ID / Passport', 'Income / Employment Verification', '6-Month Bank Statement'],
      Loan: ['National ID / Passport', 'National Tax / Income Transcript (2 Yrs)', 'Bank Pre-Approval & Credit Bureau Check'],
    },
  };
}

export function getEffectiveDiscountedPrice(listing: Listing): number {
  const pct = Number(listing.discountPercent || 0);
  if (pct <= 0) return listing.price;
  return Math.round(listing.price * (1 - pct / 100));
}

export function getListingSalesVelocity(listing: Listing): number {
  return Number(listing.soldCount || 0) + Number(listing.rentedCount || 0);
}

/**
 * Mandatory marketplace ranking order:
 * 1. Top: Properties with active Discounts & Offers (highest discount first)
 * 2. Second: High-selling / promoted properties (highest total sold + rented velocity)
 * 3. Remaining verified listings
 */
export function rankMarketplaceListings(items: Listing[]): Listing[] {
  return [...items].sort((a, b) => {
    const aHasDiscount = (a.discountPercent || 0) > 0 ? 1 : 0;
    const bHasDiscount = (b.discountPercent || 0) > 0 ? 1 : 0;
    if (aHasDiscount !== bHasDiscount) return bHasDiscount - aHasDiscount;

    if (aHasDiscount && bHasDiscount) {
      const diff = (b.discountPercent || 0) - (a.discountPercent || 0);
      if (diff !== 0) return diff;
    }

    const aPromoted = a.isPromotedAd ? 1 : 0;
    const bPromoted = b.isPromotedAd ? 1 : 0;
    if (aPromoted !== bPromoted) return bPromoted - aPromoted;

    return getListingSalesVelocity(b) - getListingSalesVelocity(a);
  });
}
