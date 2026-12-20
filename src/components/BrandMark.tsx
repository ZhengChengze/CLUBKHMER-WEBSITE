export function ClubKhmerIcon({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden rounded-lg bg-[#00b4df] shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/assets/aistudio/image_4659eae0.png"
        alt="CLUBKHMER CK logo"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    </span>
  );
}
