import Image from "next/image";

export function BrandMark({ size = 34, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src="/worksphere-icon.png"
      alt=""
      width={size}
      height={size}
      priority
      className={`shrink-0 rounded-xl shadow-[0_4px_14px_rgba(20,65,180,0.22)] ${className}`}
    />
  );
}
