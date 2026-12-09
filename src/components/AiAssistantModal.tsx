import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, X, Send, Bot, AlertCircle, Image as ImageIcon } from 'lucide-react';
import type { ChatMessage, ClinicAiContext } from '../types/clinic';
import { generateFallbackAssistantReply, getCurrentTimeIST } from '../utils/clinicLogic';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicContext: ClinicAiContext;
}

const QUICK_PROMPTS = [
  'Summarize low stock & expiring batches',
  'Draft a viral fever prescription advice note',
  'Explain barcode stock-in & FEFO dispensing',
  'Show clinic contact & today queue summary',
];

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  clinicContext,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Hello ${clinicContext.userName}! I am the Somanath Medicore Assistant for Somanath Clinic, Kannamangala, Bengaluru. Ask me to summarize low-stock or near-expiry medicines, help draft clinical/pharmacy notes, or explain clinic workflows.`,
      timestamp: getCurrentTimeIST(),
    },
  ]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [modeNotice, setModeNotice] = useState<string>('');
  const [ttsStatus, setTtsStatus] = useState<string>('');

  // Optional medical poster tool
  const [showImageTool, setShowImageTool] = useState(false);
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageSize, setImageSize] = useState('1K');
  const [imageLoading, setImageLoading] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState('');
  const [imageError, setImageError] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  if (!isOpen) return null;

  const sendMessage = async (textToSend?: string) => {
    const cleanPrompt = (textToSend ?? prompt).trim();
    if (!cleanPrompt || loading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: cleanPrompt,
      timestamp: getCurrentTimeIST(),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setPrompt('');
    setLoading(true);
    setModeNotice('');

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanPrompt,
          history: messages.slice(-8).map((m) => ({
            role: m.sender === 'user' ? 'user' : 'model',
            text: m.text,
          })),
          clinicContext,
        }),
      });

      const data = await response.json().catch(() => null);

      if (response.ok && data && typeof data.text === 'string' && data.text.trim()) {
        if (data.source === 'fallback' && data.notice) {
          setModeNotice(data.notice);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'ai',
            text: data.text.trim(),
            source: data.source === 'gemini' ? 'gemini' : 'fallback',
            notice: data.notice,
            timestamp: getCurrentTimeIST(),
          },
        ]);
      } else {
        const fallbackText = generateFallbackAssistantReply(cleanPrompt, clinicContext);
        const notice =
          data?.notice ||
          'Switched to built-in Somanath Medicore Assistant (Gemini API unavailable).';
        setModeNotice(notice);
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'ai',
            text: fallbackText,
            source: 'fallback',
            notice,
            timestamp: getCurrentTimeIST(),
          },
        ]);
      }
    } catch {
      const fallbackText = generateFallbackAssistantReply(cleanPrompt, clinicContext);
      const notice = 'Offline / network issue — responded using built-in Somanath Medicore Assistant.';
      setModeNotice(notice);
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: fallbackText,
          source: 'fallback',
          notice,
          timestamp: getCurrentTimeIST(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const playTts = async (textToSpeak: string) => {
    setTtsStatus('');
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToSpeak.slice(0, 600) }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.audio) {
        const audio = new Audio(`data:audio/wav;base64,${data.audio}`);
        await audio.play();
        return;
      }
      // Browser SpeechSynthesis fallback
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(textToSpeak.slice(0, 400));
        utter.lang = 'en-IN';
        window.speechSynthesis.speak(utter);
        return;
      }
      setTtsStatus('Audio playback unavailable in this browser.');
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(textToSpeak.slice(0, 400));
        utter.lang = 'en-IN';
        window.speechSynthesis.speak(utter);
      } else {
        setTtsStatus('Could not play audio readout right now.');
      }
    }
  };

  const handleGenerateImage = async () => {
    if (!imagePrompt.trim() || imageLoading) return;
    setImageLoading(true);
    setImageError('');
    try {
      const res = await fetch('/api/gemini/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imagePrompt.trim(), imageSize }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.imageUrl) {
        setGeneratedImageUrl(data.imageUrl);
      } else {
        setImageError(data?.error || 'Image generation requires a configured Gemini API key.');
      }
    } catch {
      setImageError('Could not connect to image generation service.');
    } finally {
      setImageLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col h-[86vh] max-h-[680px] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-teal-800 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-lg">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 id="ai-assistant-title" className="text-base font-bold leading-tight">
                Somanath Medicore AI Assistant
              </h3>
              <p className="text-xs text-teal-200">
                Clinical &amp; pharmacy workflow helper ({clinicContext.role} view)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImageTool((prev) => !prev)}
              className="px-2.5 py-1.5 bg-teal-700 hover:bg-teal-600 rounded-lg text-xs font-semibold text-teal-100 inline-flex items-center gap-1"
            >
              <ImageIcon className="w-3.5 h-3.5" /> Poster Tool
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode / Error Notice Banner */}
        {modeNotice && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{modeNotice}</span>
          </div>
        )}

        {/* Quick Prompts */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={loading}
              onClick={() => sendMessage(qp)}
              className="px-2.5 py-1 bg-white hover:bg-teal-50 hover:text-teal-800 border border-slate-200 rounded-md text-xs font-medium text-slate-700 transition disabled:opacity-50"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-white text-slate-800 border border-slate-200 shadow-xs'
                }`}
              >
                {m.sender === 'ai' && (
                  <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                      <Bot className="w-3.5 h-3.5" />
                      {m.source === 'gemini'
                        ? 'Gemini Clinic AI'
                        : 'Somanath Built-in Assistant'}
                    </span>
                    <span className="tabular-nums">{m.timestamp}</span>
                  </div>
                )}
                <p className="whitespace-pre-line">{m.text}</p>
                {m.sender === 'ai' && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => playTts(m.text)}
                      className="text-xs text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Listen
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-center gap-2 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-teal-600 animate-bounce" />
                <span>Somanath Assistant is preparing your response...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Optional Image Generator Drawer */}
        {showImageTool && (
          <div className="px-4 py-3 bg-slate-100 border-t border-slate-200 space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                placeholder="Clinic awareness poster prompt (e.g. Hand hygiene poster)"
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <select
                value={imageSize}
                onChange={(e) => setImageSize(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="1K">1K</option>
                <option value="2K">2K</option>
              </select>
              <button
                type="button"
                disabled={imageLoading}
                onClick={handleGenerateImage}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                {imageLoading ? 'Generating...' : 'Generate Poster'}
              </button>
            </div>
            {imageError && <p className="text-xs text-red-600">{imageError}</p>}
            {generatedImageUrl && (
              <div className="p-2 bg-white rounded-lg border border-slate-200 text-center">
                <img
                  src={generatedImageUrl}
                  alt="Generated Clinic Poster"
                  className="max-h-36 mx-auto rounded"
                />
              </div>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 bg-white border-t border-slate-200 space-y-2"
        >
          {ttsStatus && <p className="text-xs text-amber-700">{ttsStatus}</p>}
          <div className="flex gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about low stock, expiring batches, prescription notes, or workflows..."
              className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
