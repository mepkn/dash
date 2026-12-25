import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type Active,
  type CollisionDetection,
  type DragEndEvent,
  type Over,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Doc } from "@convex/_generated/dataModel";
import { IconButton } from "@/components/IconButton";
import { SectionHeading } from "@/components/SectionHeading";
import { moveCard, moveSection, type Move } from "@/lib/reorder";
import { cn } from "@/lib/utils";

type App = Doc<"apps">;
type Kind = "card" | "section";
/** Where a card from another section would land: next to `id`, before or after it. */
type Landing = { id: string; after: boolean };

type Props = {
  apps: App[];
  groups: [string, App[]][];
  /** Draws a card; `handle` is its drag handle, absent on the copy that follows the pointer. */
  renderCard: (app: App, handle?: ReactNode) => ReactNode;
  onMove: (move: Move<App>) => void;
};

const SECTION = "section:";
const groupOf = (id: string) => id.slice(SECTION.length);
const kindOf = (id: string): Kind => (id.startsWith(SECTION) ? "section" : "card");

// Sections differ a lot in height, so the one under the pointer wins over the closest centre.
const collision: CollisionDetection = (args) => {
  const hits = kindOf(String(args.active.id)) === "section" ? pointerWithin(args) : [];
  return hits.length > 0 ? hits : closestCenter(args);
};

/** Whether the dragged card is past the middle of the one it's over, along the axis it's furthest off. */
function isAfter(active: Active, over: Over): boolean {
  const a = active.rect.current.translated;
  if (!a) return false;
  const o = over.rect;
  const dx = (a.left + a.width / 2 - (o.left + o.width / 2)) / o.width;
  const dy = (a.top + a.height / 2 - (o.top + o.height / 2)) / o.height;
  return Math.abs(dy) > Math.abs(dx) ? dy > 0 : dx > 0;
}

/** The sections in edit mode: drag cards within and between sections, and whole sections by their heading. */
export function SortableSections({ apps, groups, renderCard, onMove }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeKind = activeId === null ? null : kindOf(activeId);
  const activeApp = apps.find((a) => a._id === activeId);
  const activeSection = groups.find(([g]) => SECTION + g === activeId);

  function trackLanding({ active, over }: { active: Active; over: Over | null }) {
    const card = apps.find((a) => a._id === active.id);
    const target = apps.find((a) => a._id === over?.id);
    const next = over && card && target && card.group !== target.group ? { id: target._id, after: isAfter(active, over) } : null;
    setLanding((prev) => (prev?.id === next?.id && prev?.after === next?.after ? prev : next));
  }

  function reset() {
    setActiveId(null);
    setLanding(null);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    reset();
    if (!over) return;
    const [id, overId] = [String(active.id), String(over.id)];
    const move = kindOf(id) === "section" ? moveSection(apps, groupOf(id), groupOf(overId)) : moveCard(apps, id, overId, isAfter(active, over));
    if (move) onMove(move);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={({ active }) => setActiveId(String(active.id))}
      onDragMove={trackLanding}
      onDragOver={trackLanding}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
    >
      <SortableContext items={groups.map(([g]) => SECTION + g)} strategy={verticalListSortingStrategy}>
        {groups.map(([group, items]) => (
          <SortableSection key={group} group={group} items={items} activeKind={activeKind}>
            {items.map((app) => (
              <SortableCard key={app._id} app={app} activeKind={activeKind} landing={landing?.id === app._id ? landing : null} renderCard={renderCard} />
            ))}
          </SortableSection>
        ))}
      </SortableContext>
      <DragOverlay>
        {activeApp && <div className="cursor-grabbing rounded-2xl bg-popover shadow-2xl ring-2 ring-primary/50">{renderCard(activeApp)}</div>}
        {activeSection && (
          <div className="cursor-grabbing rounded-xl bg-popover px-3 pt-3 pb-px shadow-2xl ring-2 ring-primary/50">
            <SectionHeading group={activeSection[0]} count={activeSection[1].length} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function SortableSection({ group, items, activeKind, children }: { group: string; items: App[]; activeKind: Kind | null; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: SECTION + group,
    disabled: { droppable: activeKind === "card" },
  });
  return (
    <section ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && "opacity-30")}>
      <SectionHeading
        group={group}
        count={items.length}
        handle={<DragHandle label={`Drag section ${group}`} ref={setActivatorNodeRef} variant="ghost" className="-mr-2" {...attributes} {...listeners} />}
      />
      <SortableContext items={items.map((a) => a._id)} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ app, activeKind, landing, renderCard }: { app: App; activeKind: Kind | null; landing: Landing | null; renderCard: Props["renderCard"] }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: app._id,
    disabled: { droppable: activeKind === "section" },
  });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("relative min-w-0", isDragging && "opacity-30")}>
      {renderCard(
        app,
        <DragHandle label={`Drag ${app.name}`} ref={setActivatorNodeRef} variant="outline" className="bg-popover" {...attributes} {...listeners} />,
      )}
      {landing && (
        // Marks the gap the card will drop into: above/below in one column, left/right in a grid.
        // Above the overlay (z 999), which usually covers the gap.
        <span
          className={cn(
            "pointer-events-none absolute z-1000 rounded-full bg-primary shadow-[0_0_12px_var(--primary)] max-sm:inset-x-0 max-sm:h-1 sm:inset-y-0 sm:w-1",
            landing.after ? "max-sm:-bottom-2 sm:-right-2" : "max-sm:-top-2 sm:-left-2",
          )}
        />
      )}
    </div>
  );
}

function DragHandle({ className, ...props }: Omit<React.ComponentProps<typeof IconButton>, "children">) {
  return (
    // touch-none: on a phone, dragging the handle moves the card instead of scrolling the page.
    <IconButton size="icon-xs" className={cn("cursor-grab touch-none active:cursor-grabbing", className)} {...props}>
      <GripVertical />
    </IconButton>
  );
}
