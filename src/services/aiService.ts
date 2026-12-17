import { CreditScoreBand, Listing, SoftCopyStatus } from '../types/marketplace';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function parseJsonOrThrow(res: Response): Promise<Record<string, unknown>> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'AI server routes are unavailable on static hosting. Publish the backend in AI Studio and set VITE_API_BASE_URL in GitHub repository variables.'
    );
  }
  return (await res.json()) as Record<string, unknown>;
}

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
  preferredLanguageName?: string;
}): Promise<string> {
  const res = await fetch(apiUrl('/api/ai/customer-care'), {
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
        preferredLanguageName: params.preferredLanguageName,
      },
    }),
  });

  const data = (await parseJsonOrThrow(res)) as { reply?: string; error?: string };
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
  preferredLanguageName?: string;
  history: Array<{ senderRole: string; senderName: string; text: string }>;
}): Promise<{ replyText: string; recommendedAction: string }> {
  const res = await fetch(apiUrl('/api/ai/broker-reply'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await parseJsonOrThrow(res)) as {
    replyText?: string;
    recommendedAction?: string;
    error?: string;
  };
  if (!res.ok || !data.replyText) {
    throw new Error(data.error || 'AI Robot Broker response failed.');
  }
  return {
    replyText: data.replyText,
    recommendedAction:
      data.recommendedAction || 'Complete eligibility verification to schedule your site visit.',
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
  const res = await fetch(apiUrl('/api/ai/verify-eligibility'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await parseJsonOrThrow(res)) as {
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

export async function transcribeVoiceAudio(params: {
  audioBase64: string;
  mimeType: string;
  languageName?: string;
}): Promise<string> {
  const res = await fetch(apiUrl('/api/ai/transcribe-voice'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await parseJsonOrThrow(res)) as { transcript?: string; error?: string };
  if (!res.ok || !data.transcript) {
    throw new Error(data.error || 'Voice transcription failed.');
  }
  return data.transcript;
}

export async function synthesizeSpeechAudio(params: {
  text: string;
  voice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  style?: string;
  languageCode?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch(apiUrl('/api/ai/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await parseJsonOrThrow(res)) as {
    audioBase64?: string;
    mimeType?: string;
    error?: string;
  };
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || 'Speech generation failed.');
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
  };
}
