export function FluidHeroBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Top-right soft Deep Teal organic blob */}
      <div
        className="animate-fluid-blob absolute -right-24 -top-24 h-80 w-80 opacity-[0.09] sm:h-[420px] sm:w-[420px]"
        style={{
          background: 'radial-gradient(circle at 35% 35%, #013230 0%, rgba(1, 50, 48, 0.25) 65%, transparent 100%)',
        }}
      />
      {/* Bottom-left soft Orange + Cream organic blob */}
      <div
        className="animate-fluid-blob-slow absolute -bottom-24 -left-24 h-72 w-72 opacity-[0.14] sm:h-96 sm:w-96"
        style={{
          background: 'radial-gradient(circle at 50% 50%, #FF6A1F 0%, rgba(243, 235, 221, 0.4) 70%, transparent 100%)',
        }}
      />
      {/* Floating subtle water droplet accents */}
      <div className="animate-fluid-float absolute left-[12%] top-20 hidden h-3 w-3 rounded-full bg-accent/30 lg:block" />
      <div className="animate-fluid-float absolute right-[16%] top-32 hidden h-4 w-4 rounded-full border border-teal-deep/20 bg-white/70 lg:block" />

      {/* Flowing bottom SVG wave */}
      <svg
        viewBox="0 0 1440 96"
        fill="none"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-12 w-full sm:h-16"
      >
        <path
          d="M0,48 C240,92 480,12 720,48 C960,84 1200,18 1440,52 L1440,96 L0,96 Z"
          fill="#F3EBDD"
        />
      </svg>
    </div>
  );
}

export function FluidWaveDivider({
  fill = '#FFFFFF',
  flip = false,
}: {
  fill?: string;
  flip?: boolean;
}) {
  return (
    <div
      className={`pointer-events-none w-full overflow-hidden leading-none ${flip ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 72"
        fill="none"
        preserveAspectRatio="none"
        className="block h-8 w-full sm:h-12"
      >
        <path
          d="M0,36 C320,76 640,0 960,36 C1160,58 1320,24 1440,18 L1440,72 L0,72 Z"
          fill={fill}
        />
      </svg>
    </div>
  );
}

export function FluidAuthBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div
        className="animate-fluid-blob absolute -left-24 top-16 h-72 w-72 opacity-[0.08] sm:h-96 sm:w-96"
        style={{
          background: 'radial-gradient(circle, #013230 0%, transparent 72%)',
        }}
      />
      <div
        className="animate-fluid-blob-slow absolute -right-24 bottom-12 h-72 w-72 opacity-[0.11] sm:h-96 sm:w-96"
        style={{
          background: 'radial-gradient(circle, #FF6A1F 0%, transparent 72%)',
        }}
      />
    </div>
  );
}
