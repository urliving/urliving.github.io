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
  Send,
  X,
} from 'lucide-react';
import { NegotiationMessage, NegotiationThread } from '../types/marketplace';
import { formatCurrency } from '../services/currencyStore';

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
  const [text, setText] = useState('');
  const [offerMode, setOfferMode] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0] || null;
  const isAiRobotBrokerActive =
    activeThread?.handoverStatus === 'ai_robot_broker' ||
    (!activeThread?.handoverStatus && activeThread?.representativeType === 'Freelance Broker');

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
                AI Robot Freelance Broker pre-visit desk · Hands over to Company Agent on site visit
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close negotiation chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isAuthenticated ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <MessageSquare className="w-10 h-10 text-teal-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Sign in for Real-Time Deal Negotiations
            </h3>
            <p className="text-sm text-slate-600 max-w-sm">
              Authenticate with Google to negotiate with our AI Robot Freelance Brokers, submit formal offers, complete verification, and hand over to the Construction Company Agent on site visit booking.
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
              Click "Negotiate Chat" on any Residential or Business 360° property reel to connect with the AI Robot Freelance Broker.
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
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">
                          {isBroker && <Bot className="w-3 h-3 text-teal-700" />}
                          {m.senderRole === 'agent' && <Building2 className="w-3 h-3 text-emerald-700" />}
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
                          className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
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
                      className={`px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap ${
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
                          ? 'Ask the AI Robot Broker about terms, pricing, or eligibility...'
                          : 'Message your Construction Company Agent...'
                      }
                      className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />

                    <button
                      type="submit"
                      disabled={sending || brokerReplying}
                      className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Send className="w-4 h-4" />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
