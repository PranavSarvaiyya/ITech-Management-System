/**
 * Lightweight Pepper-style SVG Donut Card with center Total and right-side legend.
 */
export default function DonutCard({ title, total, segments }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const sum = segments.reduce((acc, seg) => acc + seg.value, 0);

  let cumulativePercent = 0;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title}</h3>

      <div className="flex items-center gap-5">
        {/* SVG Donut */}
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 100 100" className="-rotate-90 h-full w-full">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="transparent"
              stroke="#E2E8F0"
              strokeWidth="12"
            />
            {sum > 0 &&
              segments.map((seg) => {
                if (seg.value <= 0) return null;
                const percent = seg.value / sum;
                const dashLength = percent * circumference;
                const dashOffset = -cumulativePercent * circumference;
                cumulativePercent += percent;

                return (
                  <circle
                    key={seg.label}
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="12"
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-slate-400">Total</span>
            <span className="text-lg font-bold leading-tight text-slate-900">{total}</span>
          </div>
        </div>

        {/* Legend */}
        <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2">
          {segments.map((seg) => (
            <div key={seg.label} className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate text-xs text-slate-500">{seg.label}</span>
              </div>
              <p className="pl-3.5 text-sm font-bold text-slate-900">{seg.value}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
