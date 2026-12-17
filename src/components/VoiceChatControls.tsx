import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { transcribeVoiceAudio } from '../services/aiService';

export type ChatInputMode = 'text' | 'voice';

export interface VoiceRecordingSubmission {
  transcriptText: string;
  durationSec: number;
  durationLabel: string;
  audioUrl: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export const ChatModeAndLoudspeakerBar: React.FC<{
  inputMode: ChatInputMode;
  onChangeMode: (mode: ChatInputMode) => void;
  loudspeakerMode: boolean;
  onToggleLoudspeaker: () => void;
}> = ({ inputMode, onChangeMode, loudspeakerMode, onToggleLoudspeaker }) => {
  return (
    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
      {/* Text vs Voice Mode Switcher */}
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
        <button
          type="button"
          onClick={() => onChangeMode('text')}
          className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors ${
            inputMode === 'text'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span>Text Mode</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('voice')}
          className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors ${
            inputMode === 'voice'
              ? 'bg-teal-700 text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Voice Message</span>
        </button>
      </div>

      {/* Loudspeaker Mode Toggle */}
      <button
        type="button"
        onClick={onToggleLoudspeaker}
        className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border flex items-center gap-1.5 transition-colors ${
          loudspeakerMode
            ? 'bg-teal-700 text-white border-teal-700'
            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
        }`}
        title="Automatically speak AI agent replies aloud at full clarity"
      >
        {loudspeakerMode ? (
          <Volume2 className="w-4 h-4 shrink-0" />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" />
        )}
        <span>{loudspeakerMode ? 'Loudspeaker: ON' : 'Loudspeaker: OFF'}</span>
      </button>
    </div>
  );
};

export const VoiceRecorderComposer: React.FC<{
  languageCode: string;
  languageName: string;
  disabled?: boolean;
  promptHint?: string;
  onSendVoiceMessage: (payload: VoiceRecordingSubmission) => Promise<void> | void;
}> = ({ languageCode, languageName, disabled = false, promptHint, onSendVoiceMessage }) => {
  const [stage, setStage] = useState<'idle' | 'recording' | 'review'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('audio/webm');
  const [transcript, setTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechDraftRef = useRef<string>('');
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, []);

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
      reader.readAsDataURL(blob);
    });

  const startRecording = async () => {
    if (disabled || stage === 'recording') return;
    setMicError(null);
    speechDraftRef.current = '';
    setTranscript('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(
        'Microphone recording is not supported in this browser. Switch to Text Mode to type your message.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
          : '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      setMimeType(recorder.mimeType || chosenMime || 'audio/webm');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const recordedSec = Math.max(
          1,
          Math.round((Date.now() - startTimeRef.current) / 1000)
        );
        setElapsedSec(recordedSec);
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setStage('review');
        cleanupMedia();

        // Automatically transcribe so the user can check & verify their voice message text too
        const liveFallback = speechDraftRef.current.trim();
        if (liveFallback) {
          setTranscript(liveFallback);
        }

        setTranscribing(true);
        try {
          const dataUrl = await blobToDataUrl(blob);
          const aiText = await transcribeVoiceAudio({
            audioBase64: dataUrl,
            mimeType: finalMime,
            languageName,
          });
          if (aiText.trim()) {
            setTranscript(aiText.trim());
          }
        } catch {
          if (!liveFallback) {
            setTranscript('');
          }
        } finally {
          setTranscribing(false);
        }
      };

      // Parallel browser Web Speech Recognition for immediate live preview / static fallback
      const SpeechRecCtor =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
          .webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = languageCode || 'en-US';
          rec.onresult = (event) => {
            let combined = '';
            for (let i = 0; i < event.results.length; i += 1) {
              combined += `${event.results[i][0]?.transcript || ''} `;
            }
            const clean = combined.trim();
            speechDraftRef.current = clean;
            setTranscript(clean);
          };
          rec.onerror = () => {
            // Silently rely on Gemini server transcription
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Non-fatal
        }
      }

      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setStage('recording');
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 300);
    } catch {
      cleanupMedia();
      setMicError(
        'Microphone access was denied or unavailable. Please allow microphone permission or use Text Mode.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupMedia();
      setStage('idle');
    }
  };

  const handleRerecord = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPlayingPreview(false);
    setAudioUrl(null);
    setTranscript('');
    setElapsedSec(0);
    setMicError(null);
    setStage('idle');
  };

  const togglePlayPreview = () => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (el.paused) {
      setIsPlayingPreview(true);
      void el.play().catch(() => setIsPlayingPreview(false));
    } else {
      el.pause();
      setIsPlayingPreview(false);
    }
  };

  const handleSend = async () => {
    if (!audioUrl || submitting) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPlayingPreview(false);
    setSubmitting(true);
    try {
      const durationLabel = formatDuration(elapsedSec);
      const cleanTranscript = transcript.trim();
      await onSendVoiceMessage({
        transcriptText: cleanTranscript || `Voice message recorded (${durationLabel})`,
        durationSec: elapsedSec,
        durationLabel,
        audioUrl,
      });
      setAudioUrl(null);
      setTranscript('');
      setElapsedSec(0);
      setStage('idle');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3.5 border-t border-slate-200 bg-white space-y-2.5">
      {micError && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {micError}
        </div>
      )}

      {stage === 'idle' && (
        <div className="space-y-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => void startRecording()}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
          >
            <Mic className="w-5 h-5" />
            <span>Tap to Record Voice Message</span>
          </button>
          <p className="text-[11px] text-slate-500 text-center">
            {promptHint ||
              'Speak naturally — you will listen and check your recording before sending, or re-record anytime.'}
          </p>
        </div>
      )}

      {stage === 'recording' && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              <span>Recording Voice Message...</span>
            </div>
            <span className="font-mono text-sm font-bold text-rose-900 tabular-nums">
              {formatDuration(elapsedSec)}
            </span>
          </div>

          {transcript && (
            <div className="p-2 rounded-lg bg-white border border-rose-100 text-xs text-slate-700">
              “{transcript}”
            </div>
          )}

          <button
            type="button"
            onClick={stopRecording}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>Stop &amp; Check Recording</span>
          </button>
        </div>
      )}

      {stage === 'review' && audioUrl && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <CheckCircle2 className="w-4 h-4 text-teal-700" />
              <span>Check Your Recording ({formatDuration(elapsedSec)})</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 uppercase">
              {mimeType.split(';')[0]}
            </span>
          </div>

          {/* Listen & Verify Audio Clip */}
          <div className="flex items-center gap-2.5 bg-white p-2 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={togglePlayPreview}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              {isPlayingPreview ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Listen Back</span>
                </>
              )}
            </button>
            <audio
              ref={previewAudioRef}
              controls
              src={audioUrl}
              onPlay={() => setIsPlayingPreview(true)}
              onPause={() => setIsPlayingPreview(false)}
              onEnded={() => setIsPlayingPreview(false)}
              className="w-full h-9"
            />
          </div>

          {/* Recognized Words (Editable verification) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-700">
                Detected Speech (Verify or edit before sending):
              </label>
              {transcribing && (
                <span className="text-[11px] text-teal-700 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Transcribing...
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={
                transcribing
                  ? 'Listening to your voice recording...'
                  : 'Your spoken words appear here (or type a quick caption)...'
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {/* Re-record OR Send */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleRerecord}
              className="min-h-[44px] px-3 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-slate-500 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Re-record</span>
            </button>
            <button
              type="button"
              disabled={submitting || transcribing}
              onClick={() => void handleSend()}
              className="min-h-[44px] px-3 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Send Voice Message</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
