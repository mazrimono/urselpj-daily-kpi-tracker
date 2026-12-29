import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  X,
  Send,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Store,
  CalendarDays,
  BarChart3,
  GitCompare,
  MessageSquareText,
  Target,
} from 'lucide-react';
import { OUTLETS, type AuthSession, type OutletDayRecord } from '../types/kpi';
import { buildAiKpiContext, type AiKpiContextSnapshot } from '../lib/aiContext';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  session: AuthSession;
  dateKey: string;
  selectedOutletId: string;
  recordsByOutlet: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet: Record<string, OutletDayRecord>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  timestamp: string;
}

interface QuickPrompt {
  label: string;
  prompt: string;
  icon: React.ReactNode;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-100 text-[#0052CC] font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAiMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; text: string }> = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`${keyPrefix}-list`}
        className={`my-1.5 space-y-1 pl-4 ${isOrdered ? 'list-decimal' : 'list-disc'} text-[13px] leading-relaxed text-slate-700`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item.text)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }

    if (/^---+$/.test(line)) {
      flushList(`hr-${idx}`);
      elements.push(<hr key={`hr-${idx}`} className="my-2.5 border-slate-200" />);
      return;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(`h-${idx}`);
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      elements.push(
        <div
          key={`h-${idx}`}
          className={`font-extrabold text-[#0B1F3A] ${
            level === 1 ? 'text-sm mt-2.5 mb-1' : 'text-[13px] mt-2.5 mb-1'
          }`}
        >
          {renderInlineMarkdown(headingText)}
        </div>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`ul-${idx}`);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const numMatch = line.match(/^\d+\.\s+(.+)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`ol-${idx}`);
      listItems.push({ ordered: true, text: numMatch[1] });
      return;
    }

    flushList(`p-${idx}`);
    elements.push(
      <p key={`p-${idx}`} className="my-1.5 text-[13px] leading-relaxed text-slate-700">
        {renderInlineMarkdown(line)}
      </p>
    );
  });

  flushList('end');
  return <div className="space-y-0.5">{elements}</div>;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  session,
  dateKey,
  selectedOutletId,
  recordsByOutlet,
  yesterdayRecordsByOutlet,
}) => {
  const isRegional = session.role === 'regional_admin';
  const activeOutlet =
    OUTLETS.find((o) => o.id === (isRegional ? selectedOutletId : session.outletId)) || OUTLETS[0];

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [contextLoading, setContextLoading] = useState(false);
  const [kpiContext, setKpiContext] = useState<AiKpiContextSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeyWarning, setMissingKeyWarning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const loadContext = useCallback(async () => {
    setContextLoading(true);
    try {
      const snapshot = await buildAiKpiContext({
        session,
        dateKey,
        selectedOutletId,
        recordsByOutlet,
        yesterdayRecordsByOutlet,
      });
      setKpiContext(snapshot);
    } catch (err) {
      console.error('Failed to build AI KPI context:', err);
      setErrorMsg('Unable to load KPI data snapshot. Please click Refresh Data.');
    } finally {
      setContextLoading(false);
    }
  }, [session, dateKey, selectedOutletId, recordsByOutlet, yesterdayRecordsByOutlet]);

  // Load fresh context whenever drawer opens or selected date/role changes while open
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void buildAiKpiContext({
      session,
      dateKey,
      selectedOutletId,
      recordsByOutlet,
      yesterdayRecordsByOutlet,
    })
      .then((snapshot) => {
        if (!cancelled) setKpiContext(snapshot);
      })
      .catch((err) => {
        console.error('Failed to build AI KPI context:', err);
        if (!cancelled) setErrorMsg('Unable to load KPI data snapshot. Please click Refresh Data.');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, session, dateKey, selectedOutletId, recordsByOutlet, yesterdayRecordsByOutlet]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  if (!isOpen) return null;

  const quickPrompts: QuickPrompt[] = [
    {
      label: 'Today vs Yesterday Executive Summary',
      prompt:
        'Give me an executive summary comparing today vs yesterday performance, key drivers (sales, walk-in, conversion, KPIs), and recommended actions.',
      icon: <CalendarDays className="w-3.5 h-3.5 text-[#0052CC]" />,
    },
    {
      label: 'Monthly MTD Pacing',
      prompt:
        'Summarize our Monthly MTD performance so far, highlighting strongest KPIs, lagging KPIs, best/slowest days, and pacing.',
      icon: <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />,
    },
    {
      label: 'Month-to-Month (MoM) Comparison',
      prompt:
        'Compare this month MTD against last month (both same-day MTD pace and full last month total) as an executive summary.',
      icon: <GitCompare className="w-3.5 h-3.5 text-violet-600" />,
    },
    {
      label: 'WhatsApp Executive Brief',
      prompt:
        'Draft a short, punchy WhatsApp executive brief covering today vs yesterday and Monthly MTD highlights, ready to paste to leadership.',
      icon: <MessageSquareText className="w-3.5 h-3.5 text-[#FF6B00]" />,
    },
    isRegional
      ? {
          label: '9-Outlet Ranking & Coaching Plan',
          prompt:
            'Rank all 9 outlets for today and MTD, compare Selangor (7) vs Petaling Jaya (2), and flag which outlets need immediate coaching.',
          icon: <Target className="w-3.5 h-3.5 text-rose-600" />,
        }
      : {
          label: 'My Outlet Gaps & Focus Plan',
          prompt:
            'Analyze my outlet KPI gaps today and MTD, and suggest the top 3 actionable focus areas to hit target.',
          icon: <Target className="w-3.5 h-3.5 text-rose-600" />,
        },
  ];

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    setMissingKeyWarning(false);

    // Ensure KPI snapshot is loaded before sending
    let activeSnapshot = kpiContext;
    if (!activeSnapshot) {
      setContextLoading(true);
      try {
        activeSnapshot = await buildAiKpiContext({
          session,
          dateKey,
          selectedOutletId,
          recordsByOutlet,
          yesterdayRecordsByOutlet,
        });
        setKpiContext(activeSnapshot);
      } finally {
        setContextLoading(false);
      }
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!promptOverride) setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          kpiContext: activeSnapshot,
          role: session.role,
          outletName: activeOutlet.name,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        model?: string;
        code?: string;
        error?: string;
      };

      if (!response.ok) {
        if (data.code === 'MISSING_API_KEY') {
          setMissingKeyWarning(true);
        }
        setErrorMsg(data.error || `AI request failed (HTTP ${response.status}).`);
        return;
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'No response received from Gemini.',
        model: data.model,
        timestamp: new Date().toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('AI Assistant fetch error:', err);
      setErrorMsg(
        'Could not reach /api/ai-assistant. If running locally, use `vercel dev` or deploy to Vercel with GEMINI_API_KEY configured.'
      );
    } finally {
      setIsSending(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-label="URSELPJ AI KPI Assistant"
        className="relative z-10 w-full max-w-xl bg-[#F4F7FB] h-full shadow-2xl border-l border-slate-200 flex flex-col"
      >
        {/* Top Header */}
        <div className="bg-gradient-to-r from-[#0B1F3A] via-[#132F56] to-[#0052CC] text-white px-4 py-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B00] to-amber-400 flex items-center justify-center shadow-md shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                    URSELPJ AI Assistant
                  </h2>
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/15 text-blue-100 border border-white/20">
                    Gemini
                  </span>
                </div>
                <p className="text-[11px] text-blue-200 font-medium truncate flex items-center gap-1">
                  {isRegional ? (
                    <>
                      <ShieldCheck className="w-3 h-3 text-[#FF6B00] shrink-0" />
                      <span>State Head • All 9 Outlets (Selangor &amp; PJ)</span>
                    </>
                  ) : (
                    <>
                      <Store className="w-3 h-3 text-blue-300 shrink-0" />
                      <span>{activeOutlet.name}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setErrorMsg(null);
                  }}
                  title="Clear chat"
                  className="p-2 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                title="Close AI Assistant"
                className="p-2 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Data Context Strip */}
          <div className="mt-2.5 flex items-center justify-between gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-blue-100 min-w-0 truncate">
              {contextLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300 shrink-0" />
                  <span className="truncate">Loading Daily, MTD &amp; MoM KPI data...</span>
                </>
              ) : kpiContext ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">
                    Live data: <strong>{kpiContext.selectedDate}</strong> vs{' '}
                    {kpiContext.yesterdayDate} • <strong>{kpiContext.currentMonthLabel}</strong> MTD
                    &amp; vs {kpiContext.previousMonthLabel}
                  </span>
                </>
              ) : (
                <span className="truncate">Preparing KPI context...</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadContext()}
              disabled={contextLoading}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-white font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              title="Refresh live KPI snapshot"
            >
              <RefreshCw className={`w-3 h-3 ${contextLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Chat Body */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {messages.length === 0 ? (
            <div className="space-y-4">
              {/* Intro Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
                <div className="flex items-center gap-2 text-[#0B1F3A] font-extrabold text-sm">
                  <Sparkles className="w-4 h-4 text-[#FF6B00]" />
                  <span>Ask anything about your KPI performance</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  I have live access to{' '}
                  <strong>
                    {isRegional ? 'all 9 URSELPJ outlets' : activeOutlet.name}
                  </strong>{' '}
                  across <strong>Today vs Yesterday</strong>,{' '}
                  <strong>Monthly MTD</strong>, and{' '}
                  <strong>Month-to-Month (MoM)</strong> comparisons. Ask in English or Bahasa Melayu.
                </p>

                {/* Snapshot Mini Stats */}
                {kpiContext && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Today Sales</div>
                      <div className="text-sm font-extrabold text-[#0B1F3A] font-mono tabular-nums">
                        {kpiContext.dailyComparison.today.salesActual}
                        <span className="text-[11px] font-semibold text-slate-400">
                          /{kpiContext.dailyComparison.today.salesTarget}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold text-[#0052CC]">
                        {kpiContext.dailyComparison.today.achPct}% Ach
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">MTD Sales</div>
                      <div className="text-sm font-extrabold text-[#0B1F3A] font-mono tabular-nums">
                        {kpiContext.monthlyMtd.totals.salesActual}
                      </div>
                      <div className="text-[10px] font-bold text-emerald-700">
                        {kpiContext.monthlyMtd.totals.achPct}% Ach
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">vs Last MoM</div>
                      <div
                        className={`text-sm font-extrabold font-mono tabular-nums ${
                          kpiContext.monthToMonth.deltasVsPrevSameDay.salesDiff >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {kpiContext.monthToMonth.deltasVsPrevSameDay.salesDiff >= 0 ? '+' : ''}
                        {kpiContext.monthToMonth.deltasVsPrevSameDay.salesDiff}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        Day 1–{kpiContext.mtdCutoffDay} pace
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Executive Prompts */}
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2 px-0.5">
                  Quick Executive Prompts
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      disabled={isSending || contextLoading}
                      onClick={() => void handleSend(qp.prompt)}
                      className="w-full text-left bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-[#0052CC]/40 rounded-xl px-3.5 py-2.5 transition-all shadow-2xs flex items-center gap-2.5 group cursor-pointer disabled:opacity-50"
                    >
                      <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-white flex items-center justify-center shrink-0 border border-slate-200/70">
                        {qp.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[#0B1F3A] group-hover:text-[#0052CC] transition-colors">
                          {qp.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{qp.prompt}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#0052CC] text-white px-3.5 py-2.5 shadow-xs">
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      <div className="mt-1 text-[10px] text-blue-200 text-right">
                        {msg.timestamp}
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-[94%] rounded-2xl rounded-bl-md bg-white border border-slate-200/90 px-4 py-3 shadow-xs">
                      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
                          <span className="text-[11px] font-extrabold text-[#0B1F3A]">
                            URSELPJ AI
                          </span>
                          {msg.model && (
                            <span className="text-[10px] font-mono text-slate-400">
                              {msg.model}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-slate-500 hover:text-[#0052CC] hover:bg-blue-50 transition-colors cursor-pointer"
                          title="Copy response"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <FormattedAiMessage content={msg.content} />
                      <div className="mt-2 text-[10px] text-slate-400">{msg.timestamp}</div>
                    </div>
                  )}
                </div>
              ))}

              {isSending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md bg-white border border-slate-200 px-4 py-3 shadow-xs flex items-center gap-2.5 text-xs font-bold text-slate-600">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0052CC]" />
                    <span>Analyzing KPI data with Gemini...</span>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 space-y-1.5">
              <div className="flex items-start gap-2 font-bold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {missingKeyWarning && (
                <div className="pl-6 text-[11px] text-rose-700 leading-relaxed">
                  <strong>Quick Setup:</strong> Get a Gemini API key from Google AI Studio, open{' '}
                  <strong>Vercel Dashboard → Project Settings → Environment Variables</strong>, add{' '}
                  <code className="px-1 py-0.5 bg-rose-100 rounded font-mono">GEMINI_API_KEY</code>,
                  and redeploy.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Composer */}
        <div className="bg-white border-t border-slate-200 px-3.5 py-3 shrink-0">
          {messages.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-1 no-scrollbar">
              {quickPrompts.slice(0, 4).map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  disabled={isSending}
                  onClick={() => void handleSend(qp.prompt)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0052CC] border border-slate-200/80 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              placeholder="Ask e.g. 'Compare today vs yesterday as executive summary' or 'How is Dec MTD vs Nov?'..."
              className="flex-1 resize-none rounded-xl border border-slate-300 focus:border-[#0052CC] focus:ring-2 focus:ring-[#0052CC]/20 outline-none px-3 py-2 text-xs sm:text-[13px] text-slate-800 placeholder:text-slate-400 bg-slate-50/70 focus:bg-white transition-all"
            />
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={!input.trim() || isSending}
              className="h-10 px-3.5 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#0B1F3A] hover:from-[#0041A3] hover:to-[#0B1F3A] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              title="Send message"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400 text-center">
            Powered by Google Gemini • Grounded in live URSELPJ Firestore KPI records
          </p>
        </div>
      </aside>
    </div>
  );
};
