import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Headphones,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { Listing } from '../types/marketplace';
import { askCustomerCareAI, CustomerCareMessage } from '../services/aiService';
import { useLocale } from '../contexts/LocaleContext';
import {
  PlaybackStatus,
  playAiVoiceMessage,
  stopAiVoicePlayback,
  subscribeVoicePlayback,
} from '../services/voicePlayback';
import {
  ChatInputMode,
  ChatModeAndLoudspeakerBar,
  VoiceRecorderComposer,
  VoiceRecordingSubmission,
} from './VoiceChatControls';

interface CustomerCareChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeListing?: Listing;
  displayName?: string;
  isAuthenticated: boolean;
}

const STARTER_PROMPTS = [
  'How do Residential vs Business property purchases work?',
  'Explain AI Robot Broker handover at site visit',
  'What documents pass the Eligibility & Gov Verification?',
  'Which online payment transfer platforms are supported?',
];

export const CustomerCareChatDrawer: React.FC<CustomerCareChatDrawerProps> = ({
  isOpen,
  onClose,
  activeListing,
  displayName,
  isAuthenticated,
}) => {
  const { language, languageInfo } = useLocale();
  const [messages, setMessages] = useState<CustomerCareMessage[]>([
    {
      id: 'care-welcome',
      role: 'assistant',
      text: 'Welcome to living.com 24/7 AI Customer Care. You can chat in Text Mode or Voice Message Mode, listen & check recordings before sending, and enable Loudspeaker Mode to hear AI answers aloud.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [inputMode, setInputMode] = useState<ChatInputMode>('text');
  const [loudspeakerMode, setLoudspeakerMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceClipsById, setVoiceClipsById] = useState<Record<string, string>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeVoicePlayback((activeId, status) => {
      setPlayingId(activeId);
      setPlaybackStatus(status);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopAiVoicePlayback();
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, loading]);

  if (!isOpen) return null;

  const submitPrompt = async (promptText: string, voiceClipUrl?: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const userMsgId = `u-${Date.now()}`;
    if (voiceClipUrl) {
      setVoiceClipsById((prev) => ({ ...prev, [userMsgId]: voiceClipUrl }));
    }

    const userMsg: CustomerCareMessage = {
      id: userMsgId,
      role: 'user',
      text: clean,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const reply = await askCustomerCareAI({
        messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        activeListing,
        displayName,
        isAuthenticated,
        preferredLanguageName: languageInfo.name,
      });
      const replyId = `a-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: 'assistant',
          text: reply,
          timestamp: new Date().toISOString(),
        },
      ]);

      if (loudspeakerMode) {
        void playAiVoiceMessage({
          messageId: replyId,
          text: reply,
          voice: 'Kore',
          style: 'Warm, helpful 24/7 living.com AI customer concierge',
          languageCode: language,
          loudspeakerMode: true,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach 24/7 AI Customer Care.');
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceSubmission = async (payload: VoiceRecordingSubmission) => {
    const formattedText = `🎤 [Voice ${payload.durationLabel}] ${payload.transcriptText}`;
    await submitPrompt(formattedText, payload.audioUrl);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-slate-200 shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  24/7 AI Customer Care
                </h2>
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Always Online" />
              </div>
              <p className="text-[11px] text-slate-500">
                Text &amp; Voice AI Agent · {languageInfo.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopAiVoicePlayback();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close 24/7 customer care chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Text / Voice Mode & Loudspeaker Controls */}
        <ChatModeAndLoudspeakerBar
          inputMode={inputMode}
          onChangeMode={setInputMode}
          loudspeakerMode={loudspeakerMode}
          onToggleLoudspeaker={() => {
            const next = !loudspeakerMode;
            setLoudspeakerMode(next);
            if (!next) stopAiVoicePlayback();
          }}
        />

        {/* Active Property Context */}
        {activeListing && (
          <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-600 flex items-center justify-between gap-2">
            <span className="truncate">
              Context: <strong className="text-slate-900">{activeListing.buildingName}</strong> ({activeListing.propertyCategory} · {activeListing.propertySubtype})
            </span>
            <span className="font-mono text-teal-700 shrink-0 tabular-nums">
              {activeListing.city}
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => {
            const userClipUrl = voiceClipsById[m.id];
            const isActiveAudio = playingId === m.id && playbackStatus !== 'idle';
            const isLoadingAudio = playingId === m.id && playbackStatus === 'loading';

            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[10px] text-slate-500 mb-1 flex items-center gap-1">
                  {m.role === 'assistant' && <Sparkles className="w-3 h-3 text-teal-700" />}
                  {m.role === 'user' && userClipUrl && <Mic className="w-3 h-3 text-teal-700" />}
                  <span>{m.role === 'assistant' ? 'living.com 24/7 AI Care' : 'You'}</span>
                </div>
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2 ${
                    m.role === 'user'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <div>{m.text}</div>

                  {userClipUrl && (
                    <audio controls src={userClipUrl} className="w-full h-8 rounded" />
                  )}

                  {m.role === 'assistant' && (
                    <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void playAiVoiceMessage({
                            messageId: m.id,
                            text: m.text,
                            voice: 'Kore',
                            style: 'Warm, clear 24/7 living.com AI customer concierge',
                            languageCode: language,
                            loudspeakerMode,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          isActiveAudio
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:border-teal-700 hover:text-teal-800'
                        }`}
                      >
                        {isLoadingAudio ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Preparing Voice...</span>
                          </>
                        ) : isActiveAudio ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop Voice</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-teal-700" />
                            <span>
                              {loudspeakerMode ? 'Play (Loudspeaker)' : 'Play Voice'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
              <span>AI Concierge is preparing your answer...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Starter Prompts */}
        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void submitPrompt(q)}
              className="text-[11px] px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-teal-700 text-slate-700 hover:text-teal-800 transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Mode Area */}
        {inputMode === 'voice' ? (
          <VoiceRecorderComposer
            languageCode={language}
            languageName={languageInfo.name}
            disabled={loading}
            promptHint="Ask 24/7 AI Care by voice — listen back & verify before sending."
            onSendVoiceMessage={handleVoiceSubmission}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitPrompt(input);
            }}
            className="p-3.5 border-t border-slate-200 flex items-center gap-2 bg-white"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question to 24/7 AI Care..."
              className="flex-1 min-h-[42px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
