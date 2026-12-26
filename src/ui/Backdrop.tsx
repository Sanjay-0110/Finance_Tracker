/** The light bands and gold glow that the glass panels blur. */
export const Backdrop = () => (
  <svg aria-hidden="true" viewBox="0 0 1440 1080" preserveAspectRatio="xMidYMid slice" className="fixed inset-0 -z-10 size-full">
    <defs>
      <linearGradient id="ga" gradientUnits="userSpaceOnUse" x1="240" y1="260" x2="700" y2="600">
        <stop offset="0" stopColor="#06352A" stopOpacity="0" /><stop offset=".7" stopColor="#0E9A70" /><stop offset="1" stopColor="#3FC79C" />
      </linearGradient>
      <linearGradient id="gb" gradientUnits="userSpaceOnUse" x1="640" y1="420" x2="1120" y2="760">
        <stop offset="0" stopColor="#05281F" stopOpacity="0" /><stop offset=".75" stopColor="#0B7A5A" /><stop offset="1" stopColor="#35C298" />
      </linearGradient>
      <radialGradient id="gc"><stop offset="0" stopColor="#F2B233" stopOpacity=".8" /><stop offset="1" stopColor="#F2B233" stopOpacity="0" /></radialGradient>
    </defs>
    <path fill="url(#gb)" d="M420 1080 C760 860 860 330 1330 0 L1560 0 C1230 330 1120 800 900 1080 Z" />
    <path fill="url(#ga)" d="M-160 760 C260 560 420 120 800 -80 L1130 -80 C760 220 620 660 230 1120 L-160 1120 Z" />
    <ellipse cx="1330" cy="960" rx="520" ry="380" fill="url(#gc)" />
  </svg>
);
