import type { AvatarActivity, AvatarEmotion, BuddyId, CustomBuddyAsset, Viseme } from '@/src/types';
import { BUDDIES } from '@/src/constants/config';
import { useProceduralAvatar } from './GestureScheduler';

interface BuddyAvatarProps {
  buddyId: BuddyId;
  activity?: AvatarActivity;
  emotion?: AvatarEmotion;
  viseme?: Viseme;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  customBuddies?: CustomBuddyAsset[];
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-14 h-14',
  md: 'w-24 h-24',
  lg: 'w-32 h-32',
  xl: 'w-44 h-44',
};

export function BuddyAvatar({
  buddyId,
  activity = 'idle',
  emotion = 'happy',
  size = 'lg',
  customBuddies = [],
  className = '',
}: BuddyAvatarProps) {
  const pose = useProceduralAvatar(activity, emotion, 0, false, false, false);
  const custom = customBuddies.find((c) => c.buddyId === buddyId && c.imageUrl);
  const meta = BUDDIES[buddyId] || BUDDIES.balu;

  if (custom?.imageUrl) {
    return (
      <div className={`${SIZE_MAP[size]} relative rounded-3xl overflow-hidden shadow-lg buddy-float bg-white/80 ${className}`}>
        <img src={custom.imageUrl} alt={meta.name} className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} relative flex items-center justify-center select-none ${
        emotion === 'happy' || activity === 'speaking' ? 'buddy-bounce' : 'buddy-float'
      } ${className}`}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-md" aria-label={meta.name}>
        <defs>
          <radialGradient id={`bg_${buddyId}`} cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor={meta.secondaryColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={meta.primaryColor} stopOpacity="0.14" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="54" fill={`url(#bg_${buddyId})`} />

        <g style={{ transform: `rotate(${pose.headTiltDeg * 1.4}deg)`, transformOrigin: '60px 80px', transition: 'transform 0.35s ease' }}>
          {/* Balu — Jungle Bear */}
          {buddyId === 'balu' && (
            <g>
              <circle cx="34" cy="34" r="14" fill="#8B5E3C" />
              <circle cx="86" cy="34" r="14" fill="#8B5E3C" />
              <circle cx="34" cy="34" r="7" fill="#D4A373" />
              <circle cx="86" cy="34" r="7" fill="#D4A373" />
              <circle cx="60" cy="62" r="34" fill="#8B5E3C" />
              <ellipse cx="60" cy="72" rx="18" ry="14" fill="#E6C29F" />
              <ellipse cx="60" cy="66" rx="6" ry="4" fill="#2B1B12" />
            </g>
          )}

          {/* Web Wing — Rooftop Sprinter */}
          {buddyId === 'web_wing' && (
            <g>
              <ellipse cx="60" cy="62" rx="31" ry="34" fill="#DC2626" />
              <path d="M 32 54 L 88 54 M 60 28 L 60 94 M 36 38 L 84 82 M 84 38 L 36 82" stroke="#7F1D1D" strokeWidth="1.2" opacity="0.5" />
              <path d="M 38 56 Q 48 48 56 58 Q 48 64 38 56 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
              <path d="M 82 56 Q 72 48 64 58 Q 72 64 82 56 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
              <path d="M 40 94 C 48 88 72 88 80 94 L 84 106 L 36 106 Z" fill="#1D4ED8" />
            </g>
          )}

          {/* Shadow Kid — Stealthy Night Ninja */}
          {buddyId === 'shadow_kid' && (
            <g>
              <circle cx="60" cy="60" r="33" fill="#1E293B" />
              <path d="M 27 46 L 93 46 L 90 56 L 30 56 Z" fill="#4F46E5" />
              <path d="M 90 50 L 106 42 L 103 54 L 91 55 Z" fill="#38BDF8" />
              <rect x="33" y="57" width="54" height="17" rx="8" fill="#E2B48D" />
              <path d="M 35 90 L 85 90 L 88 106 L 32 106 Z" fill="#312E81" />
            </g>
          )}

          {/* Captain Shield — Brave Team Leader */}
          {buddyId === 'captain_shield' && (
            <g>
              <circle cx="60" cy="60" r="33" fill="#1E40AF" />
              <path d="M 32 62 C 32 82 44 93 60 93 C 76 93 88 82 88 62 Z" fill="#E2B48D" />
              <text x="60" y="45" textAnchor="middle" fill="#F8FAFC" fontWeight="800" fontSize="14">C</text>
              {/* Tiny side shield */}
              <circle cx="94" cy="84" r="14" fill="#DC2626" stroke="#FFFFFF" strokeWidth="2.5" />
              <circle cx="94" cy="84" r="7" fill="#1E40AF" />
              <circle cx="94" cy="84" r="3" fill="#F8FAFC" />
            </g>
          )}

          {/* Iron Spark — Cool Tech Inventor */}
          {buddyId === 'iron_spark' && (
            <g>
              <rect x="30" y="28" width="60" height="64" rx="22" fill="#B91C1C" />
              <path d="M 40 38 L 80 38 L 76 82 L 44 82 Z" fill="#F59E0B" />
              <rect x="43" y="54" width="14" height="6" rx="3" fill="#7DD3FC" />
              <rect x="63" y="54" width="14" height="6" rx="3" fill="#7DD3FC" />
              <circle cx="60" cy="98" r="8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
            </g>
          )}

          {/* Sorcerer Mia — Magical Book Wizard */}
          {buddyId === 'sorcerer_mia' && (
            <g>
              <polygon points="60,8 26,48 94,48" fill="#7C3AED" />
              <ellipse cx="60" cy="48" rx="40" ry="8" fill="#5B21B6" />
              <circle cx="60" cy="30" r="4" fill="#FDE047" />
              <circle cx="60" cy="68" r="28" fill="#F0C8A0" />
              <path d="M 32 62 C 30 82 36 96 42 98 L 40 66 Z" fill="#EC4899" opacity="0.85" />
              <path d="M 88 62 C 90 82 84 96 78 98 L 80 66 Z" fill="#EC4899" opacity="0.85" />
            </g>
          )}

          {/* Robo-Buddy — Friendly Helper */}
          {buddyId === 'robo_buddy' && (
            <g>
              <line x1="60" y1="16" x2="60" y2="30" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
              <circle cx="60" cy="14" r="6" fill="#2DD4BF" />
              <rect x="26" y="30" width="68" height="58" rx="18" fill="#0D9488" />
              <rect x="34" y="42" width="52" height="34" rx="10" fill="#0F172A" />
              <rect x="44" y="90" width="32" height="14" rx="6" fill="#334155" />
            </g>
          )}

          {/* Dino Dash — Peppy Green Dino */}
          {buddyId === 'dino_dash' && (
            <g>
              <polygon points="48,22 56,36 40,36" fill="#FACC15" />
              <polygon points="62,18 70,32 54,32" fill="#FACC15" />
              <polygon points="74,24 82,38 66,38" fill="#FACC15" />
              <circle cx="60" cy="64" r="32" fill="#15803D" />
              <ellipse cx="60" cy="76" rx="20" ry="13" fill="#86EFAC" />
            </g>
          )}

          {/* Shared expressive eyes & smile (except masked Web Wing / Iron Spark) */}
          {buddyId !== 'web_wing' && buddyId !== 'iron_spark' && (
            <g>
              {pose.blink ? (
                <g stroke={buddyId === 'robo_buddy' ? '#2DD4BF' : '#1E293B'} strokeWidth="3.2" strokeLinecap="round" fill="none">
                  <path d="M 43 59 Q 48 63 53 59" />
                  <path d="M 67 59 Q 72 63 77 59" />
                </g>
              ) : (
                <g>
                  <circle cx="48" cy={buddyId === 'shadow_kid' ? 65 : 59} r="4.6" fill={buddyId === 'robo_buddy' ? '#2DD4BF' : '#1E293B'} />
                  <circle cx="72" cy={buddyId === 'shadow_kid' ? 65 : 59} r="4.6" fill={buddyId === 'robo_buddy' ? '#2DD4BF' : '#1E293B'} />
                  <circle cx="49.5" cy={buddyId === 'shadow_kid' ? 63.5 : 57.5} r="1.6" fill="#FFFFFF" />
                  <circle cx="73.5" cy={buddyId === 'shadow_kid' ? 63.5 : 57.5} r="1.6" fill="#FFFFFF" />
                </g>
              )}
              {buddyId !== 'shadow_kid' && (
                <path
                  d={emotion === 'happy' ? 'M 49 74 Q 60 85 71 74' : 'M 51 75 Q 60 81 69 75'}
                  stroke={buddyId === 'robo_buddy' ? '#2DD4BF' : '#3B2314'}
                  strokeWidth="3.2"
                  fill="none"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}
        </g>

        {/* Cheerful little waving hand when greeting */}
        {pose.gesture === 'wave' && (
          <circle cx="100" cy="48" r="7.5" fill={meta.secondaryColor} stroke={meta.primaryColor} strokeWidth="2" />
        )}
      </svg>
    </div>
  );
}
