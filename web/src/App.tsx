import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { LockOpen, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import type { Doc } from "@convex/_generated/dataModel";
import { AppCard } from "@/components/AppCard";
import { AppDialog } from "@/components/AppDialog";
import { IconButton } from "@/components/IconButton";
import { SectionHeading } from "@/components/SectionHeading";
import { SortableSections } from "@/components/SortableSections";
import { StatsStrip } from "@/components/StatsStrip";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { EditGate } from "@/components/EditGate";
import { isEditRoute } from "@/lib/route";
import { useLive, type Stats, type Status } from "@/lib/live";
import { applyMove } from "@/lib/reorder";
import { groupBy, hostname, primaryLink } from "@/lib/utils";

// live.py runs every minute; older than this means the cron stopped.
const STALE_AFTER_SEC = 5 * 60;

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function App() {
  return isEditRoute ? (
    <EditGate>
      <Dashboard canEdit />
    </EditGate>
  ) : (
    <Dashboard canEdit={false} />
  );
}

/** The dashboard. Editing controls only on /edit (EditGate has checked the allowlist). */
function Dashboard({ canEdit }: { canEdit: boolean }) {
  const apps = useQuery(api.apps.list);
  const status = useLive<Status>("status.json");
  const stats = useLive<Stats>("stats.json");
  const { signOut } = useAuthActions();
  const reorder = useMutation(api.apps.reorder).withOptimisticUpdate((store, move) => {
    const current = store.getQuery(api.apps.list, {});
    if (current) store.setQuery(api.apps.list, {}, applyMove(current, move));
  });
  const now = useClock();

  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Doc<"apps"> | null | undefined>(undefined); // undefined = closed
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses search, Enter opens the first match.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!apps || !q) return apps ?? [];
    return apps.filter((a) => [a.name, a.group, a.description ?? "", hostname(a.web ?? "")].some((s) => s.toLowerCase().includes(q)));
  }, [apps, query]);

  const groups = useMemo(() => groupBy(filtered, (a) => a.group), [filtered]);
  const stale = !status || (!import.meta.env.DEV && now.getTime() / 1000 - status.checkedAt > STALE_AFTER_SEC);
  const upCount = apps?.filter((a) => status?.apps[a._id]?.up).length ?? 0;
  const webCount = apps?.filter((a) => a.web).length ?? 0;

  const renderCard = (app: Doc<"apps">, handle?: ReactNode) => (
    <AppCard
      key={app._id}
      app={app}
      status={app.web ? status?.apps[app._id] : undefined}
      stale={stale}
      animated={!canEdit}
      handle={handle}
      onEdit={canEdit ? () => setEditing(app) : undefined}
    />
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="backdrop" />

      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-primary/80">pknspace</p>
          <h1 className="mt-1 bg-gradient-to-r from-white via-slate-200 to-violet bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-5xl">
            {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
            {apps && !stale && (
              <span className="ml-2 font-mono text-xs text-muted-foreground/70">· {upCount}/{webCount} up</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <InputGroup className="glass h-10 w-52 rounded-xl sm:w-64">
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered[0]) window.open(primaryLink(filtered[0]), "_blank", "noreferrer");
                if (e.key === "Escape") setQuery("");
              }}
              placeholder="Search apps"
              aria-label="Search apps"
            />
            <InputGroupAddon align="inline-end"><Kbd>/</Kbd></InputGroupAddon>
          </InputGroup>
          {canEdit && (
            <>
              <IconButton label="Add app" variant="outline" size="icon-lg" className="glass size-10 rounded-xl text-primary" onClick={() => setEditing(null)}>
                <Plus />
              </IconButton>
              <IconButton
                label="Sign out of edit mode"
                variant="outline"
                size="icon-lg"
                className="glass size-10 rounded-xl text-muted-foreground"
                onClick={() => void signOut().then(() => location.assign("/"))}
              >
                <LockOpen className="text-primary" />
              </IconButton>
            </>
          )}
        </div>
      </header>

      <StatsStrip stats={stats} />

      <main className="mt-10 space-y-10">
        {apps === undefined && <p className="text-sm text-muted-foreground/70">Loading…</p>}
        {apps?.length === 0 && (
          <p className="text-sm text-muted-foreground">No apps yet. {canEdit && "Add one with +."}</p>
        )}
        {apps && apps.length > 0 && filtered.length === 0 && <p className="text-sm text-muted-foreground">Nothing matches “{query}”.</p>}
        {/* No dragging while searching: only some cards are shown, so a new order would be ambiguous. */}
        {canEdit && apps && !query.trim() ? (
          <SortableSections apps={apps} groups={groups} renderCard={renderCard} onMove={(move) => void reorder(move)} />
        ) : (
          groups.map(([group, items]) => (
            <section key={group}>
              <SectionHeading group={group} count={items.length} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((app) => renderCard(app))}</div>
            </section>
          ))
        )}
      </main>

      <AppDialog
        open={editing !== undefined}
        app={editing ?? null}
        groups={[...new Set(apps?.map((a) => a.group))]}
        onClose={() => setEditing(undefined)}
      />
    </div>
  );
}
