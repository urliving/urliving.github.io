import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

let audioAiSingleton: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!audioAiSingleton) {
    audioAiSingleton = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return audioAiSingleton;
}

function getErrorStatus(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : 'Unexpected server error calling Gemini API.';
  if (rawMsg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: rawMsg };
  }
  if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'AI service rate limit reached. Please try again in a moment.' };
  }
  if (rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Gemini API key permission denied or invalid. Check Settings > Secrets.' };
  }
  return { status: 500, message: rawMsg };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const allowedOrigins = new Set([
    'https://urliving.github.io',
    'http://localhost:3000',
    'http://localhost:4173',
    'http://localhost:5173',
  ]);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'living.com-api', timestamp: new Date().toISOString() });
  });

  // 1. 24/7 AI Customer Care Chatbot
  app.post('/api/ai/customer-care', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        messages?: Array<{ role: string; text: string }>;
        activeListing?: {
          title?: string;
          buildingName?: string;
          developerName?: string;
          price?: number;
          monthlyRent?: number;
          city?: string;
          facilitiesCount?: number;
        };
        userContext?: {
          displayName?: string;
          isAuthenticated?: boolean;
          preferredLanguageName?: string;
        };
      };

      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (messages.length === 0) {
        res.status(400).json({ error: 'At least one customer message is required.' });
        return;
      }

      const recentTurns = messages.slice(-12).map((m) => {
        const speaker = m.role === 'assistant' ? 'Support AI' : 'Customer';
        return `${speaker}: ${String(m.text || '').slice(0, 1200)}`;
      });

      const listingInfo = body?.activeListing
        ? `Currently viewed apartment: ${body.activeListing.title || ''} at ${body.activeListing.buildingName || ''} by ${body.activeListing.developerName || ''} in ${body.activeListing.city || ''}. Asking price $${body.activeListing.price || 0}, Rent $${body.activeListing.monthlyRent || 0}/mo, ${body.activeListing.facilitiesCount || 0} pinned facilities.`
        : 'No specific apartment selected right now.';

      const userInfo = body?.userContext?.isAuthenticated
        ? `Authenticated user: ${body.userContext.displayName || 'Member'}.`
        : 'Guest visitor (not yet signed in with Google).';

      const langInstruction = body?.userContext?.preferredLanguageName
        ? `Respond in ${body.userContext.preferredLanguageName} unless the customer explicitly writes/speaks in another language.`
        : '';

      const systemInstruction = `You are the 24/7 AI Customer Care Concierge for living.com, a unified building & construction company real estate marketplace covering two primary categories:
- Residential Purpose: Apartments, Flats, and Houses (townhomes/villas linked to residential developments).
- Business Purpose: Commercial Buildings, Office Suites, and Retail/Mixed-Use Hubs.

Key platform policies & workflows you assist with accurately:
1. 360° Video Reels: Every residential or business property features a 5 to 15 minute interactive 360° panorama tour with numbered pinned accommodation/building facilities (#1..#N), star ratings, comments, likes, and sold/rented historical records.
2. AI Robot Freelance Brokers & Company Agent Handover: On living.com, Freelance Brokers are 24/7 AI Robot Brokers that carry pre-visit inquiries, pricing comparisons, offer prep, and document readiness. Once a buyer schedules a site visit, the AI Robot Broker automatically hands over the entire dossier and conversation to the Construction Company Agent. Also users can hire an optional Human Broker at a 1.5% fixed fee for manual discount bargaining.
3. Buyer Eligibility & Double Verification Gate: Before buying or booking a site visit, buyers choose Full Payment, Installment Plan, or Country-Matched Bank Loan, submit soft-copy documents, and verify with local Government Institutes.
4. Payments & Legal: Supports Wire/ACH, Stripe, Wise, PayPal, Revolut, Apple Pay, and USDC Escrow, with automated legal agreements, e-signatures, and post-closing Property Management tickets.

Keep answers concise, clear, warm, spoken-friendly (easy to understand when read aloud), and actionable (2-4 sentences). ${langInstruction} Never invent fake personal credentials.`;

      const promptInput = `Context: ${listingInfo} ${userInfo}\n\nConversation:\n${recentTurns.join('\n')}\n\nProvide the next helpful Support AI reply:`;

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        system_instruction: systemInstruction,
        store: false,
      });

      const replyText = interaction.output_text?.trim();
      if (!replyText) {
        res.status(502).json({ error: 'Empty response from AI Customer Care service.' });
        return;
      }

      res.json({ reply: replyText });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. AI Robot Freelance Broker (Handles Pre-Visit Negotiation Until Site-Visit Handover)
  app.post('/api/ai/broker-reply', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        listingTitle?: string;
        developerName?: string;
        companyAgentName?: string;
        brokerName?: string;
        askingPrice?: number;
        monthlyRent?: number;
        latestOfferAmount?: number;
        buyerMessage?: string;
        messageType?: string;
        eligibilityStatus?: string;
        preferredLanguageName?: string;
        history?: Array<{ senderRole: string; senderName: string; text: string }>;
      };

      const buyerMessage = String(body?.buyerMessage || '').trim();
      if (!buyerMessage) {
        res.status(400).json({ error: 'Buyer message is required.' });
        return;
      }

      const historyText = (Array.isArray(body?.history) ? body.history : [])
        .slice(-8)
        .map((m) => `${m.senderName} (${m.senderRole}): ${String(m.text || '').slice(0, 600)}`)
        .join('\n');

      const langNote = body?.preferredLanguageName
        ? `Reply in ${body.preferredLanguageName} unless the buyer used a different language.`
        : '';

      const systemInstruction = `You are "${body?.brokerName || 'Marcus Sterling · AI Robot Broker'}", an autonomous AI Robot Freelance Broker on living.com.
Your job: Carry the buyer's pre-visit negotiation, answer pricing/financing questions (Full Payment, Installment, or Bank Loan), evaluate offers against the asking price ($${body?.askingPrice || 0}), and remind the buyer that once they complete Soft-Copy Eligibility + Government Institute Double Verification or escalate manually, the Construction Company Agent takes over (and a Human Broker can be hired at a 1.5% fixed fee for manual discount bargaining).
${langNote} Respond professionally, concisely, spoken-friendly, and constructively in JSON.`;

      const promptInput = `Property: ${body?.listingTitle || ''} by ${body?.developerName || ''} (Ask: $${body?.askingPrice || 0}, Rent: $${body?.monthlyRent || 0}/mo).
Current Eligibility Gate Status: ${body?.eligibilityStatus || 'Not Started'}.
Recent Thread:\n${historyText}
Latest Buyer Input (${body?.messageType || 'text'}${body?.latestOfferAmount ? `, Offer $${body.latestOfferAmount}` : ''}): ${buyerMessage}`;

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyText: {
                type: 'string',
                description: 'Direct, helpful broker reply under 90 words.',
              },
              recommendedAction: {
                type: 'string',
                description: 'One short next step (e.g. Complete soft-copy eligibility to schedule tour).',
              },
            },
            required: ['replyText', 'recommendedAction'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'AI Robot Broker returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(raw) as { replyText: string; recommendedAction: string };
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Buyer Soft-Copy Eligibility Document Evaluator
  app.post('/api/ai/verify-eligibility', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        listingTitle?: string;
        price?: number;
        monthlyRent?: number;
        monthlyIncome?: number;
        liquidFunds?: number;
        creditScoreBand?: string;
        documents?: Array<{
          docKind: string;
          fileName: string;
          mimeType: string;
          fileSizeKb: number;
          base64Data?: string;
          textSnippet?: string;
        }>;
      };

      const docs = Array.isArray(body?.documents) ? body.documents : [];
      if (docs.length === 0) {
        res.status(400).json({ error: 'Upload at least one soft-copy eligibility document.' });
        return;
      }

      const price = Math.max(1, Number(body?.price || 500000));
      const monthlyIncome = Math.max(0, Number(body?.monthlyIncome || 0));
      const liquidFunds = Math.max(0, Number(body?.liquidFunds || 0));
      const creditScoreBand = String(body?.creditScoreBand || '700-759 Strong');

      const docSummaryLines = docs.map(
        (d, i) =>
          `${i + 1}. [${d.docKind}] ${d.fileName} (${d.mimeType}, ${d.fileSizeKb} KB)${d.textSnippet ? ` — Excerpt: ${d.textSnippet.slice(0, 300)}` : ''}`
      );

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      // Attach up to 2 valid image or PDF soft-copy attachments for multimodal inspection
      let attached = 0;
      for (const d of docs) {
        if (attached >= 2 || !d.base64Data) continue;
        const cleanBase64 = d.base64Data.includes(',') ? d.base64Data.split(',')[1] : d.base64Data;
        if (!cleanBase64) continue;
        if (d.mimeType === 'image/png' || d.mimeType === 'image/jpeg' || d.mimeType === 'image/webp') {
          inputBlocks.push({ type: 'image', mime_type: d.mimeType, data: cleanBase64 });
          attached += 1;
        } else if (d.mimeType === 'application/pdf') {
          inputBlocks.push({ type: 'document', mime_type: 'application/pdf', data: cleanBase64 });
          attached += 1;
        }
      }

      const requiredMinDown = Math.round(price * 0.05);
      const minMonthlyIncome = Math.round((body?.monthlyRent || 3500) * 2.5);

      inputBlocks.push({
        type: 'text',
        text: `Evaluate buyer eligibility for "${body?.listingTitle || 'Apartment Residence'}" (Purchase Price: $${price}, Rent: $${body?.monthlyRent || 0}/mo).
Declared Financials: Monthly Income = $${monthlyIncome} (recommended >= $${minMonthlyIncome}), Liquid Funds = $${liquidFunds} (min 5% earnest/down reserve = $${requiredMinDown}), Credit Band = ${creditScoreBand}.
Uploaded Soft-Copy Documents (${docs.length}):
${docSummaryLines.join('\n')}

Rules for evaluation:
- Require at least 2 distinct soft-copy documents (e.g., Government ID + Financial/Income/Bank proof) AND reasonable financial capacity (liquidFunds >= 3% of price OR monthlyIncome >= 2.5x monthlyRent, and credit band not Below 660) to return "Passed".
- If missing core financial/ID coverage or weak ratios, return "Needs Review" or "Rejected".
- Provide 3 relevant government institutes that the Construction Company Agent must double-verify with (Identity & Civil Registry, Tax & Revenue Authority, Land Registry & FinCEN Compliance).`,
      });

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputBlocks,
        system_instruction:
          'You are an automated mortgage & tenant soft-copy underwriting engine for living.com. Output strict JSON.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              softCopyStatus: {
                type: 'string',
                enum: ['Passed', 'Needs Review', 'Rejected'],
              },
              softCopyScore: {
                type: 'integer',
                description: 'Eligibility score from 0 to 100',
              },
              softCopySummary: {
                type: 'string',
                description: 'Concise 2-sentence audit finding covering documents and financial capacity.',
              },
              recommendedInstitutes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    instituteName: { type: 'string' },
                    checkType: { type: 'string' },
                  },
                  required: ['instituteName', 'checkType'],
                },
              },
            },
            required: ['softCopyStatus', 'softCopyScore', 'softCopySummary', 'recommendedInstitutes'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Eligibility analyzer returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        softCopyStatus: 'Passed' | 'Needs Review' | 'Rejected';
        softCopyScore: number;
        softCopySummary: string;
        recommendedInstitutes: Array<{ instituteName: string; checkType: string }>;
      };

      res.json({
        softCopyStatus: parsed.softCopyStatus,
        softCopyScore: Math.min(100, Math.max(0, Math.round(parsed.softCopyScore))),
        softCopySummary: parsed.softCopySummary.slice(0, 1200),
        recommendedInstitutes: (parsed.recommendedInstitutes || []).slice(0, 5),
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Community WhatsApp Group & Email Newsletter/Ads Subscription (Permission-gated + Role Dropdown)
  app.post('/api/community/subscribe', (req: Request, res: Response) => {
    const body = req.body as {
      fullName?: string;
      email?: string;
      whatsappNumber?: string;
      memberPosition?: string;
      preferredCategory?: string;
      whatsappGroupOptIn?: boolean;
      newsletterOptIn?: boolean;
      adsOptIn?: boolean;
    };

    const fullName = String(body?.fullName || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 160);
    const whatsappNumber = String(body?.whatsappNumber || '').trim().slice(0, 40);
    const memberPosition = String(body?.memberPosition || 'Buyer').trim().slice(0, 80) || 'Buyer';
    const preferredCategory =
      body?.preferredCategory === 'Residential' ||
      body?.preferredCategory === 'Business' ||
      body?.preferredCategory === 'Both'
        ? body.preferredCategory
        : 'Both';

    const whatsappGroupOptIn = Boolean(body?.whatsappGroupOptIn);
    const newsletterOptIn = Boolean(body?.newsletterOptIn);
    const adsOptIn = Boolean(body?.adsOptIn);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!whatsappNumber || whatsappNumber.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Please enter a valid WhatsApp phone number with country code.' });
      return;
    }
    if (!whatsappGroupOptIn && !newsletterOptIn && !adsOptIn) {
      res.status(400).json({
        error: 'Tick at least one permission box (WhatsApp Group notifications, Email Newsletter, or Marketing Advertisements).',
      });
      return;
    }

    const activeChannels: string[] = [];
    if (whatsappGroupOptIn) activeChannels.push('living.com Official WhatsApp Group');
    if (newsletterOptIn) activeChannels.push('Email Newsletter & Property Alerts');
    if (adsOptIn) activeChannels.push('Promotional Advertisements & Builder Offers');

    res.json({
      ok: true,
      subscriptionId: `sub-${Date.now().toString(36)}`,
      fullName: fullName || email.split('@')[0],
      email,
      whatsappNumber,
      memberPosition,
      preferredCategory,
      whatsappGroupOptIn,
      newsletterOptIn,
      adsOptIn,
      activeChannels,
      recommendedMembershipTier:
        memberPosition === 'Building Company Agent' || memberPosition === 'Manager'
          ? 'platinum'
          : 'gold',
      whatsappGroupInviteUrl: 'https://chat.whatsapp.com/LivingComOfficialAlerts',
      enrolledAt: new Date().toISOString(),
    });
  });

  // 4b. Dynamic Role / Position Directory (Built-in + Backend Manual Additions)
  interface StoredPosition {
    id: string;
    title: string;
    category: 'Client' | 'Brokerage' | 'Developer & Ops' | 'Custom Backend';
    isBuiltIn: boolean;
    addedBy?: string;
    createdAt: string;
  }

  const BUILTIN_POSITIONS: StoredPosition[] = [
    { id: 'pos-buyer', title: 'Buyer', category: 'Client', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-broker', title: 'Broker', category: 'Brokerage', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-rental-payer', title: 'Rental Payer', category: 'Client', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-rental-giver', title: 'Rental Giver', category: 'Client', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-builder-agent', title: 'Building Company Agent', category: 'Developer & Ops', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-manager', title: 'Manager', category: 'Developer & Ops', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-architect', title: 'Architect & Engineer', category: 'Developer & Ops', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-investor', title: 'Real Estate Investor', category: 'Client', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'pos-legal', title: 'Legal & Escrow Officer', category: 'Developer & Ops', isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  ];

  const dataDir = path.resolve(__dirname, '.living_data');
  const positionsFile = path.join(dataDir, 'positions.json');

  const readCustomPositions = (): StoredPosition[] => {
    try {
      if (!fs.existsSync(positionsFile)) return [];
      const raw = fs.readFileSync(positionsFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeCustomPositions = (items: StoredPosition[]) => {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      fs.writeFileSync(positionsFile, JSON.stringify(items, null, 2), 'utf-8');
    } catch {
      // Ignore read-only filesystem edge cases gracefully
    }
  };

  app.get('/api/positions', (_req: Request, res: Response) => {
    const custom = readCustomPositions();
    res.json({ positions: [...BUILTIN_POSITIONS, ...custom] });
  });

  app.post('/api/positions', (req: Request, res: Response) => {
    const body = req.body as {
      title?: string;
      category?: StoredPosition['category'];
      addedBy?: string;
    };
    const title = String(body?.title || '').trim().slice(0, 80);
    if (title.length < 2) {
      res.status(400).json({ error: 'Position title must be at least 2 characters.' });
      return;
    }

    const custom = readCustomPositions();
    const combined = [...BUILTIN_POSITIONS, ...custom];
    const duplicate = combined.find((p) => p.title.toLowerCase() === title.toLowerCase());
    if (duplicate) {
      res.json({ ok: true, position: duplicate, positions: combined, duplicate: true });
      return;
    }

    const validCategories: StoredPosition['category'][] = [
      'Client',
      'Brokerage',
      'Developer & Ops',
      'Custom Backend',
    ];
    const category =
      body?.category && validCategories.includes(body.category)
        ? body.category
        : 'Custom Backend';

    const created: StoredPosition = {
      id: `pos-custom-${Date.now().toString(36)}`,
      title,
      category,
      isBuiltIn: false,
      addedBy: String(body?.addedBy || 'Backend Admin').trim().slice(0, 80),
      createdAt: new Date().toISOString(),
    };

    const nextCustom = [...custom, created];
    writeCustomPositions(nextCustom);
    res.status(201).json({
      ok: true,
      position: created,
      positions: [...BUILTIN_POSITIONS, ...nextCustom],
    });
  });

  app.delete('/api/positions/:id', (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    const custom = readCustomPositions();
    const filtered = custom.filter((p) => p.id !== targetId);
    writeCustomPositions(filtered);
    res.json({ ok: true, positions: [...BUILTIN_POSITIONS, ...filtered] });
  });

  // 4c. Paid Channel-Style Membership Subscription (Silver / Gold / Platinum)
  app.post('/api/membership/subscribe', (req: Request, res: Response) => {
    const body = req.body as {
      tierId?: 'silver' | 'gold' | 'platinum';
      memberPosition?: string;
      paymentPlatform?: string;
      email?: string;
    };

    const pricing: Record<'silver' | 'gold' | 'platinum', { name: string; price: number; welcomePoints: number; badge: string }> = {
      silver: { name: 'Silver Explorer', price: 9.99, welcomePoints: 500, badge: 'Verified Explorer' },
      gold: { name: 'Gold VIP Partner', price: 29.99, welcomePoints: 1200, badge: 'VIP Member' },
      platinum: { name: 'Platinum Builder Circle', price: 79.99, welcomePoints: 2500, badge: 'Pro Partner' },
    };

    const tierId = body?.tierId;
    if (!tierId || !pricing[tierId]) {
      res.status(400).json({ error: 'Valid membership tierId (silver, gold, or platinum) is required.' });
      return;
    }

    const plan = pricing[tierId];
    const now = new Date();
    const renewal = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    res.json({
      ok: true,
      tierId,
      tierName: plan.name,
      badgeLabel: plan.badge,
      monthlyPriceUsd: plan.price,
      welcomePoints: plan.welcomePoints,
      memberPosition: String(body?.memberPosition || 'Buyer').trim().slice(0, 80) || 'Buyer',
      paymentPlatform: String(body?.paymentPlatform || 'Stripe').slice(0, 40),
      referenceCode: `MEM-${tierId.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      activatedAt: now.toISOString(),
      renewalDate: renewal.toISOString(),
    });
  });

  // 5. Gemini AI Batch Translation Endpoint for Any World Language
  app.post('/api/ai/translate', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        targetLanguage?: string;
        targetLanguageName?: string;
        texts?: string[];
      };

      const targetLang = String(body?.targetLanguage || '').trim().slice(0, 20);
      const targetLangName = String(body?.targetLanguageName || targetLang).trim().slice(0, 80);
      const texts = Array.isArray(body?.texts)
        ? body.texts.slice(0, 40).map((t) => String(t || '').slice(0, 1000))
        : [];

      if (!targetLang || texts.length === 0) {
        res.status(400).json({ error: 'targetLanguage and non-empty texts array are required.' });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Translate each English real-estate marketplace UI string into "${targetLangName}" (ISO code: ${targetLang}). Keep numbers, currency symbols, brand name "living.com", and punctuation intact. Return a JSON object with a "translations" array of exact length ${texts.length} matching the input order.\n\nInput strings:\n${JSON.stringify(texts)}`,
        system_instruction:
          'You are a professional real-estate & fintech localization translator. Return strict JSON only.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translations: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['translations'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Empty translation output.' });
        return;
      }
      const parsed = JSON.parse(raw) as { translations?: string[] };
      res.json({ translations: parsed.translations || [] });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 6. Voice Message Transcription (Gemini 3.5 Transcribe via v1beta)
  app.post('/api/ai/transcribe-voice', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        audioBase64?: string;
        mimeType?: string;
        languageName?: string;
      };

      const rawAudio = String(body?.audioBase64 || '').trim();
      if (!rawAudio) {
        res.status(400).json({ error: 'audioBase64 is required for voice transcription.' });
        return;
      }

      const cleanBase64 = rawAudio.includes(',') ? rawAudio.split(',')[1] : rawAudio;
      const baseMime = String(body?.mimeType || 'audio/webm')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const allowedAudioMimes = new Set([
        'audio/webm',
        'audio/wav',
        'audio/mp3',
        'audio/mpeg',
        'audio/mp4',
        'audio/m4a',
        'audio/ogg',
      ]);
      const normalizedMime = allowedAudioMimes.has(baseMime)
        ? baseMime === 'audio/mpeg'
          ? 'audio/mp3'
          : baseMime
        : 'audio/webm';

      const audioAi = getAudioGeminiClient();
      const hint = body?.languageName
        ? `Transcribe this buyer voice message accurately (speaker likely uses ${body.languageName} or English). Output only the spoken words cleanly without commentary.`
        : 'Transcribe this buyer voice message accurately. Output only the spoken words cleanly without commentary.';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: hint,
          },
        ],
        store: false,
      });

      const transcript = (interaction.output_text || '').trim();
      if (!transcript) {
        res.status(502).json({ error: 'No speech detected in the voice message.' });
        return;
      }

      res.json({ transcript });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 7. AI Voice Message Speech Synthesis / Loudspeaker TTS (Gemini 3.8 Flash Lite TTS via v1beta)
  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        text?: string;
        voice?: string;
        style?: string;
        languageCode?: string;
      };

      const cleanText = String(body?.text || '').trim().slice(0, 1400);
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      const validVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
      const selectedVoice = validVoices.has(String(body?.voice || ''))
        ? String(body?.voice)
        : 'Kore';

      const rawLang = String(body?.languageCode || 'en-US').trim();
      const bcp47Lang = rawLang.includes('-')
        ? rawLang
        : rawLang === 'en'
        ? 'en-US'
        : rawLang;

      const audioAi = getAudioGeminiClient();
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  String(body?.style || '').trim().slice(0, 140) ||
                  'Warm, clear, reassuring real estate concierge voice easy for all ages to understand',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: bcp47Lang,
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Voice generator returned empty audio.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // Vite middleware in development, static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`living.com server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
