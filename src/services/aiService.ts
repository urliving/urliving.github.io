import { CreditScoreBand, Listing, SoftCopyStatus } from '../types/marketplace';

export interface CustomerCareMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export async function askCustomerCareAI(params: {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  activeListing?: Listing;
  displayName?: string;
  isAuthenticated?: boolean;
}): Promise<string> {
  const res = await fetch('/api/ai/customer-care', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: params.messages,
      activeListing: params.activeListing
        ? {
            title: params.activeListing.title,
            buildingName: params.activeListing.buildingName,
            developerName: params.activeListing.developerName,
            price: params.activeListing.price,
            monthlyRent: params.activeListing.monthlyRent,
            city: params.activeListing.city,
            facilitiesCount: params.activeListing.facilities.length,
          }
        : undefined,
      userContext: {
        displayName: params.displayName,
        isAuthenticated: params.isAuthenticated,
      },
    }),
  });

  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'Customer care AI request failed.');
  }
  return data.reply;
}

export async function requestAiRobotBrokerReply(params: {
  listingTitle: string;
  developerName: string;
  companyAgentName: string;
  brokerName: string;
  askingPrice: number;
  monthlyRent: number;
  latestOfferAmount?: number;
  buyerMessage: string;
  messageType: string;
  eligibilityStatus: string;
  history: Array<{ senderRole: string; senderName: string; text: string }>;
}): Promise<{ replyText: string; recommendedAction: string }> {
  const res = await fetch('/api/ai/broker-reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as { replyText?: string; recommendedAction?: string; error?: string };
  if (!res.ok || !data.replyText) {
    throw new Error(data.error || 'AI Robot Broker response failed.');
  }
  return {
    replyText: data.replyText,
    recommendedAction: data.recommendedAction || 'Complete eligibility verification to schedule your site visit.',
  };
}

export async function analyzeSoftCopyEligibilityAI(params: {
  listingTitle: string;
  price: number;
  monthlyRent: number;
  monthlyIncome: number;
  liquidFunds: number;
  creditScoreBand: CreditScoreBand;
  documents: Array<{
    docKind: string;
    fileName: string;
    mimeType: string;
    fileSizeKb: number;
    base64Data?: string;
    textSnippet?: string;
  }>;
}): Promise<{
  softCopyStatus: SoftCopyStatus;
  softCopyScore: number;
  softCopySummary: string;
  recommendedInstitutes: Array<{ instituteName: string; checkType: string }>;
}> {
  const res = await fetch('/api/ai/verify-eligibility', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as {
    softCopyStatus?: SoftCopyStatus;
    softCopyScore?: number;
    softCopySummary?: string;
    recommendedInstitutes?: Array<{ instituteName: string; checkType: string }>;
    error?: string;
  };
  if (!res.ok || !data.softCopyStatus) {
    throw new Error(data.error || 'Soft-copy eligibility analysis failed.');
  }
  return {
    softCopyStatus: data.softCopyStatus,
    softCopyScore: Number(data.softCopyScore ?? 0),
    softCopySummary: data.softCopySummary || '',
    recommendedInstitutes: data.recommendedInstitutes || [],
  };
}
