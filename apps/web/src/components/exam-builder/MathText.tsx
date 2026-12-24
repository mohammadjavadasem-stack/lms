'use client';

import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  content: string;
  className?: string;
}

interface TextSegment {
  type: 'text' | 'inline-math' | 'block-math';
  value: string;
}

function parseMathSegments(input: string): TextSegment[] {
  if (!input) return [];
  const regex = /(\$\$[\s\S]+?\$\$|\$(?!\$)[^$\n]+?\$)/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'block-math', value: token.slice(2, -2).trim() });
    } else {
      segments.push({ type: 'inline-math', value: token.slice(1, -1).trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }
  return segments;
}

export function MathText({ content, className = '' }: MathTextProps) {
  const renderedParts = useMemo(() => {
    const segments = parseMathSegments(content);
    return segments.map((seg, idx) => {
      if (seg.type === 'text') {
        return (
          <span key={idx} className="whitespace-pre-wrap">
            {seg.value}
          </span>
        );
      }

      const displayMode = seg.type === 'block-math';
      const html = katex.renderToString(seg.value, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        errorColor: '#fb7185',
      });

      if (displayMode) {
        return (
          <div
            key={idx}
            dir="ltr"
            className="my-2.5 overflow-x-auto rounded-xl bg-slate-950/50 px-3 py-2 text-center"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }

      return (
        <span
          key={idx}
          dir="ltr"
          className="mx-1 inline-block align-middle"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  }, [content]);

  return <div className={`leading-7 break-words ${className}`}>{renderedParts}</div>;
}
