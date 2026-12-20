interface HilodudeLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  inverted?: boolean;
  className?: string;
}

export function HilodudeLogo({
  size = 'md',
  showTagline = false,
  inverted = false,
  className = '',
}: HilodudeLogoProps) {
  const iconSize = size === 'lg' ? 'w-14 h-14 rounded-2xl' : size === 'sm' ? 'w-9 h-9 rounded-xl' : 'w-10 h-10 rounded-xl';
  const svgSize = size === 'lg' ? 'w-8 h-8' : size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const wordSize =
    size === 'lg'
      ? 'text-3xl tracking-tight'
      : size === 'sm'
        ? 'text-base tracking-tight'
        : 'text-lg tracking-tight';

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div
        className={`${iconSize} ${
          inverted
            ? 'bg-white/15 text-white border border-white/25'
            : 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
        } flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 36 36" fill="none" className={svgSize} xmlns="http://www.w3.org/2000/svg">
          {/* Friendly wave hand icon */}
          <path
            d="M11.5 18.5V10.5C11.5 9.4 12.4 8.5 13.5 8.5C14.6 8.5 15.5 9.4 15.5 10.5V16.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 16V7.5C15.5 6.4 16.4 5.5 17.5 5.5C18.6 5.5 19.5 6.4 19.5 7.5V16"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 16V9C19.5 7.9 20.4 7 21.5 7C22.6 7 23.5 7.9 23.5 9V17.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23.5 16.5C23.5 15.4 24.4 14.5 25.5 14.5C26.6 14.5 27.5 15.4 27.5 16.5V21C27.5 26 23.8 29.5 18.8 29.5C14.2 29.5 11 26.8 9.2 22.8L7.6 19.2C7.1 18.1 7.6 16.8 8.7 16.3C9.7 15.9 10.9 16.4 11.4 17.4L12.5 19.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M28.5 8.5C30.3 9.9 31.3 12 31.3 14.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.8"
          />
          <path
            d="M6.8 9.2C5.4 10.8 4.7 12.8 4.8 14.9"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.8"
          />
        </svg>
      </div>
      <div className="leading-tight">
        <span
          className={`font-display font-extrabold ${wordSize} block ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          HILODUDE
        </span>
        {showTagline && (
          <span
            className={`text-[11px] font-medium block ${
              inverted ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Say hi to your next interview.
          </span>
        )}
      </div>
    </div>
  );
}
