import { useEffect, useState, type ReactNode } from 'react';
import type { AvatarActivity, AvatarEmotion, JudgeId, Viseme } from '@/src/types';
import { JUDGES } from '@/src/constants/config';
import { JudgeAvatar } from '@/src/components/Avatar/JudgeAvatar';

interface RoomSceneProps {
  judgeId: JudgeId;
  activity: AvatarActivity;
  emotion: AvatarEmotion;
  viseme: Viseme;
  micLevel: number;
  micPeak: boolean;
  reducedMotion?: boolean;
  subtitleText: string;
  children?: ReactNode;
}

export function RoomScene({
  judgeId,
  activity,
  emotion,
  viseme,
  micLevel,
  micPeak,
  reducedMotion = false,
  subtitleText,
  children,
}: RoomSceneProps) {
  const judge = JUDGES[judgeId];
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const secDeg = clock.getSeconds() * 6;
  const minDeg = clock.getMinutes() * 6 + clock.getSeconds() * 0.1;
  const hrDeg = (clock.getHours() % 12) * 30 + clock.getMinutes() * 0.5;

  return (
    <div className="relative w-full h-full overflow-hidden room-enter bg-[#231B16] select-none">
      {/* Upper cream plaster wall */}
      <div
        className="absolute inset-x-0 top-0 h-[58%]"
        style={{
          background:
            'linear-gradient(180deg, #D9CFC0 0%, #E7DFD2 58%, #CFC2B0 100%)',
        }}
      />

      {/* Lower rich walnut wood panelling (wainscoting) */}
      <div
        className="absolute inset-x-0 top-[54%] bottom-[22%]"
        style={{
          background:
            'repeating-linear-gradient(90deg, #4A2F20 0px, #4A2F20 96px, #3A2317 96px, #3A2317 100px)',
          boxShadow: 'inset 0 12px 24px rgba(0,0,0,0.4)',
        }}
      >
        <div className="w-full h-2.5 bg-[#6E4831] shadow-md" />
      </div>

      {/* Subtle room perspective corner walls */}
      <div
        className="absolute inset-y-0 left-0 w-[12%] pointer-events-none"
        style={{ background: 'linear-gradient(90deg, rgba(20,13,9,0.52) 0%, rgba(20,13,9,0) 100%)' }}
      />
      <div
        className="absolute inset-y-0 right-0 w-[12%] pointer-events-none"
        style={{ background: 'linear-gradient(270deg, rgba(20,13,9,0.52) 0%, rgba(20,13,9,0) 100%)' }}
      />

      {/* Frosted office window (left side) with moving sunlight beam */}
      <div className="hidden sm:block absolute left-[5%] top-[14%] w-36 h-48 md:w-44 md:h-56 rounded-t-sm border-[7px] border-[#5C3A26] bg-gradient-to-br from-[#F8FAFC] via-[#E0F2FE] to-[#BAE6FD] shadow-[0_8px_20px_rgba(0,0,0,0.22)] overflow-hidden">
        <div className="w-full h-full grid grid-cols-2 grid-rows-3 gap-1.5 p-1.5 bg-[#5C3A26]/70">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="bg-gradient-to-br from-white/90 to-sky-100/75" />
          ))}
        </div>
        <div className="absolute inset-0 window-light bg-gradient-to-r from-amber-100/40 via-white/30 to-transparent pointer-events-none" />
      </div>

      {/* Soft diagonal sunbeam cast across wall */}
      <div
        className="hidden sm:block absolute left-[10%] top-[14%] w-[45%] h-[65%] pointer-events-none window-light"
        style={{
          background: 'linear-gradient(125deg, rgba(255,248,220,0.22) 0%, rgba(255,248,220,0) 70%)',
          clipPath: 'polygon(0 0, 42% 0, 100% 100%, 10% 100%)',
        }}
      />

      {/* Framed university certificates (left-centre) */}
      <div className="hidden md:flex absolute left-[24%] top-[21%] gap-4 pointer-events-none">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="w-20 h-26 bg-[#FAF6EE] border-[4px] border-[#3F281A] shadow-[0_6px_14px_rgba(0,0,0,0.28)] p-2 flex flex-col justify-between items-center"
          >
            <div className="w-full h-1 bg-[#B45309]/70" />
            <div className="space-y-1.5 w-full">
              <div className="h-1 bg-slate-400/70 w-3/4 mx-auto" />
              <div className="h-1 bg-slate-300 w-full" />
              <div className="h-1 bg-slate-300 w-5/6 mx-auto" />
            </div>
            <div className="w-4 h-4 rounded-full bg-[#B45309]/80" />
          </div>
        ))}
      </div>

      {/* Institution crest behind chair */}
      <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 top-[19%] w-16 h-16 rounded-full border-2 border-[#B45309]/50 bg-[#EFE6D5]/70 items-center justify-center shadow-inner pointer-events-none">
        <div className="w-11 h-11 rounded-full border border-[#5C3A26]/40 flex items-center justify-center text-[9px] font-bold tracking-widest text-[#5C3A26]/70">
          ACADEMY
        </div>
      </div>

      {/* Live Ticking Wall Clock (top right-centre) */}
      <div className="absolute right-[18%] sm:right-[24%] top-[14%] w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#FAF8F2] border-[5px] border-[#3B2418] shadow-[0_8px_18px_rgba(0,0,0,0.3)] pointer-events-none">
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {[...Array(12)].map((_, i) => (
            <line
              key={i}
              x1="50"
              y1="9"
              x2="50"
              y2={i % 3 === 0 ? '17' : '13'}
              stroke="#1E293B"
              strokeWidth={i % 3 === 0 ? '3.5' : '1.8'}
              transform={`rotate(${i * 30} 50 50)`}
            />
          ))}
          <line x1="50" y1="50" x2="50" y2="27" stroke="#0F172A" strokeWidth="4.2" strokeLinecap="round" transform={`rotate(${hrDeg} 50 50)`} />
          <line x1="50" y1="50" x2="50" y2="19" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" transform={`rotate(${minDeg} 50 50)`} />
          <line x1="50" y1="56" x2="50" y2="15" stroke="#B91C1C" strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${secDeg} 50 50)`} />
          <circle cx="50" cy="50" r="3.4" fill="#B91C1C" />
        </svg>
      </div>

      {/* Wooden bookshelf (right side) */}
      <div className="hidden sm:flex flex-col justify-between absolute right-[4%] top-[15%] w-32 md:w-40 h-56 md:h-64 bg-[#3D261A] border-[6px] border-[#2A1910] p-2 shadow-[0_12px_24px_rgba(0,0,0,0.35)] pointer-events-none">
        {[
          ['#7F1D1D', '#1E3A8A', '#065F46', '#78350F', '#334155', '#4C1D95'],
          ['#334155', '#881337', '#1E40AF', '#713F12', '#0F766E'],
          ['#1E293B', '#7C2D12', '#1D4ED8', '#14532D', '#581C87', '#991B1B'],
        ].map((row, ri) => (
          <div key={ri} className="flex items-end gap-1 h-[29%] border-b-4 border-[#5C3A26] px-1">
            {row.map((col, bi) => (
              <div
                key={bi}
                className="flex-1 rounded-t-[2px] shadow-sm"
                style={{
                  backgroundColor: col,
                  height: `${62 + ((ri * 17 + bi * 19) % 34)}%`,
                  borderRight: '1px solid rgba(255,255,255,0.16)',
                }}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Subtle brass flag stand (right of judge) */}
      <div className="hidden lg:flex flex-col items-center absolute right-[18%] bottom-[26%] pointer-events-none">
        <div className="w-8 h-14 flex flex-col shadow-md rounded-br-sm overflow-hidden -rotate-6 origin-top-left border border-black/20">
          <div className="flex-1 bg-[#1E3A8A]" />
          <div className="h-1 bg-[#F59E0B]" />
          <div className="flex-1 bg-[#1E3A8A]" />
        </div>
        <div className="w-1.5 h-32 bg-gradient-to-b from-[#EAB308] to-[#854D0E] -mt-14" />
        <div className="w-8 h-2 rounded-t-md bg-[#A16207]" />
      </div>

      {/* Rotating Ceiling Fan Shadow on upper wall */}
      {!reducedMotion && (
        <div className="absolute top-[11%] left-1/2 -translate-x-1/2 w-[380px] h-[95px] pointer-events-none opacity-20">
          <div className="w-full h-full fan-shadow flex items-center justify-center">
            <div className="absolute w-80 h-5 rounded-full bg-black blur-[6px]" />
            <div className="absolute w-80 h-5 rounded-full bg-black blur-[6px] rotate-[120deg]" />
            <div className="absolute w-80 h-5 rounded-full bg-black blur-[6px] rotate-[240deg]" />
          </div>
        </div>
      )}

      {/* Continuously Rotating Realistic Ceiling Fan */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none z-20">
        {/* Canopy & downrod */}
        <div className="w-16 h-4 rounded-b-full bg-[#3A281E] shadow-md" />
        <div className="w-2.5 h-9 bg-gradient-to-r from-[#5C4030] via-[#A1785B] to-[#3A281E]" />
        {/* Hub + spinning blurred blades */}
        <div className="relative -mt-2 w-[360px] sm:w-[440px] h-16 flex items-center justify-center">
          <div className={`w-full h-full flex items-center justify-center ${reducedMotion ? '' : 'fan-spin'}`}>
            {[0, 120, 240].map((deg) => (
              <div
                key={deg}
                className="absolute origin-center"
                style={{ transform: `rotate(${deg}deg)` }}
              >
                <div
                  className="w-[155px] sm:w-[195px] h-7 rounded-full -translate-y-1/2 translate-x-[48px] sm:translate-x-[62px]"
                  style={{
                    background: 'linear-gradient(90deg, #4A3222 0%, #6E4A32 60%, #4A3222 100%)',
                    boxShadow: '0 6px 14px rgba(0,0,0,0.35)',
                    filter: reducedMotion ? 'none' : 'blur(0.9px)',
                  }}
                />
              </div>
            ))}
          </div>
          {/* Motor housing */}
          <div className="absolute w-16 h-7 rounded-full bg-gradient-to-b from-[#6E4A32] to-[#2B1B12] border border-[#9C7250]/40 shadow-lg" />
          <div className="absolute w-6 h-2.5 rounded-full bg-[#D9B88F]/70 top-[29px]" />
        </div>
      </div>

      {/* Central Formal Judge seated behind desk */}
      <div className="absolute inset-x-0 bottom-[18%] sm:bottom-[19%] flex justify-center z-10 pointer-events-none">
        <JudgeAvatar
          judgeId={judgeId}
          activity={activity}
          emotion={emotion}
          viseme={viseme}
          micLevel={micLevel}
          micPeak={micPeak}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Subtle caption strip right above desk line (only when judge speaks) */}
      {subtitleText && (
        <div className="absolute inset-x-4 bottom-[28%] sm:bottom-[29%] z-20 flex justify-center pointer-events-none">
          <div className="max-w-2xl px-5 py-2.5 rounded-xl bg-slate-950/72 backdrop-blur-md border border-white/15 text-white text-center text-sm sm:text-base font-medium shadow-xl leading-snug">
            {subtitleText}
          </div>
        </div>
      )}

      {/* Polished Foreground Interviewer Desk */}
      <div
        className="absolute inset-x-0 bottom-0 h-[25%] sm:h-[26%] z-20 shadow-[0_-12px_32px_rgba(0,0,0,0.5)]"
        style={{
          background:
            'linear-gradient(180deg, #6E4429 0%, #4E2E1A 20%, #341D10 100%)',
          borderTop: '4px solid #8D5C3B',
        }}
      >
        {/* Subtle glossy reflection */}
        <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-amber-100/18 to-transparent pointer-events-none" />

        {/* Desk lamp (left) with warm gentle flicker */}
        <div className="hidden sm:block absolute left-[6%] -top-16 pointer-events-none">
          <div className="w-24 h-24 rounded-full bg-amber-300/45 blur-2xl absolute -top-6 left-4 lamp-glow" />
          <svg viewBox="0 0 80 85" className="w-20 h-20 relative">
            <ellipse cx="32" cy="76" rx="18" ry="6" fill="#291B12" stroke="#B45309" strokeWidth="1.2" />
            <path d="M 30 72 L 26 30 L 48 16" stroke="#B45309" strokeWidth="4" fill="none" strokeLinecap="round" />
            <polygon points="36,12 64,12 72,26 28,26" fill="#065F46" stroke="#B45309" strokeWidth="1.5" />
            <ellipse cx="50" cy="26" rx="20" ry="4" fill="#FEF3C7" opacity="0.88" />
          </svg>
        </div>

        {/* Legal notepad & pen (centre-left) */}
        <div className="hidden md:block absolute left-[28%] top-2 w-28 h-16 bg-[#FEFCE8] border border-amber-200/80 shadow-md -rotate-3 rounded-[2px] p-2 pointer-events-none">
          <div className="space-y-1.5">
            <div className="h-[1px] bg-sky-300/60" />
            <div className="h-[1px] bg-sky-300/60" />
            <div className="h-[1px] bg-sky-300/60" />
            <div className="h-[1px] bg-sky-300/60" />
          </div>
          <div className="absolute -right-2 top-3 w-16 h-1.5 rounded-full bg-[#1E3A8A] rotate-12 shadow-sm" />
        </div>

        {/* Engraved Brass Nameplate (centre) */}
        <div className="absolute left-1/2 -translate-x-1/2 top-2.5 bg-gradient-to-b from-[#291C13] to-[#170F0A] px-5 py-1.5 rounded-sm border border-[#B45309]/70 shadow-lg text-center pointer-events-none">
          <p className="text-[11px] sm:text-xs font-semibold tracking-wide text-amber-200 whitespace-nowrap">
            {judge.name}
          </p>
          <p className="text-[9px] sm:text-[10px] tracking-wider uppercase text-amber-100/65 whitespace-nowrap">
            {judge.title}
          </p>
        </div>

        {/* Water Glass & Coaster (right of nameplate) */}
        <div className="hidden sm:flex flex-col items-center absolute right-[28%] -top-7 pointer-events-none">
          <div className="w-8 h-12 rounded-b-md border-x-2 border-b-2 border-white/55 bg-gradient-to-b from-white/15 to-sky-200/35 relative overflow-hidden">
            <div className="absolute inset-x-0 bottom-0 h-[55%] bg-sky-200/35 border-t border-white/50" />
          </div>
          <div className="w-11 h-1.5 rounded-full bg-[#24160E]" />
        </div>

        {/* Bottom slot for minimal formal control bar */}
        <div className="absolute inset-x-0 bottom-0 pb-3 sm:pb-4 pt-2 px-4 flex justify-center items-end">
          {children}
        </div>
      </div>

      {/* Subtle cinematic vignette */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background: 'radial-gradient(ellipse at 50% 45%, transparent 56%, rgba(12,8,5,0.48) 100%)',
        }}
      />
    </div>
  );
}
