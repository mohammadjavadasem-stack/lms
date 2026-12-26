'use client';

import React, { useMemo } from 'react';

export type SeasonalTheme = 'NONE' | 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER' | 'YALDA' | 'NOWRUZ';

interface SeasonalEffectsProps {
  theme?: SeasonalTheme | string;
  contained?: boolean;
}

const PARTICLE_COUNT = 12;

function SeasonalBottomLeft({
  theme,
  contained,
}: {
  theme: SeasonalTheme;
  contained: boolean;
}) {
  const srcMap: Partial<Record<SeasonalTheme, string>> = {
    SPRING: '/seasonal/spring-tree.webp',
    SUMMER: '/seasonal/summer-tree.webp',
    AUTUMN: '/seasonal/autumn-tree.webp',
    WINTER: '/seasonal/winter-snowman.webp',
    YALDA: '/seasonal/yalda-centerpiece.webp',
    NOWRUZ: '/seasonal/nowruz-centerpiece.webp',
  };

  const src = srcMap[theme];
  if (!src) return null;

  const isWinter = theme === 'WINTER';
  const isCompactCenter = theme === 'YALDA' || theme === 'NOWRUZ';
  const sizeClass = contained
    ? isWinter || isCompactCenter
      ? 'w-28 -left-2 bottom-0 opacity-95'
      : 'w-32 -left-6 bottom-0 opacity-95'
    : isCompactCenter
      ? 'w-44 sm:w-64 lg:w-80 -left-4 sm:-left-6 bottom-2 opacity-95'
      : isWinter
        ? 'w-32 sm:w-52 lg:w-64 -left-4 sm:-left-6 bottom-0 opacity-95'
        : 'w-44 sm:w-72 lg:w-[27rem] -left-14 sm:-left-20 lg:-left-28 bottom-0 opacity-95';

  return (
    <div
      className={`pointer-events-none absolute select-none origin-bottom-left ${sizeClass}`}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full object-contain"
        style={isWinter ? { transform: 'scaleX(-1)' } : undefined}
      />
    </div>
  );
}

function SeasonalRightUpwardBranch({
  theme,
  contained,
}: {
  theme: SeasonalTheme;
  contained: boolean;
}) {
  const branchMap: Partial<Record<SeasonalTheme, string>> = {
    SPRING: '/seasonal/spring-branch.webp',
    SUMMER: '/seasonal/summer-branch.webp',
    AUTUMN: '/seasonal/autumn-branch.webp',
    WINTER: '/seasonal/winter-branch.webp',
    YALDA: '/seasonal/yalda-branch.webp',
    NOWRUZ: '/seasonal/nowruz-branch.webp',
  };

  const src = branchMap[theme];
  if (!src) return null;

  const sizeClass = contained
    ? 'w-32 -right-8 top-10 opacity-95'
    : 'w-48 sm:w-80 lg:w-[28rem] -right-14 sm:-right-20 lg:-right-24 top-20 sm:top-24 opacity-95';

  return (
    <div
      className={`pointer-events-none absolute select-none origin-bottom-right branch-fade-mask ${sizeClass}`}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full object-contain"
      />
    </div>
  );
}

export function SeasonalEffects({ theme = 'NONE', contained = false }: SeasonalEffectsProps) {
  const normalized = (theme || 'NONE').toUpperCase() as SeasonalTheme;

  const particles = useMemo(() => {
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const left = ((i * 37 + 11) % 96) + 2;
      const delay = ((i * 0.73) % 7).toFixed(2);
      const duration = (7 + ((i * 1.37) % 6)).toFixed(2);
      const size = 12 + ((i * 5) % 12);
      const drift = (i % 2 === 0 ? 1 : -1) * (20 + ((i * 7) % 30));
      const depth = i % 3 === 0 ? 0.65 : i % 3 === 1 ? 0.85 : 1;
      return { id: i, left, delay, duration, size, drift, depth };
    });
  }, []);

  if (!normalized || normalized === 'NONE') return null;

  const wrapperClass = contained
    ? 'pointer-events-none absolute inset-0 z-0 overflow-hidden'
    : 'pointer-events-none fixed inset-0 -z-10 overflow-hidden';

  return (
    <div aria-hidden="true" className={wrapperClass}>
      <SeasonalRightUpwardBranch theme={normalized} contained={contained} />
      <SeasonalBottomLeft theme={normalized} contained={contained} />

      {particles.map((p) => {
        const style: React.CSSProperties = {
          left: `${p.left}%`,
          top: '-32px',
          width: `${p.size}px`,
          height: `${p.size}px`,
          animationDelay: `${p.delay}s`,
          animationDuration: `${p.duration}s`,
          opacity: p.depth,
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
              <svg viewBox="0 0 24 24" className="h-full w-full">
                <path
                  d="M12 2C15 5 17 8 17 11.5C17 15 14.5 18 12 20C9.5 18 7 15 7 11.5C7 8 9 5 12 2Z"
                  fill={isPink ? '#f9a8d4' : '#fff1f2'}
                />
                <circle cx="12" cy="11.5" r="2.2" fill="#ec4899" opacity="0.65" />
              </svg>
            </span>
          );
        }

        if (normalized === 'AUTUMN') {
          const colors = ['#ea580c', '#f97316', '#dc2626', '#fb923c'];
          const fill = colors[p.id % colors.length];
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full">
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
                <circle cx="12" cy="12" r="4.5" fill="#e0f2fe" opacity="0.92" />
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

        if (normalized === 'YALDA') {
          const isStar = p.id % 4 === 0;
          if (isStar) {
            return (
              <span
                key={p.id}
                style={style}
                className="season-particle-fall absolute inline-block"
              >
                <svg viewBox="0 0 24 24" className="h-full w-full">
                  <path
                    d="M12 2L14.4 9.2L22 9.2L15.8 13.8L18.2 21L12 16.4L5.8 21L8.2 13.8L2 9.2L9.6 9.2Z"
                    fill="#fbbf24"
                    opacity="0.9"
                  />
                </svg>
              </span>
            );
          }
          const rubyColors = ['#be123c', '#e11d48', '#9f1239', '#f43f5e'];
          const fill = rubyColors[p.id % rubyColors.length];
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full">
                <path
                  d="M12 3C16 7 18.5 11 18.5 14.5C18.5 18.1 15.6 21 12 21C8.4 21 5.5 18.1 5.5 14.5C5.5 11 8 7 12 3Z"
                  fill={fill}
                />
                <circle cx="9.8" cy="13.5" r="1.6" fill="#fecdd3" opacity="0.7" />
              </svg>
            </span>
          );
        }

        if (normalized === 'NOWRUZ') {
          const colors = ['#f472b6', '#fda4af', '#34d399', '#2dd4bf', '#fbbf24'];
          const fill = colors[p.id % colors.length];
          const isBlossom = p.id % 2 === 0;
          return (
            <span
              key={p.id}
              style={style}
              className="season-particle-fall absolute inline-block"
            >
              <svg viewBox="0 0 24 24" className="h-full w-full">
                {isBlossom ? (
                  <>
                    <path
                      d="M12 2C14.8 5 16.5 8 16.5 11.2C16.5 14.6 14.5 17.5 12 19.5C9.5 17.5 7.5 14.6 7.5 11.2C7.5 8 9.2 5 12 2Z"
                      fill={fill}
                    />
                    <circle cx="12" cy="11.2" r="2" fill="#fffbeb" opacity="0.82" />
                  </>
                ) : (
                  <path
                    d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5Z"
                    fill={fill}
                    opacity="0.88"
                  />
                )}
              </svg>
            </span>
          );
        }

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
                opacity="0.72"
              />
            </svg>
          </span>
        );
      })}
    </div>
  );
}
