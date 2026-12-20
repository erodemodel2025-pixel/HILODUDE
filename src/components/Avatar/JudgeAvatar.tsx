import type { AvatarActivity, AvatarEmotion, HandGesture, JudgeId, Viseme } from '@/src/types';
import { useProceduralAvatar } from './GestureScheduler';

interface JudgeAvatarProps {
  judgeId: JudgeId;
  activity: AvatarActivity;
  emotion: AvatarEmotion;
  viseme: Viseme;
  micLevel?: number;
  micPeak?: boolean;
  reducedMotion?: boolean;
}

function renderMouth(viseme: Viseme, emotion: AvatarEmotion, isSpeaking: boolean) {
  const smileCurve = emotion === 'pleased' || emotion === 'happy' || emotion === 'encouraging';
  const concerned = emotion === 'concerned';

  if (!isSpeaking) {
    if (smileCurve) {
      return <path d="M 88 119 Q 100 128 112 119" stroke="#6B3A2E" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
    }
    if (concerned) {
      return <path d="M 90 123 Q 100 119 110 123" stroke="#6B3A2E" strokeWidth="2.6" fill="none" strokeLinecap="round" />;
    }
    if (emotion === 'thoughtful') {
      return <path d="M 91 121 Q 100 120 109 122" stroke="#6B3A2E" strokeWidth="2.5" fill="none" strokeLinecap="round" />;
    }
    return <path d="M 89 120 Q 100 124 111 120" stroke="#6B3A2E" strokeWidth="2.6" fill="none" strokeLinecap="round" />;
  }

  switch (viseme) {
    case 'aa':
      return (
        <g>
          <ellipse cx="100" cy="121" rx="9" ry="7.5" fill="#4A1D1F" />
          <path d="M 93 116 Q 100 118 107 116" stroke="#FFFFFF" strokeWidth="2.2" fill="none" />
          <ellipse cx="100" cy="125.5" rx="5.5" ry="2.8" fill="#C9646B" />
        </g>
      );
    case 'ee':
      return (
        <g>
          <rect x="89" y="117" width="22" height="7.5" rx="3.8" fill="#4A1D1F" />
          <line x1="91" y1="119.5" x2="109" y2="119.5" stroke="#F8FAFC" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'oo':
      return <ellipse cx="100" cy="121" rx="5.5" ry="6.2" fill="#4A1D1F" stroke="#7A4436" strokeWidth="1.4" />;
    case 'fv':
      return (
        <g>
          <path d="M 90 120 Q 100 124 110 120" stroke="#4A1D1F" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <line x1="93" y1="119.5" x2="107" y2="119.5" stroke="#FFFFFF" strokeWidth="1.9" />
        </g>
      );
    case 'mbp':
      return <path d="M 89 121 L 111 121" stroke="#6B3A2E" strokeWidth="3.2" strokeLinecap="round" />;
    default:
      return <path d="M 90 120 Q 100 125 110 120" stroke="#6B3A2E" strokeWidth="2.6" fill="none" strokeLinecap="round" />;
  }
}

function renderHand(gesture: HandGesture, skin: string, suit: string) {
  const handTransform = (() => {
    switch (gesture) {
      case 'open_palm':
        return { x: 145, y: 176, rot: -18, fingers: 'open' };
      case 'count_one':
        return { x: 142, y: 162, rot: -10, fingers: 'one' };
      case 'count_two':
        return { x: 142, y: 162, rot: -6, fingers: 'two' };
      case 'count_three':
        return { x: 142, y: 160, rot: -4, fingers: 'three' };
      case 'point':
        return { x: 144, y: 166, rot: -20, fingers: 'point' };
      case 'shrug':
        return { x: 152, y: 175, rot: -32, fingers: 'open' };
      case 'thumbs_up':
        return { x: 140, y: 168, rot: 0, fingers: 'thumb' };
      case 'clap':
        return { x: 112, y: 184, rot: 14, fingers: 'open' };
      case 'wave':
        return { x: 148, y: 150, rot: -18, fingers: 'open' };
      case 'go_on_roll':
        return { x: 138, y: 176, rot: -28, fingers: 'open' };
      case 'steepled':
        return { x: 112, y: 188, rot: 22, fingers: 'steeple' };
      case 'chin_touch':
        return { x: 115, y: 132, rot: 24, fingers: 'chin' };
      case 'write_note':
        return { x: 130, y: 210, rot: 35, fingers: 'pen' };
      case 'raise_pause':
        return { x: 144, y: 156, rot: -6, fingers: 'open' };
      default:
        return null;
    }
  })();

  if (!handTransform) return null;
  const { x, y, rot, fingers } = handTransform;

  return (
    <g
      style={{
        transition: 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)',
        transformOrigin: '146px 214px',
      }}
    >
      {/* Forearm sleeve */}
      <line x1="152" y1="212" x2={x} y2={y + 10} stroke={suit} strokeWidth="20" strokeLinecap="round" />
      <line x1="152" y1="212" x2={x} y2={y + 10} stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.14" strokeLinecap="round" />
      {/* Wrist cuff */}
      <circle cx={x} cy={y + 9} r="8" fill="#F1F5F9" />
      {/* Hand base */}
      <g transform={`translate(${x}, ${y}) rotate(${rot})`}>
        <ellipse cx="0" cy="0" rx="8.5" ry="9" fill={skin} stroke="#6E4432" strokeWidth="1" />
        {fingers === 'open' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-8" y="-14" width="3.2" height="10" rx="1.6" />
            <rect x="-4" y="-17" width="3.2" height="13" rx="1.6" />
            <rect x="0.2" y="-18" width="3.2" height="14" rx="1.6" />
            <rect x="4.2" y="-15" width="3.2" height="11" rx="1.6" />
            <rect x="7.4" y="-6" width="3.2" height="8" rx="1.6" transform="rotate(32 8 -4)" />
          </g>
        )}
        {fingers === 'one' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-1.5" y="-19" width="3.5" height="15" rx="1.8" />
          </g>
        )}
        {fingers === 'two' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-4.5" y="-18" width="3.4" height="14" rx="1.7" transform="rotate(-8 -3 -12)" />
            <rect x="1.5" y="-18" width="3.4" height="14" rx="1.7" transform="rotate(8 3 -12)" />
          </g>
        )}
        {fingers === 'three' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-6" y="-16" width="3.1" height="12" rx="1.5" />
            <rect x="-1.5" y="-18" width="3.1" height="14" rx="1.5" />
            <rect x="3" y="-16" width="3.1" height="12" rx="1.5" />
          </g>
        )}
        {fingers === 'point' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-1.5" y="-18" width="3.4" height="14" rx="1.7" transform="rotate(-12)" />
          </g>
        )}
        {fingers === 'thumb' && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-1.5" y="-16" width="4.2" height="11" rx="2" />
          </g>
        )}
        {fingers === 'pen' && (
          <g>
            <line x1="-10" y1="6" x2="12" y2="-10" stroke="#1E3A8A" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="-10" y1="6" x2="-12" y2="8" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}
        {(fingers === 'chin' || fingers === 'steeple') && (
          <g fill={skin} stroke="#6E4432" strokeWidth="0.9">
            <rect x="-4" y="-14" width="3.2" height="10" rx="1.6" />
            <rect x="0.5" y="-15" width="3.2" height="11" rx="1.6" />
          </g>
        )}
      </g>
    </g>
  );
}

export function JudgeAvatar({
  judgeId,
  activity,
  emotion,
  viseme,
  micLevel = 0,
  micPeak = false,
  reducedMotion = false,
}: JudgeAvatarProps) {
  const pose = useProceduralAvatar(activity, emotion, micLevel, micPeak, true, reducedMotion);

  const skin = judgeId === 'judge_male' ? '#D69E74' : judgeId === 'judge_female' ? '#C98E66' : '#C48A62';
  const skinDark = '#A9714E';
  const hair = judgeId === 'judge_prof' ? '#CBD5E1' : '#1E293B';
  const suit = judgeId === 'judge_male' ? '#1E293B' : judgeId === 'judge_female' ? '#3B1D38' : '#292524';
  const lapel = judgeId === 'judge_male' ? '#0F172A' : judgeId === 'judge_female' ? '#581C4F' : '#44403C';
  const tieOrDupatta = judgeId === 'judge_male' ? '#8B1E2D' : judgeId === 'judge_female' ? '#B45309' : '#0F4C5C';

  const isSpeaking = activity === 'speaking';
  const scaleLean = 1 + pose.leanForward * 0.045;

  return (
    <div
      className="relative flex items-end justify-center select-none pointer-events-none"
      style={{
        transform: `scale(${scaleLean}) translateY(${pose.leanForward * -4}px)`,
        transition: 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <svg viewBox="0 0 200 245" className="w-60 h-[290px] sm:w-72 sm:h-[345px] md:w-80 md:h-[375px] drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]" aria-hidden="true">
        <defs>
          <radialGradient id="judgeSkinGrad" cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor={skin} />
            <stop offset="100%" stopColor={skinDark} />
          </radialGradient>
          <linearGradient id="suitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={suit} />
            <stop offset="100%" stopColor="#090D16" />
          </linearGradient>
        </defs>

        {/* Chair leather headrest peeking behind */}
        <rect x="44" y="34" width="112" height="175" rx="22" fill="#2A1B14" stroke="#4A2F22" strokeWidth="3" />
        <rect x="52" y="42" width="96" height="158" rx="16" fill="#35221A" />

        {/* Torso + Breathing */}
        <g
          style={{
            transform: `translateY(${pose.shoulderShiftY}px) scaleY(${pose.breathScale})`,
            transformOrigin: '100px 235px',
            transition: 'transform 0.35s ease',
          }}
        >
          {/* Broad formal shoulders */}
          <path d="M 22 245 C 24 190 48 162 100 162 C 152 162 176 190 178 245 Z" fill="url(#suitGrad)" />
          {/* Shirt / Blouse V */}
          <polygon points="82,162 118,162 100,224" fill="#F8FAFC" />
          {/* Blazer lapels */}
          <polygon points="78,162 100,220 62,190" fill={lapel} />
          <polygon points="122,162 100,220 138,190" fill={lapel} />

          {/* Judge-specific attire accents */}
          {judgeId === 'judge_male' && (
            <g>
              <polygon points="96,170 104,170 107,212 100,222 93,212" fill={tieOrDupatta} />
              <rect x="94.5" y="165" width="11" height="8" rx="2" fill="#6E1420" />
              {/* Pocket square */}
              <polygon points="129,199 144,199 138,191" fill="#E2E8F0" />
            </g>
          )}
          {judgeId === 'judge_female' && (
            <g>
              {/* Crisp saree/blazer border drape & pearl studs */}
              <path d="M 74 164 L 136 242 L 118 245 L 62 174 Z" fill={tieOrDupatta} opacity="0.9" />
              <path d="M 74 164 L 136 242" stroke="#FDE68A" strokeWidth="2.4" opacity="0.85" />
              <circle cx="100" cy="176" r="2.2" fill="#F8FAFC" />
              <circle cx="91" cy="173" r="1.9" fill="#F8FAFC" />
              <circle cx="109" cy="173" r="1.9" fill="#F8FAFC" />
            </g>
          )}
          {judgeId === 'judge_prof' && (
            <g>
              <polygon points="96,170 104,170 106,214 100,224 94,214" fill={tieOrDupatta} />
              <rect x="95" y="165" width="10" height="8" rx="2" fill="#0B3B47" />
              <circle cx="136" cy="200" r="2.5" fill="#F59E0B" />
            </g>
          )}

          {/* Neck */}
          <rect x="86" y="138" width="28" height="30" rx="10" fill={skinDark} />
        </g>

        {/* Head group */}
        <g
          style={{
            transform: `translateY(${pose.headNodOffset}px) rotate(${pose.headTiltDeg}deg)`,
            transformOrigin: '100px 145px',
            transition: 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Ears */}
          <ellipse cx="60" cy="96" rx="7" ry="11" fill={skinDark} />
          <ellipse cx="140" cy="96" rx="7" ry="11" fill={skinDark} />
          {judgeId === 'judge_female' && (
            <g>
              <circle cx="59" cy="107" r="3" fill="#FDE68A" stroke="#B45309" strokeWidth="0.8" />
              <circle cx="141" cy="107" r="3" fill="#FDE68A" stroke="#B45309" strokeWidth="0.8" />
            </g>
          )}

          {/* Hair back (female neat bun) */}
          {judgeId === 'judge_female' && (
            <circle cx="100" cy="54" r="24" fill="#18181B" />
          )}

          {/* Face oval */}
          <rect x="63" y="42" width="74" height="98" rx="36" fill="url(#judgeSkinGrad)" />

          {/* Subtle nose & cheekbones */}
          <path d="M 100 88 L 97 104 Q 100 107 104 104" stroke="#8C593A" strokeWidth="1.9" fill="none" strokeLinecap="round" />
          <ellipse cx="78" cy="106" rx="8" ry="4" fill="#B91C1C" opacity="0.09" />
          <ellipse cx="122" cy="106" rx="8" ry="4" fill="#B91C1C" opacity="0.09" />

          {/* Hair front */}
          {judgeId === 'judge_male' && (
            <path d="M 62 78 C 60 36 140 36 138 78 C 132 58 112 52 96 54 C 82 55 70 62 62 78 Z" fill={hair} />
          )}
          {judgeId === 'judge_female' && (
            <g>
              <path d="M 61 86 C 58 38 142 38 139 86 C 134 58 106 50 100 56 C 94 50 66 58 61 86 Z" fill="#18181B" />
              {/* Small neat bindi */}
              <circle cx="100" cy="76" r="2.2" fill="#991B1B" />
            </g>
          )}
          {judgeId === 'judge_prof' && (
            <g>
              <path d="M 61 84 C 60 44 78 44 82 56 C 88 46 112 46 118 56 C 122 44 140 44 139 84 C 134 62 118 50 100 50 C 82 50 66 62 61 84 Z" fill={hair} />
              {/* Distinguished salt-and-pepper moustache */}
              <path d="M 86 112 Q 100 106 114 112 Q 108 117 100 114 Q 92 117 86 112 Z" fill="#94A3B8" />
            </g>
          )}

          {/* Eyebrows */}
          <g style={{ transform: `translateY(${-pose.browLift}px)`, transition: 'transform 0.25s ease' }}>
            <path
              d={emotion === 'concerned' ? 'M 75 80 Q 83 76 91 81' : 'M 75 79 Q 83 75 91 79'}
              stroke={judgeId === 'judge_prof' ? '#64748B' : '#1E293B'}
              strokeWidth="3.2"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={emotion === 'concerned' ? 'M 109 81 Q 117 76 125 80' : 'M 109 79 Q 117 75 125 79'}
              stroke={judgeId === 'judge_prof' ? '#64748B' : '#1E293B'}
              strokeWidth="3.2"
              fill="none"
              strokeLinecap="round"
            />
          </g>

          {/* Eyes */}
          {pose.blink ? (
            <g stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" fill="none">
              <path d="M 76 90 Q 83 94 90 90" />
              <path d="M 110 90 Q 117 94 124 90" />
            </g>
          ) : (
            <g>
              <ellipse cx="83" cy="90" rx="6.6" ry="5.1" fill="#FFFFFF" />
              <ellipse cx="117" cy="90" rx="6.6" ry="5.1" fill="#FFFFFF" />
              <circle cx={83 + pose.eyeOffsetX} cy={90 + pose.eyeOffsetY} r="3.2" fill="#1F2937" />
              <circle cx={117 + pose.eyeOffsetX} cy={90 + pose.eyeOffsetY} r="3.2" fill="#1F2937" />
              <circle cx={84.2 + pose.eyeOffsetX} cy={88.8 + pose.eyeOffsetY} r="1.1" fill="#FFFFFF" />
              <circle cx={118.2 + pose.eyeOffsetX} cy={88.8 + pose.eyeOffsetY} r="1.1" fill="#FFFFFF" />
            </g>
          )}

          {/* Glasses for senior professor */}
          {judgeId === 'judge_prof' && (
            <g fill="none" stroke="#B45309" strokeWidth="1.9">
              <rect x="73" y="83" width="20" height="14" rx="4" />
              <rect x="107" y="83" width="20" height="14" rx="4" />
              <line x1="93" y1="90" x2="107" y2="90" />
            </g>
          )}

          {/* Mouth with 6-viseme lip sync */}
          {renderMouth(viseme, emotion, isSpeaking)}
        </g>

        {/* Sipping water glass occasional prop */}
        {pose.sippingWater && (
          <g>
            <polygon points="100,118 114,118 111,148 103,148" fill="#BAE6FD" fillOpacity="0.65" stroke="#E0F2FE" strokeWidth="1.4" />
            <ellipse cx="107" cy="133" rx="4" ry="2" fill="#7DD3FC" opacity="0.7" />
          </g>
        )}

        {/* Articulated right hand performing 12+ gestures */}
        {renderHand(pose.gesture, skin, suit)}
        {/* Mirror left hand when clapping / steepled / shrugging */}
        {(pose.gesture === 'clap' || pose.gesture === 'steepled' || pose.gesture === 'shrug') && (
          <g transform="translate(200, 0) scale(-1, 1)">
            {renderHand(pose.gesture, skin, suit)}
          </g>
        )}
      </svg>
    </div>
  );
}
