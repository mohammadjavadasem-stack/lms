'use client';

import React, { useMemo } from 'react';

export type SeasonalTheme = 'NONE' | 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER';

interface SeasonalEffectsProps {
  theme?: SeasonalTheme | string;
  contained?: boolean;
}

const PARTICLE_COUNT = 22;

function SeasonalSideIllustration({
  theme,
  contained,
}: {
  theme: SeasonalTheme;
  contained: boolean;
}) {
  const sizeClass = contained
    ? 'w-24 h-32 -left-3 bottom-0 opacity-90'
    : 'w-28 h-40 sm:w-52 sm:h-72 lg:w-64 lg:h-88 -left-4 bottom-0 opacity-90 sm:opacity-95';

  if (theme === 'SPRING') {
    // درخت هلو پر از شکوفه (نیمه از کادر سمت چپ)
    return (
      <div className={`pointer-events-none absolute z-30 ${sizeClass}`}>
        <svg viewBox="0 0 240 340" className="h-full w-full drop-shadow-lg">
          {/* تنه بلندتر و شاخه‌های درخت هلو */}
          <path
            d="M28 340 C30 260 34 205 58 145 C74 105 98 82 136 58"
            stroke="#6b4226"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M46 195 C78 175 112 162 152 142"
            stroke="#6b4226"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M36 140 C58 110 72 80 84 46"
            stroke="#7c4d2b"
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M88 106 C118 102 148 104 178 94"
            stroke="#7c4d2b"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          {/* توده‌های شکوفه هلو */}
          <circle cx="44" cy="92" r="42" fill="#fbcfe8" opacity="0.92" />
          <circle cx="94" cy="58" r="46" fill="#f9a8d4" opacity="0.9" />
          <circle cx="146" cy="76" r="40" fill="#fce7f3" opacity="0.95" />
          <circle cx="176" cy="112" r="34" fill="#f9a8d4" opacity="0.88" />
          <circle cx="118" cy="134" r="38" fill="#fbcfe8" opacity="0.9" />
          <circle cx="62" cy="148" r="32" fill="#fce7f3" opacity="0.92" />
          {/* شکوفه‌های ریز و پررنگ */}
          {[
            [76, 50],
            [122, 62],
            [158, 92],
            [98, 98],
            [56, 118],
            [136, 128],
            [180, 104],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="6.5" fill="#f472b6" />
              <circle cx={cx} cy={cy} r="2.4" fill="#fef08a" />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (theme === 'SUMMER') {
    // درخت سرسبز پر از میوه
    return (
      <div className={`pointer-events-none absolute z-30 ${sizeClass}`}>
        <svg viewBox="0 0 240 340" className="h-full w-full drop-shadow-lg">
          {/* تنه بلندتر درخت */}
          <path
            d="M30 340 C32 258 38 198 58 142 C72 106 94 84 122 64"
            stroke="#5c3a21"
            strokeWidth="24"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M48 192 C84 170 120 158 158 138"
            stroke="#5c3a21"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          {/* شاخ و برگ سرسبز */}
          <circle cx="46" cy="102" r="46" fill="#15803d" />
          <circle cx="102" cy="60" r="48" fill="#16a34a" />
          <circle cx="156" cy="86" r="42" fill="#22c55e" />
          <circle cx="122" cy="134" r="40" fill="#16a34a" />
          <circle cx="66" cy="144" r="34" fill="#22c55e" />
          <circle cx="176" cy="126" r="30" fill="#4ade80" opacity="0.85" />
          {/* میوه‌های قرمز و نارنجی روی درخت */}
          {[
            { cx: 72, cy: 66, fill: '#ef4444' },
            { cx: 124, cy: 54, fill: '#f97316' },
            { cx: 160, cy: 92, fill: '#ef4444' },
            { cx: 98, cy: 110, fill: '#ef4444' },
            { cx: 140, cy: 132, fill: '#f97316' },
            { cx: 56, cy: 128, fill: '#ef4444' },
            { cx: 178, cy: 124, fill: '#f59e0b' },
          ].map((fruit, idx) => (
            <g key={idx}>
              <circle cx={fruit.cx} cy={fruit.cy} r="8" fill={fruit.fill} />
              <circle cx={fruit.cx - 2} cy={fruit.cy - 2} r="2.2" fill="#fecaca" opacity="0.8" />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (theme === 'AUTUMN') {
    // درخت با برگ‌های زرد و نارنجی پاییزی
    return (
      <div className={`pointer-events-none absolute z-30 ${sizeClass}`}>
        <svg viewBox="0 0 240 340" className="h-full w-full drop-shadow-lg">
          {/* تنه بلندتر و شاخه‌ها */}
          <path
            d="M28 340 C30 258 38 200 60 144 C76 106 100 82 130 58"
            stroke="#57361f"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M46 190 C80 168 114 156 154 138"
            stroke="#57361f"
            strokeWidth="11"
            strokeLinecap="round"
            fill="none"
          />
          {/* تاج زرد و طلایی و نارنجی پاییزی */}
          <circle cx="46" cy="102" r="44" fill="#d97706" />
          <circle cx="100" cy="60" r="46" fill="#eab308" />
          <circle cx="154" cy="86" r="40" fill="#f59e0b" />
          <circle cx="120" cy="132" r="38" fill="#ea580c" opacity="0.92" />
          <circle cx="64" cy="142" r="32" fill="#facc15" opacity="0.9" />
          <circle cx="174" cy="124" r="28" fill="#f59e0b" opacity="0.88" />
          {/* برگ‌های طلایی برجسته */}
          {[
            [78, 56],
            [122, 72],
            [158, 98],
            [98, 114],
            [58, 116],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="5.5" fill="#fef08a" opacity="0.7" />
          ))}
        </svg>
      </div>
    );
  }

  if (theme === 'WINTER') {
    // آدم برفی خوشگل در کنار صفحه
    return (
      <div className={`pointer-events-none absolute z-30 ${sizeClass}`}>
        <svg viewBox="0 0 220 260" className="h-full w-full drop-shadow-lg">
          {/* تپه برفی */}
          <ellipse cx="75" cy="252" rx="95" ry="26" fill="#e0f2fe" />
          {/* بدن آدم برفی */}
          <circle cx="92" cy="196" r="44" fill="#f8fafc" stroke="#bae6fd" strokeWidth="3" />
          <circle cx="92" cy="134" r="32" fill="#ffffff" stroke="#bae6fd" strokeWidth="3" />
          <circle cx="92" cy="86" r="24" fill="#ffffff" stroke="#bae6fd" strokeWidth="3" />
          {/* دکمه‌ها */}
          <circle cx="92" cy="128" r="3.5" fill="#334155" />
          <circle cx="92" cy="144" r="3.5" fill="#334155" />
          <circle cx="92" cy="182" r="4" fill="#334155" />
          {/* شال‌گردن قرمز */}
          <rect x="68" y="102" width="48" height="11" rx="5" fill="#e11d48" />
          <path d="M104 108 L118 136 L105 138 L96 112 Z" fill="#be123c" />
          {/* چشم‌ها و لبخند */}
          <circle cx="83" cy="81" r="3" fill="#0f172a" />
          <circle cx="101" cy="81" r="3" fill="#0f172a" />
          {/* دماغ هویجی */}
          <polygon points="92,86 112,91 92,94" fill="#f97316" />
          {/* لبخند */}
          <path d="M84 95 Q92 101 100 95" stroke="#334155" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* کلاه زمستانی */}
          <rect x="68" y="61" width="48" height="7" rx="3" fill="#1e293b" />
          <rect x="76" y="37" width="32" height="25" rx="4" fill="#334155" />
          <rect x="76" y="54" width="32" height="6" fill="#e11d48" />
          {/* دست‌های شاخه‌ای */}
          <path d="M62 132 L30 112 M40 118 L34 104" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
          <path d="M122 132 L154 114 M144 120 L152 106" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return null;
}

export function SeasonalEffects({ theme = 'NONE', contained = false }: SeasonalEffectsProps) {
  const normalized = (theme || 'NONE').toUpperCase() as SeasonalTheme;

  const particles = useMemo(() => {
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const left = ((i * 37 + 11) % 96) + 2;
      const delay = ((i * 0.73) % 7).toFixed(2);
      const duration = (7 + ((i * 1.37) % 6)).toFixed(2);
      const size = 12 + ((i * 5) % 12);
      const drift = (i % 2 === 0 ? 1 : -1) * (18 + ((i * 7) % 28));
      return { id: i, left, delay, duration, size, drift };
    });
  }, []);

  if (!normalized || normalized === 'NONE') return null;

  const wrapperClass = contained
    ? 'pointer-events-none absolute inset-0 z-20 overflow-hidden'
    : 'pointer-events-none fixed inset-0 z-40 overflow-hidden';

  return (
    <div aria-hidden="true" className={wrapperClass}>
      <SeasonalSideIllustration theme={normalized} contained={contained} />

      {particles.map((p) => {
        const style: React.CSSProperties = {
          left: `${p.left}%`,
          top: '-32px',
          width: `${p.size}px`,
          height: `${p.size}px`,
          animationDelay: `${p.delay}s`,
          animationDuration: `${p.duration}s`,
          ['--season-drift' as any]: `${p.drift}px`,
        };

        if (normalized === 'SPRING') {
          const isPink = p.id % 3 !== 0;
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full drop-shadow-sm">
                <path
                  d="M12 2C14.5 5 16 7.5 16 10.5C16 13.5 14 16 12 18C10 16 8 13.5 8 10.5C8 7.5 9.5 5 12 2Z"
                  fill={isPink ? '#f9a8d4' : '#fdf2f8'}
                />
                <circle cx="12" cy="11" r="2.2" fill="#f472b6" opacity="0.7" />
              </svg>
            </span>
          );
        }

        if (normalized === 'AUTUMN') {
          const colors = ['#ea580c', '#d97706', '#dc2626', '#ca8a04'];
          const fill = colors[p.id % colors.length];
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full drop-shadow-sm">
                <path
                  d="M12 2L14.5 7.5L20 7L16.5 11.5L19 16L13 14.5L12 22L11 14.5L5 16L7.5 11.5L4 7L9.5 7.5L12 2Z"
                  fill={fill}
                />
              </svg>
            </span>
          );
        }

        if (normalized === 'WINTER') {
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full">
                <circle cx="12" cy="12" r="5" fill="#e0f2fe" opacity="0.9" />
                <path
                  d="M12 2V22M2 12H22M5 5L19 19M19 5L5 19"
                  stroke="#bae6fd"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          );
        }

        // SUMMER: برگ‌های سبز تابستانی
        const summerGreens = ['#16a34a', '#22c55e', '#4ade80', '#15803d'];
        const leafFill = summerGreens[p.id % summerGreens.length];
        return (
          <span
            key={p.id}
            style={style}
            className="season-particle-fall absolute inline-block"
          >
            <svg viewBox="0 0 24 24" className="h-full w-full drop-shadow-sm">
              <path
                d="M17 3C11 3 6 7 5 13C4.5 16 6 19 8 20C14 19 19 14 19 8C19 6 18.2 4.2 17 3Z"
                fill={leafFill}
              />
              <path
                d="M6 19C9 15 13 11 17 5"
                stroke="#dcfce7"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.7"
              />
            </svg>
          </span>
        );
      })}
    </div>
  );
}
