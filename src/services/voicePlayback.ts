import { synthesizeSpeechAudio } from './aiService';

export type PlaybackStatus = 'idle' | 'loading' | 'playing';

type StateListener = (activeMessageId: string | null, status: PlaybackStatus) => void;

const ttsAudioCache = new Map<string, string>();
let currentAudioEl: HTMLAudioElement | null = null;
let currentAudioCtx: AudioContext | null = null;
let currentMessageId: string | null = null;
let currentStatus: PlaybackStatus = 'idle';
const listeners = new Set<StateListener>();

function notifyListeners() {
  for (const listener of listeners) {
    listener(currentMessageId, currentStatus);
  }
}

export function subscribeVoicePlayback(listener: StateListener): () => void {
  listeners.add(listener);
  listener(currentMessageId, currentStatus);
  return () => {
    listeners.delete(listener);
  };
}

export function stopAiVoicePlayback(): void {
  if (currentAudioEl) {
    try {
      currentAudioEl.pause();
      currentAudioEl.currentTime = 0;
    } catch {
      // Ignore cleanup error
    }
    currentAudioEl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel error
    }
  }

  currentMessageId = null;
  currentStatus = 'idle';
  notifyListeners();
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/🎤\s*\[Voice[^\]]*\]\s*/gi, '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const byteChars = atob(base64);
  const byteNumbers = new Array<number>(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function speakWithBrowserFallback(
  messageId: string,
  text: string,
  languageCode: string,
  loudspeakerMode: boolean
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      currentMessageId = null;
      currentStatus = 'idle';
      notifyListeners();
      resolve();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = languageCode || 'en-US';
      utter.volume = 1.0;
      utter.rate = loudspeakerMode ? 0.96 : 1.02;
      utter.pitch = 1.0;

      currentMessageId = messageId;
      currentStatus = 'playing';
      notifyListeners();

      utter.onend = () => {
        if (currentMessageId === messageId) {
          currentMessageId = null;
          currentStatus = 'idle';
          notifyListeners();
        }
        resolve();
      };
      utter.onerror = () => {
        if (currentMessageId === messageId) {
          currentMessageId = null;
          currentStatus = 'idle';
          notifyListeners();
        }
        resolve();
      };

      window.speechSynthesis.speak(utter);
    } catch {
      currentMessageId = null;
      currentStatus = 'idle';
      notifyListeners();
      resolve();
    }
  });
}

export async function playAiVoiceMessage(params: {
  messageId: string;
  text: string;
  voice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  style?: string;
  languageCode?: string;
  loudspeakerMode?: boolean;
}): Promise<void> {
  const {
    messageId,
    text,
    voice = 'Kore',
    style,
    languageCode = 'en-US',
    loudspeakerMode = true,
  } = params;

  // Toggle off if clicking the same playing/loading message
  if (currentMessageId === messageId && currentStatus !== 'idle') {
    stopAiVoicePlayback();
    return;
  }

  stopAiVoicePlayback();

  const spokenText = cleanTextForSpeech(text);
  if (!spokenText) return;

  currentMessageId = messageId;
  currentStatus = 'loading';
  notifyListeners();

  const cacheKey = `${messageId}:${voice}:${languageCode}:${spokenText.slice(0, 80)}`;
  let audioUrl = ttsAudioCache.get(cacheKey);

  try {
    if (!audioUrl) {
      const tts = await synthesizeSpeechAudio({
        text: spokenText,
        voice,
        style,
        languageCode,
      });
      audioUrl = base64ToBlobUrl(tts.audioBase64, tts.mimeType);
      ttsAudioCache.set(cacheKey, audioUrl);
    }

    // Check if cancelled while fetching TTS
    if (currentMessageId !== messageId) return;

    const audio = new Audio(audioUrl);
    audio.volume = 1.0;

    // In Loudspeaker mode, gently boost gain via Web Audio API for crisp hands-free room clarity
    if (loudspeakerMode && typeof window !== 'undefined') {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          if (!currentAudioCtx || currentAudioCtx.state === 'closed') {
            currentAudioCtx = new AudioCtx();
          }
          if (currentAudioCtx.state === 'suspended') {
            await currentAudioCtx.resume();
          }
          const source = currentAudioCtx.createMediaElementSource(audio);
          const gainNode = currentAudioCtx.createGain();
          gainNode.gain.value = 1.45;
          source.connect(gainNode);
          gainNode.connect(currentAudioCtx.destination);
        }
      } catch {
        // Native HTMLAudioElement volume=1.0 remains active
      }
    }

    currentAudioEl = audio;
    currentStatus = 'playing';
    notifyListeners();

    await new Promise<void>((resolve) => {
      audio.onended = () => {
        if (currentMessageId === messageId) {
          currentMessageId = null;
          currentStatus = 'idle';
          currentAudioEl = null;
          notifyListeners();
        }
        resolve();
      };
      audio.onerror = () => {
        if (currentMessageId === messageId) {
          currentMessageId = null;
          currentStatus = 'idle';
          currentAudioEl = null;
          notifyListeners();
        }
        resolve();
      };
      void audio.play().catch(() => {
        resolve();
      });
    });
  } catch {
    // Graceful static-host fallback (e.g., GitHub Pages without VITE_API_BASE_URL backend)
    if (currentMessageId === messageId || currentMessageId === null) {
      await speakWithBrowserFallback(messageId, spokenText, languageCode, loudspeakerMode);
    }
  }
}
