'use client';

import React from 'react';

export interface FloatingReactionItem {
  id: string;
  emoji: string;
  fullName: string;
  leftPercent: number;
}

export function FloatingReactions({ reactions }: { reactions: FloatingReactionItem[] }) {
  if (reactions.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {reactions.map((item) => (
        <div
          key={item.id}
          style={{ left: `${item.leftPercent}%` }}
          className="reaction-float-up absolute bottom-24 flex -translate-x-1/2 flex-col items-center gap-1"
        >
          <span className="text-4xl drop-shadow-lg sm:text-5xl">{item.emoji}</span>
          <span className="whitespace-nowrap rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow">
            {item.fullName}
          </span>
        </div>
      ))}
    </div>
  );
}
