'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Send, GraduationCap } from 'lucide-react';
import { ChatMessageItem } from '@/stores/classroom.store';
import { toPersianDigits } from '@/lib/api-client';

interface LiveChatProps {
  messages: ChatMessageItem[];
  currentUserId: string;
  onSendMessage: (text: string) => void;
}

export function LiveChat({ messages, currentUserId, onSendMessage }: LiveChatProps) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return toPersianDigits(`${hh}:${mm}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    onSendMessage(cleaned);
    setText('');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
            <p>هنوز پیامی در گفتگوی کلاس ارسال نشده است.</p>
            <p className="mt-1 text-[11px]">سوالات خود را اینجا برای استاد بنویسید.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.userId === currentUserId;
            const isTeacherMsg = msg.role === 'TEACHER' || msg.role === 'ADMIN';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl border px-3.5 py-2.5 text-xs leading-6 ${
                    isTeacherMsg
                      ? 'border-indigo-400/40 bg-indigo-600/20 text-indigo-50'
                      : isMine
                        ? 'border-cyan-400/30 bg-cyan-500/15 text-slate-100'
                        : 'border-white/10 bg-slate-950/75 text-slate-200'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-3 text-[10px]">
                    <span className="flex items-center gap-1 font-bold text-slate-300">
                      {isTeacherMsg && <GraduationCap className="h-3 w-3 text-indigo-300" />}
                      {isMine ? 'شما' : msg.fullName}
                      {isTeacherMsg && (
                        <span className="rounded bg-indigo-500/30 px-1.5 py-0.5 text-[9px] text-indigo-200">
                          استاد
                        </span>
                      )}
                    </span>
                    <span className="text-slate-400">{formatTime(msg.timestamp)}</span>
                  </div>
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/80 px-3 py-1.5 focus-within:border-indigo-400">
          <input
            type="text"
            maxLength={1000}
            placeholder="پیام خود را بنویسید..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="flex-1 bg-transparent py-1.5 text-xs text-white placeholder-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
