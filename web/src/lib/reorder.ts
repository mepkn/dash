import { groupBy } from "./utils";

type Item = { _id: string; group: string; order: number };
type Id<T extends Item> = T["_id"];

/** What `apps.reorder` takes: every id in its new order, and the new section if a card changed section. */
export type Move<T extends Item> = { ids: Id<T>[]; moved?: { id: Id<T>; group: string } };

// Moves start from the sections as displayed, not the raw list: `order` is global, and apps of
// different sections can be interleaved in it. Saving the flattened sections keeps their order.
const idsOf = <T extends Item>(groups: [string, T[]][]) => groups.flatMap(([, items]) => items.map((a) => a._id as Id<T>));

function moveIndex<V>(list: V[], from: number, to: number): V[] {
  const out = list.filter((_, i) => i !== from);
  out.splice(to, 0, list[from]);
  return out;
}

/**
 * Drops a card on another. In its own section it takes that card's place; in another
 * section it goes before that card, or after it when `after` is set.
 */
export function moveCard<T extends Item>(apps: T[], id: string, overId: string, after: boolean): Move<T> | null {
  const card = apps.find((a) => a._id === id);
  const over = apps.find((a) => a._id === overId);
  if (!card || !over || card === over) return null;

  const groups = groupBy(apps, (a) => a.group);
  if (card.group === over.group) {
    return {
      ids: idsOf(groups.map(([g, items]) => [g, g === card.group ? moveIndex(items, items.indexOf(card), items.indexOf(over)) : items])),
    };
  }
  const next = groups.map(([g, items]): [string, T[]] => {
    if (g === card.group) return [g, items.filter((a) => a !== card)];
    if (g === over.group) return [g, items.toSpliced(items.indexOf(over) + (after ? 1 : 0), 0, card)];
    return [g, items];
  });
  return { ids: idsOf(next), moved: { id: card._id, group: over.group } };
}

/** Moves a whole section to another section's place. */
export function moveSection<T extends Item>(apps: T[], group: string, overGroup: string): Move<T> | null {
  const groups = groupBy(apps, (a) => a.group);
  const from = groups.findIndex(([g]) => g === group);
  const to = groups.findIndex(([g]) => g === overGroup);
  if (from < 0 || to < 0 || from === to) return null;
  return { ids: idsOf(moveIndex(groups, from, to)) };
}

/** The list as the server will return it after `move`, so a drop doesn't snap back while it saves. */
export function applyMove<T extends Item>(apps: T[], { ids, moved }: Move<T>): T[] {
  const order = new Map<string, number>(ids.map((id, i) => [id, i + 1]));
  return apps
    .map((a) => ({ ...a, order: order.get(a._id) ?? a.order, group: moved?.id === a._id ? moved.group : a.group }))
    .sort((a, b) => a.order - b.order);
}
