import { findLanguageByCode } from '../data/worldLocales';

const SEPARATOR = '\n[[LSEP]]\n';
const CACHE_PREFIX = 'living_tr_v1_';
const MAX_CACHE_ENTRIES = 2200;

interface TextTrackEntry {
  original: string;
  lastWritten: string | null;
}

type AttrTrackMap = Record<string, { original: string; lastWritten: string | null }>;

const textNodeMap = new WeakMap<Text, TextTrackEntry>();
const elementAttrMap = new WeakMap<Element, AttrTrackMap>();
const memoryCache = new Map<string, Map<string, string>>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'CODE', 'PRE', 'TEXTAREA']);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

let currentLang = 'en';
let observer: MutationObserver | null = null;
let pendingTimer: number | null = null;
let applyingDom = false;
let translationStatusListener: ((busy: boolean) => void) | null = null;

export function setTranslationBusyListener(cb: ((busy: boolean) => void) | null) {
  translationStatusListener = cb;
}

function getLangCache(lang: string): Map<string, string> {
  let cache = memoryCache.get(lang);
  if (!cache) {
    cache = new Map<string, string>();
    try {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${lang}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        Object.entries(parsed).forEach(([k, v]) => {
          cache!.set(k, v);
        });
      }
    } catch {
      // Ignore storage errors
    }
    memoryCache.set(lang, cache);
  }
  return cache;
}

function persistLangCache(lang: string, cache: Map<string, string>) {
  try {
    const entries = Array.from(cache.entries()).slice(-MAX_CACHE_ENTRIES);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    localStorage.setItem(`${CACHE_PREFIX}${lang}`, JSON.stringify(obj));
  } catch {
    // Ignore storage quota errors
  }
}

function shouldSkipElement(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (
      curr.getAttribute('data-no-translate') === 'true' ||
      curr.getAttribute('translate') === 'no' ||
      curr.classList.contains('notranslate')
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function shouldSkipText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2) return true;
  // Must contain at least two letters
  const letters = trimmed.match(/\p{L}/gu);
  if (!letters || letters.length < 2) return true;
  // Brand & codes & currency-only values
  if (/^living\.com$/i.test(trimmed)) return true;
  if (/^(SHA256|GOV-DV|CHART|REF)-[A-Z0-9-]+$/i.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^[A-Z]{2,4}\s*[-+]?[\d,.\sKM]+$/i.test(trimmed)) return true;
  return false;
}

function splitWhitespace(raw: string): { lead: string; core: string; trail: string } {
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return { lead: '', core: raw, trail: '' };
  return { lead: match[1] || '', core: match[2] || '', trail: match[3] || '' };
}

async function fetchGoogleTranslateBatch(
  texts: string[],
  targetLang: string
): Promise<string[]> {
  if (texts.length === 0) return [];
  const joined = texts.join(SEPARATOR);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(joined)}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as Array<Array<[string, ...unknown[]]>>;
  const fullTranslated = (data?.[0] || []).map((seg) => seg[0] || '').join('');
  const parts = fullTranslated.split(/\s*\[\[LSEP\]\]\s*/);
  if (parts.length === texts.length) {
    return parts.map((p, idx) => p.trim() || texts[idx]);
  }
  // Fallback: translate items individually if separator count differed
  return Promise.all(
    texts.map(async (item) => {
      try {
        const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
          targetLang
        )}&dt=t&q=${encodeURIComponent(item)}`;
        const r = await fetch(singleUrl);
        if (!r.ok) return item;
        const d = (await r.json()) as Array<Array<[string, ...unknown[]]>>;
        return (d?.[0] || []).map((s) => s[0] || '').join('').trim() || item;
      } catch {
        return item;
      }
    })
  );
}

async function fetchGeminiBatchFallback(
  texts: string[],
  targetLang: string
): Promise<string[]> {
  const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
  const info = findLanguageByCode(targetLang);
  const resp = await fetch(`${apiBase}/api/ai/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguage: targetLang,
      targetLanguageName: info.name,
      texts,
    }),
  });
  const ct = resp.headers.get('content-type') || '';
  if (!resp.ok || !ct.includes('application/json')) {
    throw new Error('Gemini translate route unavailable');
  }
  const data = (await resp.json()) as { translations?: string[] };
  if (Array.isArray(data.translations) && data.translations.length === texts.length) {
    return data.translations;
  }
  throw new Error('Mismatched translation array');
}

async function translateBatch(texts: string[], targetLang: string): Promise<string[]> {
  try {
    return await fetchGoogleTranslateBatch(texts, targetLang);
  } catch {
    try {
      return await fetchGeminiBatchFallback(texts, targetLang);
    } catch {
      return texts;
    }
  }
}

function applyDocumentDirection(lang: string) {
  const info = findLanguageByCode(lang);
  document.documentElement.lang = lang || 'en';
  document.documentElement.dir = info.rtl ? 'rtl' : 'ltr';
}

function collectDomTargets(root: Element): {
  textTargets: Array<{ node: Text; entry: TextTrackEntry; core: string; lead: string; trail: string }>;
  attrTargets: Array<{ el: Element; attr: string; original: string; core: string; lead: string; trail: string }>;
} {
  const textTargets: Array<{
    node: Text;
    entry: TextTrackEntry;
    core: string;
    lead: string;
    trail: string;
  }> = [];
  const attrTargets: Array<{
    el: Element;
    attr: string;
    original: string;
    core: string;
    lead: string;
    trail: string;
  }> = [];

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n = walker.nextNode();
  while (n) {
    const textNode = n as Text;
    const parent = textNode.parentElement;
    if (parent && !shouldSkipElement(parent)) {
      const val = textNode.nodeValue || '';
      let entry = textNodeMap.get(textNode);
      if (!entry) {
        entry = { original: val, lastWritten: null };
        textNodeMap.set(textNode, entry);
      } else if (entry.lastWritten !== null && val !== entry.lastWritten) {
        // React updated this Text node dynamically with new source text
        entry.original = val;
        entry.lastWritten = null;
      }

      if (!shouldSkipText(entry.original)) {
        const { lead, core, trail } = splitWhitespace(entry.original);
        textTargets.push({ node: textNode, entry, core, lead, trail });
      }
    }
    n = walker.nextNode();
  }

  const allEls = root.querySelectorAll('[placeholder],[title],[aria-label]');
  allEls.forEach((el) => {
    if (shouldSkipElement(el)) return;
    let map = elementAttrMap.get(el);
    if (!map) {
      map = {};
      elementAttrMap.set(el, map);
    }
    for (const attr of TRANSLATABLE_ATTRS) {
      const val = el.getAttribute(attr);
      if (!val) continue;
      let attrEntry = map[attr];
      if (!attrEntry) {
        attrEntry = { original: val, lastWritten: null };
        map[attr] = attrEntry;
      } else if (attrEntry.lastWritten !== null && val !== attrEntry.lastWritten) {
        attrEntry.original = val;
        attrEntry.lastWritten = null;
      }
      if (!shouldSkipText(attrEntry.original)) {
        const { lead, core, trail } = splitWhitespace(attrEntry.original);
        attrTargets.push({
          el,
          attr,
          original: attrEntry.original,
          core,
          lead,
          trail,
        });
      }
    }
  });

  return { textTargets, attrTargets };
}

export function restoreOriginalEnglish() {
  currentLang = 'en';
  applyDocumentDirection('en');
  const root = document.getElementById('root') || document.body;
  if (!root) return;

  applyingDom = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n = walker.nextNode();
    while (n) {
      const textNode = n as Text;
      const entry = textNodeMap.get(textNode);
      if (entry && entry.lastWritten !== null) {
        if (textNode.nodeValue === entry.lastWritten) {
          textNode.nodeValue = entry.original;
        } else {
          entry.original = textNode.nodeValue || '';
        }
        entry.lastWritten = null;
      }
      n = walker.nextNode();
    }

    root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => {
      const map = elementAttrMap.get(el);
      if (!map) return;
      for (const attr of TRANSLATABLE_ATTRS) {
        const attrEntry = map[attr];
        if (attrEntry && attrEntry.lastWritten !== null) {
          if (el.getAttribute(attr) === attrEntry.lastWritten) {
            el.setAttribute(attr, attrEntry.original);
          } else {
            attrEntry.original = el.getAttribute(attr) || '';
          }
          attrEntry.lastWritten = null;
        }
      }
    });
  } finally {
    observer?.takeRecords();
    applyingDom = false;
  }
}

export async function runDomTranslationPass(targetLang: string) {
  currentLang = targetLang;
  if (!targetLang || targetLang === 'en') {
    restoreOriginalEnglish();
    return;
  }

  applyDocumentDirection(targetLang);
  const root = document.getElementById('root') || document.body;
  if (!root) return;

  const cache = getLangCache(targetLang);
  const { textTargets, attrTargets } = collectDomTargets(root);

  const missingSet = new Set<string>();
  for (const t of textTargets) {
    if (!cache.has(t.core)) missingSet.add(t.core);
  }
  for (const a of attrTargets) {
    if (!cache.has(a.core)) missingSet.add(a.core);
  }

  const missingList = Array.from(missingSet);
  if (missingList.length > 0) {
    translationStatusListener?.(true);
    try {
      const CHUNK_SIZE = 20;
      const chunks: string[][] = [];
      for (let i = 0; i < missingList.length; i += CHUNK_SIZE) {
        chunks.push(missingList.slice(i, i + CHUNK_SIZE));
      }
      await Promise.all(
        chunks.map(async (chunk) => {
          const translated = await translateBatch(chunk, targetLang);
          chunk.forEach((src, idx) => {
            cache.set(src, translated[idx] || src);
          });
        })
      );
      persistLangCache(targetLang, cache);
    } finally {
      translationStatusListener?.(false);
    }
  }

  // Stop if language changed mid-flight
  if (currentLang !== targetLang) return;

  applyingDom = true;
  try {
    for (const t of textTargets) {
      const translatedCore = cache.get(t.core);
      if (translatedCore) {
        const nextVal = `${t.lead}${translatedCore}${t.trail}`;
        if (t.node.nodeValue !== nextVal) {
          t.node.nodeValue = nextVal;
        }
        t.entry.lastWritten = nextVal;
      }
    }

    for (const a of attrTargets) {
      const translatedCore = cache.get(a.core);
      if (translatedCore) {
        const nextVal = `${a.lead}${translatedCore}${a.trail}`;
        if (a.el.getAttribute(a.attr) !== nextVal) {
          a.el.setAttribute(a.attr, nextVal);
        }
        const map = elementAttrMap.get(a.el);
        if (map && map[a.attr]) {
          map[a.attr].lastWritten = nextVal;
        }
      }
    }
  } finally {
    observer?.takeRecords();
    applyingDom = false;
  }
}

export function startTranslationObserver(getLanguage: () => string) {
  if (observer) return;
  const root = document.getElementById('root') || document.body;
  if (!root) return;

  const schedulePass = () => {
    const lang = getLanguage();
    if (!lang || lang === 'en') return;
    if (pendingTimer !== null) window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(() => {
      pendingTimer = null;
      void runDomTranslationPass(getLanguage());
    }, 90);
  };

  observer = new MutationObserver(() => {
    if (applyingDom) return;
    schedulePass();
  });

  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

export function stopTranslationObserver() {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  observer?.disconnect();
  observer = null;
}
