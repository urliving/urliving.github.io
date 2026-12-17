import React from 'react';
import { LivingLogo } from './LivingLogo';

interface ZillowStyleFooterProps {
  onFilterCity: (city: string) => void;
  onFilterDiscountsOnly: () => void;
  onNavigateSection: (section: 'discover' | 'buy' | 'builders' | 'myhome') => void;
  onOpenGuidedWizard: () => void;
  onOpenCommunityOptIn: () => void;
  onOpenNegotiationDesk: () => void;
  onOpenUploadStudio: () => void;
}

export const ZillowStyleFooter: React.FC<ZillowStyleFooterProps> = ({
  onFilterCity,
  onFilterDiscountsOnly,
  onNavigateSection,
  onOpenGuidedWizard,
  onOpenCommunityOptIn,
  onOpenNegotiationDesk,
  onOpenUploadStudio,
}) => {
  return (
    <footer className="bg-[#FAF8F5] border-t border-stone-200 mt-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-10 pb-6 space-y-8">
        {/* Zillow-Adapted 4-Column Multi-Category Links */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-2.5">
            <h3 className="font-bold font-display text-stone-950 text-sm">Global Markets</h3>
            <ul className="space-y-2 text-stone-600">
              {['New York', 'Miami', 'Seattle', 'San Francisco', 'Chicago'].map((city) => (
                <li key={city}>
                  <button
                    type="button"
                    onClick={() => onFilterCity(city)}
                    className="hover:text-emerald-800 hover:underline text-left"
                  >
                    {city} Verified Developments
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={onFilterDiscountsOnly}
                  className="font-semibold text-emerald-800 hover:underline text-left"
                >
                  Active Builder Discounts &amp; Offers
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-bold font-display text-stone-950 text-sm">Purchase &amp; Financing</h3>
            <ul className="space-y-2 text-stone-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('buy')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Full Payment Closing Desk
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('buy')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Direct Builder Installment Plans
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('buy')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Country-Matched Bank Loan Eligibility
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('buy')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Gov Institute Verification &amp; Deeds
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('buy')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Hire Human Broker (1.5% Fixed Fee)
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-bold font-display text-stone-950 text-sm">Builders &amp; 360° Ads</h3>
            <ul className="space-y-2 text-stone-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('builders')}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Verified Construction Companies
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('builders')}
                  className="hover:text-emerald-800 hover:underline text-left font-semibold text-emerald-900"
                >
                  Paid 360° Reel Ad Studio
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenUploadStudio}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Publish 5–15 Min 360° Video Tour
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenNegotiationDesk}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  AI Robot Agent &amp; Builder Handover
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-bold font-display text-stone-950 text-sm">Membership &amp; Trust</h3>
            <ul className="space-y-2 text-stone-600">
              <li>
                <button
                  type="button"
                  onClick={onOpenGuidedWizard}
                  className="hover:text-emerald-800 hover:underline text-left"
                >
                  Easy Finder Property Popup
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCommunityOptIn}
                  className="hover:text-teal-700 hover:underline text-left"
                >
                  WhatsApp Group &amp; Email Club
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('myhome')}
                  className="hover:text-teal-700 hover:underline text-left"
                >
                  My Home · Saved, Zestimates &amp; Docs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('discover')}
                  className="hover:text-teal-700 hover:underline text-left"
                >
                  Split Map &amp; Top Ranked Properties
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Compliance & Fair Housing Notice (Zillow Footer Standard) */}
        <div className="pt-6 border-t border-slate-100 text-center space-y-2.5 max-w-4xl mx-auto">
          <div className="flex items-center justify-center gap-3">
            <LivingLogo size="sm" />
            <span className="text-xs font-semibold text-slate-800">
              Global 360° Real Estate Construction &amp; Escrow Platform
            </span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            living.com is committed to ensuring digital accessibility and Equal Housing Opportunity across all global jurisdictions. All AI eligibility checks, country bank/government soft-copy dispatches, and 1.5% globally fixed broker bargain settlements follow transparent audit trails inside the platform.
          </p>
        </div>
      </div>

      {/* Architectural Skyline Silhouette Illustration (Zillow Signature Footer Art) */}
      <div className="w-full overflow-hidden border-t border-slate-100 bg-slate-50/70">
        <svg
          viewBox="0 0 1440 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-14 sm:h-16 text-teal-800/15"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 72V52H42V30H88V52H124V22H172V44H210V14H268V52H312V34H370V52H420V10H484V48H530V26H590V52H640V18H704V52H752V32H812V52H860V8H926V46H974V24H1038V52H1090V16H1154V48H1204V30H1264V52H1312V20H1380V52H1440V72H0Z"
            fill="currentColor"
          />
          <rect x="226" y="24" width="10" height="10" fill="white" fillOpacity="0.8" />
          <rect x="442" y="22" width="12" height="12" fill="white" fillOpacity="0.8" />
          <rect x="884" y="18" width="12" height="12" fill="white" fillOpacity="0.8" />
          <rect x="1112" y="26" width="10" height="10" fill="white" fillOpacity="0.8" />
        </svg>
      </div>
    </footer>
  );
};
