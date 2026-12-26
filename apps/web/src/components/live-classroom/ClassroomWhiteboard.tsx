'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Pen,
  Highlighter,
  Eraser,
  Minus,
  Square,
  Circle,
  Type,
  Undo2,
  Trash2,
  Download,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';

type Tool = 'pen' | 'highlighter' | 'eraser' | 'line' | 'rect' | 'circle' | 'text';

interface StrokeOp {
  tool: Tool;
  color: string;
  size: number;
  x1: number;
  y1: number;
  cx?: number;
  cy?: number;
  x2: number;
  y2: number;
  text?: string;
}

const COLORS = [
  '#0f172a',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#4f46e5',
  '#ec4899',
  '#ffffff',
];

interface ClassroomWhiteboardProps {
  socket: Socket | null;
  isTeacher: boolean;
  onClose?: () => void;
}

export function ClassroomWhiteboard({
  socket,
  isTeacher,
  onClose,
}: ClassroomWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const snapshotRef = useRef<ImageData | null>(null);
  const historyRef = useRef<ImageData[]>([]);

  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#0f172a');
  const [size, setSize] = useState(4);

  const drawOp = useCallback((ctx: CanvasRenderingContext2D, op: StrokeOp, w: number, h: number) => {
    const x1 = op.x1 * w;
    const y1 = op.y1 * h;
    const x2 = op.x2 * w;
    const y2 = op.y2 * h;
    const hasCtrl = op.cx !== undefined && op.cy !== undefined;
    const cx = hasCtrl ? op.cx! * w : (x1 + x2) / 2;
    const cy = hasCtrl ? op.cy! * h : (y1 + y2) / 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (op.tool === 'eraser') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = op.size * 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    } else if (op.tool === 'highlighter') {
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.size * 3.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    } else if (op.tool === 'pen') {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.size;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    } else if (op.tool === 'line') {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.size;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (op.tool === 'rect') {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.size;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    } else if (op.tool === 'circle') {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.size;
      const rx = Math.abs(x2 - x1) / 2;
      const ry = Math.abs(y2 - y1) / 2;
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (op.tool === 'text' && op.text) {
      ctx.fillStyle = op.color;
      ctx.font = `bold ${Math.max(16, op.size * 5)}px Vazirmatn, Tahoma, sans-serif`;
      ctx.fillText(op.text, x1, y1);
    }
    ctx.restore();
  }, []);

  const clearCanvasLocal = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [];
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const prev = document.createElement('canvas');
      prev.width = canvas.width;
      prev.height = canvas.height;
      if (canvas.width > 0 && canvas.height > 0) {
        prev.getContext('2d')?.drawImage(canvas, 0, 0);
      }

      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, rect.width, rect.height);
      if (prev.width > 0 && prev.height > 0) {
        ctx.drawImage(prev, 0, 0, rect.width, rect.height);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleRemoteDraw = (op: StrokeOp) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      drawOp(ctx, op, canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);
    };
    const handleRemoteClear = () => clearCanvasLocal();

    socket.on('whiteboardDraw', handleRemoteDraw);
    socket.on('whiteboardClear', handleRemoteClear);
    return () => {
      socket.off('whiteboardDraw', handleRemoteDraw);
      socket.off('whiteboardClear', handleRemoteClear);
    };
  }, [socket, drawOp, clearCanvasLocal]);

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    try {
      historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (historyRef.current.length > 20) historyRef.current.shift();
    } catch {
      // ignore memory errors
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isTeacher) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = getNormPos(e);

    if (tool === 'text') {
      const text = window.prompt('متن مورد نظر روی تخته را وارد کنید:');
      if (!text?.trim()) return;
      pushHistory();
      const op: StrokeOp = {
        tool: 'text',
        color,
        size,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        text: text.trim(),
      };
      drawOp(ctx, op, canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);
      socket?.emit('whiteboardDraw', op);
      return;
    }

    pushHistory();
    isDrawingRef.current = true;
    startPtRef.current = pt;
    prevPtRef.current = pt;
    lastPtRef.current = pt;
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isTeacher || !isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    const rect = canvas.getBoundingClientRect();

    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      const nativeEvent = e.nativeEvent as PointerEvent;
      const samples =
        typeof nativeEvent.getCoalescedEvents === 'function'
          ? nativeEvent.getCoalescedEvents()
          : [nativeEvent];

      for (const sample of samples.length > 0 ? samples : [nativeEvent]) {
        const pt = {
          x: (sample.clientX - rect.left) / rect.width,
          y: (sample.clientY - rect.top) / rect.height,
        };
        // منحنی نرم سه‌نقطه‌ای بزیه (Midpoint Quadratic Bézier)
        const p0 = prevPtRef.current;
        const p1 = lastPtRef.current;
        const m1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
        const m2 = { x: (p1.x + pt.x) / 2, y: (p1.y + pt.y) / 2 };
        const op: StrokeOp = {
          tool,
          color,
          size,
          x1: m1.x,
          y1: m1.y,
          cx: p1.x,
          cy: p1.y,
          x2: m2.x,
          y2: m2.y,
        };
        drawOp(ctx, op, w, h);
        socket?.emit('whiteboardDraw', op);
        prevPtRef.current = p1;
        lastPtRef.current = pt;
      }
    } else if (snapshotRef.current) {
      const pt = getNormPos(e);
      ctx.putImageData(snapshotRef.current, 0, 0);
      drawOp(
        ctx,
        {
          tool,
          color,
          size,
          x1: startPtRef.current.x,
          y1: startPtRef.current.y,
          x2: pt.x,
          y2: pt.y,
        },
        w,
        h,
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isTeacher || !isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pt = getNormPos(e);

    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      const op: StrokeOp = {
        tool,
        color,
        size,
        x1: startPtRef.current.x,
        y1: startPtRef.current.y,
        x2: pt.x,
        y2: pt.y,
      };
      socket?.emit('whiteboardDraw', op);
    }
    snapshotRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
  };

  const handleClear = () => {
    if (!window.confirm('تمام نوشته‌های تخته پاک شود؟')) return;
    clearCanvasLocal();
    socket?.emit('whiteboardClear');
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const tools: Array<{ id: Tool; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'pen', label: 'قلم', icon: Pen },
    { id: 'highlighter', label: 'ماژیک', icon: Highlighter },
    { id: 'eraser', label: 'پاک‌کن', icon: Eraser },
    { id: 'line', label: 'خط', icon: Minus },
    { id: 'rect', label: 'مستطیل', icon: Square },
    { id: 'circle', label: 'دایره', icon: Circle },
    { id: 'text', label: 'متن', icon: Type },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-900/90 shadow-2xl">
      {/* نوار ابزار تخته وایت‌برد */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {isTeacher ? (
            <>
              {tools.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    onClick={() => setTool(t.id)}
                    className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition ${
                      tool === t.id
                        ? 'border-indigo-400 bg-indigo-600 text-white'
                        : 'border-white/10 bg-slate-800/80 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}

              <div className="mx-1 flex items-center gap-1.5 border-r border-white/15 pr-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`انتخاب رنگ ${c}`}
                    onClick={() => setColor(c)}
                    className={`color-swatch h-6 w-6 shrink-0 rounded-full transition ${
                      color === c ? 'scale-125 ring-2 ring-indigo-500 ring-offset-2 ring-offset-slate-900' : 'opacity-90 hover:scale-110'
                    }`}
                    style={{
                      backgroundColor: c,
                      border: c === '#ffffff' ? '2px solid #94a3b8' : '2px solid rgba(255,255,255,0.65)',
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  title="انتخاب رنگ دلخواه"
                  className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                />
              </div>

              <input
                type="range"
                min={2}
                max={16}
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                title="ضخامت قلم"
                className="h-1.5 w-16 accent-indigo-500"
              />
            </>
          ) : (
            <span className="rounded-xl bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300">
              تخته وایت‌برد زنده استاد (نمایش برای دانش‌آموز)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isTeacher && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                title="بازگشت حرکت قبل"
                className="rounded-xl border border-white/10 bg-slate-800/80 p-1.5 text-slate-300 hover:text-white"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleClear}
                title="پاک کردن کل تخته"
                className="rounded-xl border border-rose-500/30 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleDownload}
            title="ذخیره تصویر تخته"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 p-1.5 text-emerald-300 hover:bg-emerald-500/25"
          >
            <Download className="h-4 w-4" />
          </button>
          {isTeacher && onClose && (
            <button
              type="button"
              onClick={onClose}
              title="بستن تخته وایت‌برد"
              className="rounded-xl border border-white/15 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* بوم سفید نقاشی */}
      <div ref={containerRef} className="relative min-h-0 flex-1 bg-white">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`block h-full w-full touch-none ${isTeacher ? 'cursor-crosshair' : 'cursor-default'}`}
        />
      </div>
    </div>
  );
}
