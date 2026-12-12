export function HeroFallback() {
  const points = [
    { x: '12%', y: '24%', size: 11, color: '#C7AA8B', delay: '0s' },
    { x: '78%', y: '18%', size: 7, color: '#B46A4F', delay: '0.8s' },
    { x: '68%', y: '72%', size: 9, color: '#96745A', delay: '1.6s' },
    { x: '24%', y: '78%', size: 6, color: '#C7AA8B', delay: '2.2s' },
    { x: '86%', y: '48%', size: 5, color: '#96745A', delay: '1.1s' },
    { x: '8%', y: '55%', size: 5, color: '#B46A4F', delay: '2.8s' },
  ]
  return (
    <div className="relative flex h-full min-h-[420px] w-full items-center justify-center overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_55%_48%,rgba(199,170,139,0.32),transparent_55%)]" />
      <div className="relative h-[300px] w-[300px] sm:h-[380px] sm:w-[380px]">
        <div className="absolute inset-0 rounded-full border border-mocha/15" />
        <div className="absolute inset-[12%] rounded-full border border-taupe/25" />
        <div className="absolute inset-[26%] rounded-full border border-mocha/20" />
        <div className="absolute inset-[32%] flex items-center justify-center rounded-full bg-gradient-to-br from-[#5A4334] to-espresso shadow-lift">
          <div className="h-1/2 w-1/2 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(199,170,139,0.6),transparent_65%)]" />
        </div>
        <div className="absolute inset-[-2%] animate-[spin_40s_linear_infinite] rounded-full">
          {points.map((point, index) => (
            <span
              key={index}
              className="absolute rounded-full"
              style={{
                left: point.x,
                top: point.y,
                width: point.size,
                height: point.size,
                background: point.color,
                boxShadow: `0 0 18px ${point.color}66`,
                animation: `float 6s ease-in-out ${point.delay} infinite`,
              }}
            />
          ))}
        </div>
        <div className="absolute left-[14%] top-[40%] h-px w-[72%] rotate-[16deg] bg-gradient-to-r from-transparent via-mocha/20 to-transparent" />
        <div className="absolute left-[18%] top-[63%] h-px w-[64%] -rotate-[22deg] bg-gradient-to-r from-transparent via-taupe/30 to-transparent" />
      </div>
      <div className="absolute bottom-6 left-6 rounded-full border border-espresso/10 bg-cream/80 px-3 py-1.5 text-[10px] font-medium text-muted backdrop-blur">
        Lightweight static view · 3D disabled
      </div>
    </div>
  )
}
