// The ginger cat loafing above the Ask Billi panel, from the design.
export function HeroCat({ awake }: { awake: boolean }) {
  return (
    <svg viewBox="0 0 520 340" width="100%" role="img" aria-label="A ginger cat loafing on the shelf" className="block overflow-visible">
      <path className="cat-tail" d="M462 316 C500 340 488 392 480 416 C474 436 450 432 452 414" fill="none" stroke="#F58A1F" strokeWidth="28" strokeLinecap="round" />
      <g className="cat-loaf">
        <path d="M56 340 C30 210 140 138 262 140 C410 142 500 220 484 340 Z" fill="#F58A1F" />
        <path
          d="M300 142 C306 172 296 192 284 204 M352 152 C360 184 350 208 336 222 M402 176 C412 206 402 230 388 244 M444 214 C452 238 446 256 434 268"
          fill="none"
          stroke="#B85A00"
          strokeWidth="13"
          strokeLinecap="round"
        />
      </g>
      <g className="cat-head">
        <path className="cat-ear" d="M196 66 L260 22 L252 110 Z" fill="#F58A1F" />
        <path className="cat-ear" d="M242 72 L246 42 L218 62 Z" fill="#FFD25A" />
        <path d="M66 108 L58 22 L122 64 H196 Q240 72 252 108 C270 188 220 232 159 232 C98 232 48 188 66 108 Z" fill="#F58A1F" />
        <path d="M76 72 L72 42 L100 62 Z" fill="#FFD25A" />
        <path d="M159 66 V98 M134 68 L138 92 M184 68 L180 92" stroke="#B85A00" strokeWidth="10" strokeLinecap="round" />
        <ellipse cx="159" cy="184" rx="46" ry="32" fill="#FFFFFF" />
        <g style={{ opacity: awake ? 0 : 1 }}>
          <path d="M92 136 Q112 152 134 136 M184 136 Q206 152 226 136" fill="none" stroke="#1B2430" strokeWidth="8" strokeLinecap="round" />
        </g>
        <g className="cat-blink" style={{ opacity: awake ? 1 : 0 }}>
          <ellipse cx="113" cy="136" rx="21" ry="19" fill="#FFFFFF" />
          <ellipse cx="205" cy="136" rx="21" ry="19" fill="#FFFFFF" />
          <ellipse cx="113" cy="138" rx="9" ry="15" fill="#1B2430" />
          <ellipse cx="205" cy="138" rx="9" ry="15" fill="#1B2430" />
          <circle cx="117" cy="131" r="4" fill="#FFFFFF" />
          <circle cx="209" cy="131" r="4" fill="#FFFFFF" />
        </g>
        <path d="M147 166 H171 L159 179 Z" fill="#1B2430" />
        <path d="M159 179 Q157 196 140 194 M159 179 Q161 196 178 194" fill="none" stroke="#1B2430" strokeWidth="5" strokeLinecap="round" />
        <path d="M100 176 L28 164 M100 190 L30 198 M218 176 L290 164 M218 190 L288 198" stroke="#1B2430" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M92 340 C88 296 176 296 172 340 Z M178 340 C174 296 262 296 258 340 Z" fill="#FFFFFF" />
    </svg>
  );
}

// A small cat face for profiles and chat.
export function CatFace({ coat, mark, size = 56 }: { coat: string; mark: string; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="block shrink-0">
      <path d="M14 40 L10 6 L38 24 H62 L90 6 L86 40 C94 78 74 94 50 94 C26 94 6 78 14 40 Z" fill={coat} />
      <path d="M50 24 V38 M40 25 L42 35 M60 25 L58 35" stroke={mark} strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="35" cy="54" rx="7" ry="8" fill="#1B2430" />
      <ellipse cx="65" cy="54" rx="7" ry="8" fill="#1B2430" />
      <ellipse cx="50" cy="74" rx="16" ry="11" fill="#FFFFFF" />
      <path d="M45 68 H55 L50 74 Z" fill="#1B2430" />
    </svg>
  );
}

// Billi's own face, shown beside replies in the chat.
export function BilliFace({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="42 37 84 84" width={size} height={size} aria-hidden="true" className="block shrink-0">
      <path d="M51 82 L49 38 L73 54 H95 L119 38 L117 82 C119 107 104 121 84 121 C64 121 49 107 51 82 Z" fill="#F58A1F" />
      <path d="M84 55 V67 M73 56 L75 67 M95 56 L93 67" stroke="#B85A00" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="68" cy="83" r="8.5" fill="#FFFFFF" />
      <circle cx="100" cy="83" r="8.5" fill="#FFFFFF" />
      <circle cx="68" cy="83" r="5" fill="#1B2430" />
      <circle cx="100" cy="83" r="5" fill="#1B2430" />
      <ellipse cx="84" cy="101" rx="15.5" ry="10" fill="#FFFFFF" />
      <path d="M78.5 96 H89.5 L84 102.5 Z" fill="#1B2430" />
    </svg>
  );
}
