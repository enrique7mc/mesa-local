/** The Local Table mark, redrawn as vector from the team's logo. */
export function Mark({ className, flip }: { className?: string; flip?: boolean }) {
  const pin = flip ? "#fff" : "#d9481f";
  const inside = flip ? "#d9481f" : "#fff";
  return (
    <svg viewBox="0 0 64 80" className={className} aria-hidden>
      <path d="M32 1C14.9 1 1 14.7 1 31.6 1 50 18 63 32 79c14-16 31-29 31-47.4C63 14.7 49.1 1 32 1Z" fill={pin} />
      <circle cx="32" cy="31" r="23.5" fill={inside} />
      <g fill="none" stroke={pin} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M21 19h22l7 9.5H14ZM14 28.5h36v4H14Z" />
        <path d="M28.5 19 26 28.5M35.5 19 38 28.5M18.5 33v13M45.5 33v13M18.5 39h27" />
      </g>
    </svg>
  );
}

export function Logo({ flip }: { flip?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark flip={flip} className="h-12 w-auto" />
      <span className="font-logo text-[26px] leading-none">
        local table
        <span className="mt-1 block text-[13px]">New York</span>
      </span>
    </span>
  );
}

/** A vendor's stall: the sign shows the booth price, the bill shows the real cost. */
export function Stall({ className }: { className?: string }) {
  const stripes = Array.from({ length: 9 }, (_, i) => i);
  return (
    <svg viewBox="0 0 560 480" className={className} role="img" aria-label="A market stall. The sign says $80. The bill on the table says $495.">
      <ellipse cx="280" cy="446" rx="250" ry="14" fill="#b23410" />
      <path d="M78 130h16v312H78zM466 130h16v312h-16z" fill="#12181b" />
      {stripes.map((i) => {
        const top = 92 + (i * 376) / 9;
        const tw = 376 / 9;
        const bot = 46 + i * 52;
        const c = i % 2 ? "#fff" : "#12181b";
        return (
          <g key={i} fill={c}>
            <path d={`M${top} 44h${tw}L${bot + 52} 150H${bot}Z`} />
            <path d={`M${bot} 149.5h52v10a26 26 0 0 1-52 0Z`} />
          </g>
        );
      })}
      {/* Hanging price sign */}
      <path d="M236 178v30M324 178v30" stroke="#12181b" strokeWidth="4" />
      <rect x="206" y="206" width="148" height="74" rx="8" fill="#fff" />
      <text x="280" y="260" textAnchor="middle" fontSize="50" fontWeight="800" fill="#12181b" fontFamily="var(--font-gabarito)">$80</text>
      {/* Table and cloth */}
      <rect x="52" y="336" width="456" height="18" rx="5" fill="#12181b" />
      <path d="M64 354h432v74H64z" fill="#f7f4ec" />
      <path d="M64 416h432v12H64z" fill="#12181b" />
      {/* Loaves, soap, cookies */}
      <g>
        <path d="M84 336c0-30 16-40 40-40s40 10 40 40Z" fill="#f2b56b" />
        <path d="m106 306 8 16M122 303l8 16M138 306l8 16" stroke="#a65a1c" strokeWidth="4" strokeLinecap="round" />
        <path d="M176 312h46v24h-46zM182 290h46v22h-46z" fill="#f7f4ec" stroke="#12181b" strokeWidth="3" />
        {[[400, 320], [432, 320], [464, 320], [416, 294], [448, 294]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="16" fill="#f2b56b" />
            <path d={`M${x - 6} ${y - 4}h.1M${x + 5} ${y - 6}h.1M${x} ${y + 6}h.1`} stroke="#5c2c0c" strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      </g>
      {/* The bill */}
      <g transform="rotate(-4 296 372)">
        <path d="M244 300h104v118l-10.4-8-10.4 8-10.4-8-10.4 8-10.4-8-10.4 8-10.4-8-10.4 8-10.4-8-10.4 8Z" fill="#fff" stroke="#12181b" strokeWidth="3" strokeLinejoin="round" />
        <path d="M256 318h50M256 330h62M256 342h44M328 318h8M328 330h8M328 342h8" stroke="#8b8f90" strokeWidth="4" strokeLinecap="round" />
        <text x="296" y="388" textAnchor="middle" fontSize="38" fontWeight="800" fill="#b23410" fontFamily="var(--font-gabarito)">$495</text>
      </g>
    </svg>
  );
}
