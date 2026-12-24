'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';

interface ColorPalettePickerProps {
  value: string;
  onChange: (hex: string) => void;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

function hsvToHex(h: number, s: number, v: number): string {
  const s1 = Math.max(0, Math.min(100, s)) / 100;
  const v1 = Math.max(0, Math.min(100, v)) / 100;
  const c = v1 * s1;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v1 - c;

  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const PRESET_COLORS = [
  '#4f46e5',
  '#059669',
  '#0284c7',
  '#e11d48',
  '#d97706',
  '#7c3aed',
  '#0d9488',
  '#2563eb',
];

export function ColorPalettePicker({ value, onChange }: ColorPalettePickerProps) {
  const validHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#4f46e5';
  const [hsv, setHsv] = useState(() => hexToHsv(validHex));
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) {
      const next = hexToHsv(value);
      setHsv((prev) =>
        hsvToHex(prev.h, prev.s, prev.v).toLowerCase() === value.toLowerCase() ? prev : next,
      );
    }
  }, [value]);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const s = Math.round(x * 100);
      const v = Math.round((1 - y) * 100);
      setHsv((prev) => {
        const updated = { ...prev, s, v };
        onChange(hsvToHex(updated.h, updated.s, updated.v));
        return updated;
      });
    },
    [onChange],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingRef.current) updateFromPointer(e.clientX, e.clientY);
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [updateFromPointer]);

  const hueHex = hsvToHex(hsv.h, 100, 100);

  return (
    <div className="space-y-3 rounded-xl border border-white/15 bg-slate-950/60 p-3.5">
      {/* بوم انتخاب اشباع و روشنایی رنگ */}
      <div
        ref={canvasRef}
        dir="ltr"
        onPointerDown={(e) => {
          draggingRef.current = true;
          updateFromPointer(e.clientX, e.clientY);
        }}
        className="relative h-36 w-full cursor-crosshair touch-none overflow-hidden rounded-xl border border-white/15 select-none"
        style={{
          backgroundColor: hueHex,
          backgroundImage:
            'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
        }}
      >
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: validHex,
          }}
        />
      </div>

      {/* نوار طیف رنگ (Hue) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>طیف رنگ (Hue)</span>
          <span>اشباع: {hsv.s}% • روشنایی: {hsv.v}%</span>
        </div>
        <input
          type="range"
          dir="ltr"
          min={0}
          max={359}
          value={hsv.h}
          aria-label="طیف رنگ قالب"
          onChange={(e) => {
            const h = Number(e.target.value);
            const next = { ...hsv, h };
            setHsv(next);
            onChange(hsvToHex(next.h, next.s, next.v));
          }}
          className="h-3 w-full cursor-pointer appearance-none rounded-full"
          style={{
            background:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
        />
      </div>

      {/* کد رنگ و رنگ‌های آماده */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5">
          {PRESET_COLORS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              aria-label={`انتخاب رنگ ${preset}`}
              className={`h-6 w-6 rounded-full border-2 transition hover:scale-110 ${
                validHex.toLowerCase() === preset.toLowerCase()
                  ? 'border-white scale-110'
                  : 'border-transparent'
              }`}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="h-6 w-6 rounded-lg border border-white/20"
            style={{ backgroundColor: validHex }}
          />
          <input
            type="text"
            dir="ltr"
            value={validHex}
            onChange={(e) => onChange(e.target.value)}
            maxLength={7}
            className="w-24 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1 text-center font-mono text-xs text-white outline-none focus:border-indigo-400"
          />
        </div>
      </div>
    </div>
  );
}
