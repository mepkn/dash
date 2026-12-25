import type { ReactNode } from "react";

/** Section name and card count. The count is of the cards shown, so visitors never see private apps counted. */
export function SectionHeading({ group, count, handle }: { group: string; count: number; handle?: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-3 font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
      {handle}
      <span>{group} <span className="text-muted-foreground/60">({count})</span></span>
      <span className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
    </h2>
  );
}
