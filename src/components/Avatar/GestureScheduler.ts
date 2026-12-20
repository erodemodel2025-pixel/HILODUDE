import { useEffect, useRef, useState } from 'react';
import type { AvatarActivity, AvatarEmotion, HandGesture } from '@/src/types';

export interface ProceduralPose {
  blink: boolean;
  headTiltDeg: number;
  headNodOffset: number;
  shoulderShiftY: number;
  breathScale: number;
  eyeOffsetX: number;
  eyeOffsetY: number;
  browLift: number;
  leanForward: number;
  gesture: HandGesture;
  sippingWater: boolean;
  checkingNotes: boolean;
}

const SPEAKING_GESTURES: HandGesture[] = [
  'open_palm',
  'count_one',
  'count_two',
  'count_three',
  'point',
  'shrug',
  'go_on_roll',
  'steepled',
  'raise_pause',
  'open_palm',
];

const FRIENDLY_GESTURES: HandGesture[] = [
  'wave',
  'thumbs_up',
  'clap',
  'open_palm',
  'point',
  'count_one',
];

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickWeighted<T>(items: Array<[T, number]>): T {
  const total = items.reduce((a, b) => a + b[1], 0);
  let r = Math.random() * total;
  for (const [val, w] of items) {
    r -= w;
    if (r <= 0) return val;
  }
  return items[0][0];
}

export function useProceduralAvatar(
  activity: AvatarActivity,
  emotion: AvatarEmotion,
  micLevel: number,
  micPeak: boolean,
  isFormalJudge: boolean,
  reducedMotion = false
): ProceduralPose {
  const [pose, setPose] = useState<ProceduralPose>({
    blink: false,
    headTiltDeg: 0,
    headNodOffset: 0,
    shoulderShiftY: 0,
    breathScale: 1,
    eyeOffsetX: 0,
    eyeOffsetY: 0,
    browLift: 0,
    leanForward: 0,
    gesture: 'none',
    sippingWater: false,
    checkingNotes: false,
  });

  const lastNodRef = useRef(0);

  // Randomized single & double blink scheduler
  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    let timer = 0;

    const scheduleBlink = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setPose((p) => ({ ...p, blink: true }));
        window.setTimeout(() => {
          if (cancelled) return;
          setPose((p) => ({ ...p, blink: false }));
          // 22% chance of double-blink
          if (Math.random() < 0.22) {
            window.setTimeout(() => {
              if (cancelled) return;
              setPose((p) => ({ ...p, blink: true }));
              window.setTimeout(() => {
                if (!cancelled) setPose((p) => ({ ...p, blink: false }));
              }, 110);
            }, 130);
          }
          scheduleBlink();
        }, Math.round(rand(110, 165)));
      }, Math.round(rand(2200, 6200)));
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reducedMotion]);

  // Breathing + micro organic motion loop
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const breath = 1 + Math.sin(t * 1.45) * 0.012;
      const targetLean = activity === 'listening' ? 1 : activity === 'speaking' ? 0.35 : 0;
      setPose((p) => ({
        ...p,
        breathScale: breath,
        leanForward: p.leanForward + (targetLean - p.leanForward) * 0.06,
      }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activity, reducedMotion]);

  // Mic-volume driven listening nods & attentive glances
  useEffect(() => {
    if (activity !== 'listening' || reducedMotion) return;
    const now = performance.now();
    if (micPeak && now - lastNodRef.current > 1100) {
      lastNodRef.current = now;
      setPose((p) => ({
        ...p,
        headNodOffset: 6,
        browLift: Math.random() < 0.5 ? 2 : 0,
      }));
      window.setTimeout(() => {
        setPose((p) => ({ ...p, headNodOffset: -2 }));
        window.setTimeout(() => {
          setPose((p) => ({ ...p, headNodOffset: 0, browLift: 0 }));
        }, 180);
      }, 220);
    }
  }, [activity, micPeak, micLevel, reducedMotion]);

  // Weighted procedural idle/speaking/listening behavior & 12+ hand gestures
  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    let timer = 0;

    const step = () => {
      const delay = activity === 'speaking' ? rand(1700, 3200) : activity === 'listening' ? rand(2400, 4800) : rand(2600, 5600);
      timer = window.setTimeout(() => {
        if (cancelled) return;

        if (activity === 'speaking') {
          const pool = isFormalJudge ? SPEAKING_GESTURES : [...SPEAKING_GESTURES, ...FRIENDLY_GESTURES];
          const nextGesture = pool[Math.floor(Math.random() * pool.length)];
          setPose((p) => ({
            ...p,
            gesture: nextGesture,
            headTiltDeg: rand(-3.5, 3.5),
            shoulderShiftY: rand(-2.5, 1.5),
            eyeOffsetX: rand(-1.5, 1.5),
            eyeOffsetY: rand(-0.8, 0.8),
            browLift: emotion === 'encouraging' || emotion === 'pleased' ? rand(1.5, 3.2) : rand(-0.5, 1.8),
            checkingNotes: false,
            sippingWater: false,
          }));
        } else if (activity === 'listening') {
          const choice = pickWeighted<string>([
            ['nod', 32],
            ['write', isFormalJudge ? 28 : 10],
            ['chin', 20],
            ['glance', 14],
            ['sip', isFormalJudge ? 6 : 0],
          ]);
          if (choice === 'nod') {
            setPose((p) => ({ ...p, gesture: 'none', checkingNotes: false, sippingWater: false, headNodOffset: 5, headTiltDeg: rand(-2, 2.5), eyeOffsetX: 0, eyeOffsetY: 0 }));
            window.setTimeout(() => !cancelled && setPose((p) => ({ ...p, headNodOffset: 0 })), 380);
          } else if (choice === 'write') {
            setPose((p) => ({ ...p, gesture: 'write_note', checkingNotes: true, sippingWater: false, eyeOffsetY: 2.5, headTiltDeg: 3 }));
          } else if (choice === 'chin') {
            setPose((p) => ({ ...p, gesture: 'chin_touch', checkingNotes: false, sippingWater: false, headTiltDeg: -3, eyeOffsetX: rand(-1, 1) }));
          } else if (choice === 'sip') {
            setPose((p) => ({ ...p, gesture: 'none', sippingWater: true, checkingNotes: false, headTiltDeg: -2 }));
            window.setTimeout(() => !cancelled && setPose((p) => ({ ...p, sippingWater: false })), 1800);
          } else {
            setPose((p) => ({ ...p, gesture: 'steepled', checkingNotes: false, eyeOffsetX: rand(-2.2, 2.2), eyeOffsetY: rand(-1, 1) }));
          }
        } else if (activity === 'thinking') {
          setPose((p) => ({
            ...p,
            gesture: Math.random() < 0.5 ? 'chin_touch' : 'steepled',
            eyeOffsetX: rand(-2, 2),
            eyeOffsetY: -2,
            headTiltDeg: rand(-4, 4),
            checkingNotes: Math.random() < 0.3,
          }));
        } else {
          // Idle micro life
          const idleChoice = pickWeighted<string>([
            ['subtle', 45],
            ['notes', isFormalJudge ? 20 : 8],
            ['tilt', 20],
            ['shrug_warm', 10],
            ['wave', isFormalJudge ? 0 : 12],
          ]);
          setPose((p) => ({
            ...p,
            gesture: idleChoice === 'notes' ? 'write_note' : idleChoice === 'wave' ? 'wave' : idleChoice === 'shrug_warm' ? 'steepled' : 'none',
            checkingNotes: idleChoice === 'notes',
            headTiltDeg: idleChoice === 'tilt' ? rand(-3.5, 3.5) : rand(-1.5, 1.5),
            eyeOffsetX: rand(-2, 2),
            eyeOffsetY: idleChoice === 'notes' ? 2.5 : rand(-1, 1),
            browLift: rand(0, 1.5),
            shoulderShiftY: rand(-1.5, 1.5),
            sippingWater: false,
          }));
        }

        step();
      }, Math.round(delay));
    };

    step();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activity, emotion, isFormalJudge, reducedMotion]);

  return pose;
}
