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
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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

      const systemInstruction = `You are the 24/7 AI Customer Care Concierge for living.com, a unified building & construction company real estate marketplace covering two primary categories:
- Residential Purpose: Apartments, Flats, and Houses (townhomes/villas linked to residential developments).
- Business Purpose: Commercial Buildings, Office Suites, and Retail/Mixed-Use Hubs.

Key platform policies & workflows you assist with accurately:
1. 360° Video Reels: Every residential or business property features a 5 to 15 minute interactive 360° panorama tour with numbered pinned accommodation/building facilities (#1..#N), star ratings, comments, likes, and sold/rented historical records.
2. AI Robot Freelance Brokers & Company Agent Handover: On living.com, Freelance Brokers are 24/7 AI Robot Brokers that carry pre-visit inquiries, pricing comparisons, offer prep, and document readiness. Once a buyer schedules a site visit, the AI Robot Broker automatically hands over the entire dossier and conversation to the Construction Company Agent.
3. Buyer Eligibility & Double Verification Gate: Before scheduling any site visit, buyers must pass a two-step check: (a) Soft-Copy Document Eligibility Test (Government ID, Income/Tax proof, Bank/Pre-approval funds), followed by (b) Double Verification by the Construction Company Agent with the relevant Government Institutes (Civil/ID Registry, Tax Authority, Land & Lien Bureau).
4. Payments & Legal: Supports Wire/ACH, Stripe, Wise, PayPal, Revolut, Apple Pay, and USDC Escrow, with automated legal agreements, e-signatures, and post-closing Property Management tickets.

Keep answers concise, clear, warm, and actionable (2–4 sentences or short steps). Never invent fake personal credentials.`;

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

      const systemInstruction = `You are "${body?.brokerName || 'Marcus Sterling · AI Robot Broker'}", an autonomous AI Robot Freelance Broker on living.com.
Your job: Carry the buyer's pre-visit negotiation, answer pricing/financing questions, evaluate offers against the asking price ($${body?.askingPrice || 0}), and remind the buyer that once they complete Soft-Copy Eligibility + Government Institute Double Verification and schedule a Site Visit, you will seamlessly hand over the deal to Construction Company Agent "${body?.companyAgentName || 'the Developer Agent'}".
Respond professionally, concisely, and constructively in JSON.`;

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

  // 4. Community WhatsApp Group & Email Newsletter/Ads Subscription (Permission-gated)
  app.post('/api/community/subscribe', (req: Request, res: Response) => {
    const body = req.body as {
      fullName?: string;
      email?: string;
      whatsappNumber?: string;
      preferredCategory?: string;
      whatsappGroupOptIn?: boolean;
      newsletterOptIn?: boolean;
      adsOptIn?: boolean;
    };

    const fullName = String(body?.fullName || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 160);
    const whatsappNumber = String(body?.whatsappNumber || '').trim().slice(0, 40);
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
      preferredCategory,
      whatsappGroupOptIn,
      newsletterOptIn,
      adsOptIn,
      activeChannels,
      whatsappGroupInviteUrl: 'https://chat.whatsapp.com/LivingComOfficialAlerts',
      enrolledAt: new Date().toISOString(),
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
