import logoUrl from '../assets/logo.png';

interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 28 }: BrandMarkProps) {
  return (
    <img
      src={logoUrl}
      width={size}
      height={size}
      alt="Muse Multiple Accounts"
      draggable={false}
      className="shrink-0 rounded-full object-cover select-none"
      style={{ width: size, height: size }}
    />
  );
}
