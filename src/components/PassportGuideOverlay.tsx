import type { PresetId } from '../types/photo';

interface PassportGuideOverlayProps {
  presetId: PresetId;
  compact?: boolean;
}

/**
 * Renders regulation-aligned head-size, eye-level, and center-axis guides.
 * - Korean passport (3.5x4.5cm): head height 3.2~3.6cm (71%~80% of 4.5cm)
 * - US Visa (5x5cm): head height 50%~69%, eye level 31%~44% from top
 */
export function PassportGuideOverlay({ presetId, compact = false }: PassportGuideOverlayProps) {
  const isVisa = presetId === 'visa-us';
  const isHalf = presetId === 'half-card';

  if (isHalf) {
    return (
      <svg
        viewBox="0 0 100 133.33"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Vertical center line */}
        <line x1="50" y1="0" x2="50" y2="133.33" stroke="rgba(56, 189, 248, 0.7)" strokeWidth="0.6" strokeDasharray="2.5 2.5" />
        {/* Eye line */}
        <line x1="8" y1="54" x2="92" y2="54" stroke="rgba(56, 189, 248, 0.7)" strokeWidth="0.6" strokeDasharray="2.5 2.5" />
        {/* Soft face oval */}
        <ellipse
          cx="50"
          cy="56"
          rx="23"
          ry="31"
          fill="none"
          stroke="rgba(255, 255, 255, 0.75)"
          strokeWidth="0.8"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (isVisa) {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Top crown band */}
        <rect x="0" y="8" width="100" height="8" fill="rgba(16, 185, 129, 0.16)" />
        {/* Chin band */}
        <rect x="0" y="68" width="100" height="9" fill="rgba(16, 185, 129, 0.16)" />
        {/* Eye level band (31% ~ 44% from top) */}
        <line x1="10" y1="38" x2="90" y2="38" stroke="rgba(56, 189, 248, 0.85)" strokeWidth="0.7" strokeDasharray="2.5 2" />
        {/* Center line */}
        <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(56, 189, 248, 0.6)" strokeWidth="0.6" strokeDasharray="2 2" />
        {/* Head oval */}
        <ellipse
          cx="50"
          cy="43"
          rx="21"
          ry="29"
          fill="none"
          stroke="rgba(16, 185, 129, 0.9)"
          strokeWidth="0.9"
          strokeDasharray="3 2"
        />
        {!compact && (
          <>
            <text x="4" y="13.5" fill="#A7F3D0" fontSize="3.4" fontWeight="600">정수리 범위</text>
            <text x="4" y="36.2" fill="#BAE6FD" fontSize="3.4" fontWeight="600">눈높이</text>
            <text x="4" y="74" fill="#A7F3D0" fontSize="3.4" fontWeight="600">턱 끝 범위</text>
          </>
        )}
      </svg>
    );
  }

  // Korean passport & ID card (3.5 x 4.5 cm -> viewBox 100 x 128.57)
  return (
    <svg
      viewBox="0 0 100 128.57"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {/* Crown allowable band (~7% to 13% from top) */}
      <rect x="0" y="9" width="100" height="8" fill="rgba(16, 185, 129, 0.18)" />
      <line x1="0" y1="9" x2="100" y2="9" stroke="rgba(16, 185, 129, 0.7)" strokeWidth="0.6" />
      <line x1="0" y1="17" x2="100" y2="17" stroke="rgba(16, 185, 129, 0.55)" strokeWidth="0.5" strokeDasharray="2 2" />

      {/* Chin allowable band (~81% to 88% from top -> 3.2~3.6cm span) */}
      <rect x="0" y="104" width="100" height="9" fill="rgba(16, 185, 129, 0.18)" />
      <line x1="0" y1="104" x2="100" y2="104" stroke="rgba(16, 185, 129, 0.55)" strokeWidth="0.5" strokeDasharray="2 2" />
      <line x1="0" y1="113" x2="100" y2="113" stroke="rgba(16, 185, 129, 0.7)" strokeWidth="0.6" />

      {/* Eye horizontal guide (~44% from top) */}
      <line x1="8" y1="56.5" x2="92" y2="56.5" stroke="rgba(56, 189, 248, 0.85)" strokeWidth="0.7" strokeDasharray="2.5 2" />

      {/* Vertical center axis */}
      <line x1="50" y1="0" x2="50" y2="128.57" stroke="rgba(56, 189, 248, 0.6)" strokeWidth="0.6" strokeDasharray="2 2" />

      {/* Head proportion oval */}
      <ellipse
        cx="50"
        cy="60.5"
        rx="24.5"
        ry="46.5"
        fill="none"
        stroke="rgba(16, 185, 129, 0.85)"
        strokeWidth="0.9"
        strokeDasharray="3.2 2"
      />

      {!compact && (
        <>
          <text x="3.5" y="14.5" fill="#A7F3D0" fontSize="3.8" fontWeight="600">정수리</text>
          <text x="3.5" y="54.2" fill="#BAE6FD" fontSize="3.8" fontWeight="600">눈높이</text>
          <text x="3.5" y="110" fill="#A7F3D0" fontSize="3.8" fontWeight="600">턱 끝 (3.2~3.6cm)</text>
        </>
      )}
    </svg>
  );
}
