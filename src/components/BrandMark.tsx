interface BrandMarkProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero';
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-3xl sm:text-4xl',
  hero: 'text-5xl sm:text-6xl lg:text-7xl',
};

export function BrandMark({ className = '', size = 'md' }: BrandMarkProps) {
  return (
    <span
      className={`inline-flex items-baseline font-[var(--font-display)] font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <span className="bg-gradient-to-tr from-[#D97706] via-[#F59E0B] to-[#FDE047] bg-clip-text text-transparent drop-shadow-[0_2px_14px_rgba(245,158,11,0.35)]">
        बै
      </span>
      <span>THAK</span>
    </span>
  );
}
