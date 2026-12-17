import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Building2,
  Calendar,
  CreditCard,
  DollarSign,
  Handshake,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { NegotiationMessage, NegotiationThread } from '../types/marketplace';
import { formatCurrency } from '../services/currencyStore';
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

interface NegotiationChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  threads: NegotiationThread[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  messages: NegotiationMessage[];
  onSendMessage: (params: {
    threadId: string;
    text: string;
    messageType: 'text' | 'offer' | 'visit_ref';
    offerAmount?: number;
  }) => Promise<void>;
  onScheduleSiteVisitFromThread: (listingId: string) => void;
  onProceedToFinancing: (listingId: string) => void;
  onHireHumanBroker?: (listingId: string) => void;
  brokerReplying?: boolean;
  brokerError?: string | null;
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
}

export const NegotiationChatDrawer: React.FC<NegotiationChatDrawerProps> = ({
  isOpen,
  onClose,
  threads,
  activeThreadId,
  onSelectThread,
  messages,
  onSendMessage,
  onScheduleSiteVisitFromThread,
  onProceedToFinancing,
  onHireHumanBroker,
  brokerReplying = false,
  brokerError = null,
  isAuthenticated,
  onRequestSignIn,
}) => {
  const { language, languageInfo } = useLocale();
  const [text, setText] = useState('');
  const [inputMode, setInputMode] = useState<ChatInputMode>('text');
  const [loudspeakerMode, setLoudspeakerMode] = useState(true);
  const [offerMode, setOfferMode] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [sending, setSending] = useState(false);
  const [voiceClipsByText, setVoiceClipsByText] = useState<Record<string, string>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');

  const endRef = useRef<HTMLDivElement | null>(null);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const initializedThreadRef = useRef<string | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0] || null;
  const isAiRobotBrokerActive =
    activeThread?.handoverStatus === 'ai_robot_broker' ||
    (!activeThread?.handoverStatus && activeThread?.representativeType === 'Freelance Broker');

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

  // Seed existing messages on thread open/switch so historical messages don't auto-play unprompted
  useEffect(() => {
    if (!isOpen || !activeThread) {
      initializedThreadRef.current = null;
      return;
    }
    if (initializedThreadRef.current !== activeThread.id) {
      spokenIdsRef.current = new Set(messages.map((m) => m.id));
      initializedThreadRef.current = activeThread.id;
      return;
    }

    // Auto-speak newly arriving AI Robot Agent / Builder Agent messages when Loudspeaker Mode is ON
    const newest = messages[messages.length - 1];
    if (
      newest &&
      !spokenIdsRef.current.has(newest.id) &&
      (newest.senderRole === 'broker' || newest.senderRole === 'agent')
    ) {
      spokenIdsRef.current.add(newest.id);
      if (loudspeakerMode) {
        void playAiVoiceMessage({
          messageId: newest.id,
          text: newest.text,
          voice: newest.senderRole === 'broker' ? 'Puck' : 'Charon',
          style: 'Clear, professional real-estate deal agent speaking warmly',
          languageCode: language,
          loudspeakerMode: true,
        });
      }
    }
  }, [isOpen, activeThread?.id, messages, loudspeakerMode, language]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, activeThread?.id, brokerReplying]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!activeThread) return;

    if (offerMode) {
      const numericOffer = Number(offerAmount);
      if (!numericOffer || numericOffer <= 0) return;
      setSending(true);
      try {
        await onSendMessage({
          threadId: activeThread.id,
          text:
            text.trim() ||
            `Formal offer submitted: ${formatCurrency(numericOffer)} (subject to 360° verified terms & escrow inspection).`,
          messageType: 'offer',
          offerAmount: numericOffer,
        });
        setText('');
        setOfferAmount('');
        setOfferMode(false);
      } finally {
        setSending(false);
      }
      return;
    }

    if (!text.trim()) return;
    setSending(true);
    try {
      await onSendMessage({
        threadId: activeThread.id,
        text: text.trim(),
        messageType: 'text',
      });
      setText('');
    } finally {
      setSending(false);
    }
  };

  const handleSendVoice = async (payload: VoiceRecordingSubmission) => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (!activeThread) return;

    const formatted = `🎤 [Voice ${payload.durationLabel}] ${payload.transcriptText}`.slice(0, 1180);
    setVoiceClipsByText((prev) => ({ ...prev, [formatted]: payload.audioUrl }));

    setSending(true);
    try {
      const numericOffer = offerMode ? Number(offerAmount) : 0;
      if (offerMode && numericOffer > 0) {
        await onSendMessage({
          threadId: activeThread.id,
          text: formatted,
          messageType: 'offer',
          offerAmount: numericOffer,
        });
        setOfferAmount('');
        setOfferMode(false);
      } else {
        await onSendMessage({
          threadId: activeThread.id,
          text: formatted,
          messageType: 'text',
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-2xl h-full flex flex-col border-l border-slate-200 shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-emerald-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Direct Deal Negotiation Room
              </h2>
              <p className="text-xs text-slate-500">
                AI Robot &amp; Builder Agent · Text Mode, Voice Recording &amp; Loudspeaker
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
            aria-label="Close negotiation chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Text / Voice Mode Switcher & Loudspeaker Control */}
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

        {!isAuthenticated ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <MessageSquare className="w-10 h-10 text-teal-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Sign in for Real-Time Deal Negotiations
            </h3>
            <p className="text-sm text-slate-600 max-w-sm">
              Authenticate with Google to negotiate by text or voice with our AI Robot Agent, submit offers, verify documents, and escalate to the Building Builder Agent.
            </p>
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              Sign in with Google
            </button>
          </div>
        ) : threads.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <MessageSquare className="w-10 h-10 text-slate-400" />
            <h3 className="text-base font-semibold text-slate-900">No Active Negotiations</h3>
            <p className="text-sm text-slate-600 max-w-sm">
              Click "Negotiate Chat" on any Residential or Business 360° property reel to connect with the AI Robot Agent by text or voice.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex min-h-0">
            {/* Thread List Sidebar */}
            <div className="w-56 border-r border-slate-200 overflow-y-auto divide-y divide-slate-100 hidden sm:block">
              {threads.map((t) => {
                const isSelected = activeThread?.id === t.id;
                const isBot =
                  t.handoverStatus === 'ai_robot_broker' ||
                  (!t.handoverStatus && t.representativeType === 'Freelance Broker');
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectThread(t.id)}
                    className={`w-full text-left p-3.5 transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">{t.listingTitle}</div>
                    <div className="text-[11px] text-teal-700 truncate mt-0.5 flex items-center gap-1">
                      {isBot ? <Bot className="w-3 h-3 shrink-0" /> : <Building2 className="w-3 h-3 shrink-0" />}
                      <span className="truncate">{t.representativeName}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                      {t.latestOfferAmount
                        ? `Offer ${formatCurrency(t.latestOfferAmount)}`
                        : `Ask ${formatCurrency(t.askingPrice)}`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Conversation */}
            {activeThread && (
              <div className="flex-1 flex flex-col min-w-0">
                {/* Active Thread Info Bar */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {activeThread.listingTitle}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {activeThread.representativeType}: {activeThread.representativeName} · Ask{' '}
                      <span className="font-mono tabular-nums">{formatCurrency(activeThread.askingPrice)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isAiRobotBrokerActive && onHireHumanBroker && (
                      <button
                        type="button"
                        onClick={() => {
                          onHireHumanBroker(activeThread.listingId);
                          onClose();
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-white border border-teal-300 hover:bg-teal-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        <span>Hire Broker (1.5% Fixed Fee)</span>
                      </button>
                    )}
                    {isAiRobotBrokerActive && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onScheduleSiteVisitFromThread(activeThread.listingId);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Escalate to Builder Agent</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onProceedToFinancing(activeThread.listingId);
                        onClose();
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Buy &amp; Pay</span>
                    </button>
                  </div>
                </div>

                {/* Role / Handover Banner */}
                {isAiRobotBrokerActive ? (
                  <div className="px-4 py-2 bg-slate-900 text-white text-[11px] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bot className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <span>
                        <strong>AI Robot Agent Active</strong> — Handles offers &amp; country eligibility. Anything requiring manual approval escalates to Building Builder Company Agent; hire Human Broker for 1.5% fixed fee bargaining.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-[11px] flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>
                      <strong>Handed Over to Construction Company Agent</strong> (
                      {activeThread.handedOverToAgentName || activeThread.representativeName}) — Site visit verified &amp; active.
                    </span>
                  </div>
                )}

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((m) => {
                    const isMine = m.senderRole === 'buyer';
                    const isBroker = m.senderRole === 'broker';
                    const isAgentOrAi = m.senderRole === 'broker' || m.senderRole === 'agent';
                    const recordedClip = voiceClipsByText[m.text];
                    const isActiveAudio = playingId === m.id && playbackStatus !== 'idle';
                    const isLoadingAudio = playingId === m.id && playbackStatus === 'loading';

                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">
                          {isBroker && <Bot className="w-3 h-3 text-teal-700" />}
                          {m.senderRole === 'agent' && <Building2 className="w-3 h-3 text-emerald-700" />}
                          {isMine && recordedClip && <Mic className="w-3 h-3 text-teal-700" />}
                          <span>{m.senderName}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div
                          className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm space-y-2 ${
                            m.messageType === 'offer'
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                              : m.messageType === 'visit_ref'
                              ? 'bg-teal-50 border border-teal-200 text-teal-950'
                              : isMine
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          {m.messageType === 'offer' && m.offerAmount !== undefined && (
                            <div className="text-xs font-mono font-bold text-emerald-800 mb-1 tabular-nums">
                              Formal Offer: {formatCurrency(m.offerAmount)}
                            </div>
                          )}
                          <p className="leading-relaxed">{m.text}</p>

                          {recordedClip && (
                            <audio controls src={recordedClip} className="w-full h-8 rounded" />
                          )}

                          {isAgentOrAi && (
                            <div className="pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void playAiVoiceMessage({
                                    messageId: m.id,
                                    text: m.text,
                                    voice: m.senderRole === 'broker' ? 'Puck' : 'Charon',
                                    style: 'Clear, helpful real-estate deal agent speaking warmly',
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

                  {brokerReplying && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                      <span>AI Robot Freelance Broker is analyzing your inquiry...</span>
                    </div>
                  )}

                  {brokerError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{brokerError}</span>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>

                {/* Composer */}
                {inputMode === 'voice' ? (
                  <div className="bg-white">
                    {offerMode && (
                      <div className="mx-3.5 mt-3 flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                        <DollarSign className="w-4 h-4 text-emerald-700 shrink-0" />
                        <input
                          type="number"
                          min={500}
                          value={offerAmount}
                          onChange={(e) => setOfferAmount(e.target.value)}
                          placeholder="Optional offer amount (USD)"
                          className="flex-1 bg-white px-2.5 py-1.5 text-xs font-mono border border-emerald-200 rounded"
                        />
                      </div>
                    )}
                    <div className="px-3.5 pt-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setOfferMode((v) => !v)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                          offerMode
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {offerMode ? 'Formal Offer Attached' : '+ Attach Formal Offer Amount'}
                      </button>
                      <span className="text-[11px] text-slate-500">
                        Check playback before sending
                      </span>
                    </div>
                    <VoiceRecorderComposer
                      languageCode={language}
                      languageName={languageInfo.name}
                      disabled={sending || brokerReplying}
                      promptHint="Speak your question or deal terms — you can listen back and re-record if needed."
                      onSendVoiceMessage={handleSendVoice}
                    />
                  </div>
                ) : (
                  <form onSubmit={handleSend} className="p-4 border-t border-slate-200 space-y-2.5 bg-white">
                    {offerMode && (
                      <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                        <DollarSign className="w-4 h-4 text-emerald-700 shrink-0" />
                        <input
                          type="number"
                          min={500}
                          required
                          value={offerAmount}
                          onChange={(e) => setOfferAmount(e.target.value)}
                          placeholder="Enter offer amount (USD)"
                          className="flex-1 bg-white px-2.5 py-1.5 text-xs font-mono border border-emerald-200 rounded"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOfferMode((v) => !v)}
                        className={`px-3 py-2 min-h-[42px] text-xs font-medium rounded-lg border whitespace-nowrap ${
                          offerMode
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {offerMode ? 'Offer Mode On' : '+ Formal Offer'}
                      </button>

                      <input
                        type="text"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={
                          offerMode
                            ? 'Optional terms or closing date note...'
                            : isAiRobotBrokerActive
                            ? 'Type to AI Robot Agent (or switch to Voice Message)...'
                            : 'Message your Construction Company Agent...'
                        }
                        className="flex-1 min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />

                      <button
                        type="submit"
                        disabled={sending || brokerReplying}
                        className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Send className="w-4 h-4" />
                        <span>Send</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
