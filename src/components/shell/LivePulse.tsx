export function LivePulse({ label }: { label: string }) {
  return (
    <span className="hidden items-center gap-2 text-[12px] font-semibold text-[var(--ss-grape)] lg:flex">
      <span className="relative flex h-2 w-2">
        <span
          className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]"
          style={{ animation: "ss-ping 1.6s ease-out infinite" }}
        />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
      </span>
      {label}
    </span>
  );
}
