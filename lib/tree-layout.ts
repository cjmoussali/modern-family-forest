import type { PersonNode } from "@/types/family";

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 128;

const GAP_X = 36;
const GAP_Y = 76;
const PAD = 48;
const CLUSTER_GAP = 140;
const HUB_CLEARANCE = 14;

export type LayoutStroke = "solid" | "dashed" | "dotted";

export type LayoutNode = {
  id: string;
  x: number;
  y: number;
  generation: number;
};

export type LayoutHub = {
  id: string;
  x: number;
  y: number;
  memberIds: string[];
};

export type LayoutEdge = {
  id: string;
  fromId: string;
  toId: string;
  kind: "parent" | "partner";
  stroke: LayoutStroke;
  restricted: boolean;
};

export type LayoutPartnership = {
  id: string;
  memberIds: string[];
};

export type LayoutParentEdge = {
  id: string;
  parentId: string;
  childId: string;
  stroke: LayoutStroke;
  restricted?: boolean;
};

export type LayoutGraph = {
  partnerships?: LayoutPartnership[];
  parentEdges?: LayoutParentEdge[];
};

export type TreeLayout = {
  nodes: LayoutNode[];
  hubs: LayoutHub[];
  edges: LayoutEdge[];
  width: number;
  height: number;
};

const EMPTY_LAYOUT: TreeLayout = { nodes: [], hubs: [], edges: [], width: 0, height: 0 };

export function layoutFamilyTree(people: PersonNode[], graph?: LayoutGraph): TreeLayout {
  const unique = dedupePeople(people);
  if (unique.length === 0) return EMPTY_LAYOUT;

  const ids = unique.map((person) => person.id);
  const idSet = new Set(ids);
  const names = new Map(unique.map((person) => [person.id, person.name]));
  const parentEdges = resolveParentEdges(unique, idSet, graph?.parentEdges);
  const partnerships = resolvePartnerships(unique, idSet, graph?.partnerships);
  const parentsOf = parentsByChild(ids, parentEdges);
  const partnersOf = partnersByPerson(ids, partnerships);
  const components = connectedComponents(ids, parentsOf, partnersOf).sort((a, b) => {
    const nameA = minName(a, names);
    const nameB = minName(b, names);
    return nameA.localeCompare(nameB) || (a[0] ?? "").localeCompare(b[0] ?? "");
  });

  const nodes: LayoutNode[] = [];
  const hubs: LayoutHub[] = [];
  const edges: LayoutEdge[] = [];
  let cursor = 0;

  for (const component of components) {
    const local = new Set(component);
    const placed = layoutComponent(component, names, parentsOf, partnersOf, parentEdges, partnerships, local);
    for (const node of placed.nodes) nodes.push({ ...node, x: node.x + cursor });
    for (const hub of placed.hubs) hubs.push({ ...hub, x: hub.x + cursor });
    edges.push(...placed.edges);
    cursor += placed.width + CLUSTER_GAP;
  }

  return finalize(nodes, hubs, edges);
}

function layoutComponent(
  ids: string[],
  names: Map<string, string>,
  parentsOf: Map<string, string[]>,
  partnersOf: Map<string, string[]>,
  parentEdges: LayoutParentEdge[],
  partnerships: LayoutPartnership[],
  local: Set<string>,
): { nodes: LayoutNode[]; hubs: LayoutHub[]; edges: LayoutEdge[]; width: number; height: number } {
  const localParents = new Map<string, string[]>();
  const localPartners = new Map<string, string[]>();
  for (const id of ids) {
    localParents.set(id, (parentsOf.get(id) ?? []).filter((parentId) => local.has(parentId)));
    localPartners.set(id, (partnersOf.get(id) ?? []).filter((partnerId) => local.has(partnerId)));
  }

  const generation = assignGenerations(ids, localParents, localPartners);
  const ordered = orderGenerations(ids, names, generation, localParents, localPartners);
  const placed = placeNodes(ordered, generation);
  const byId = new Map(placed.nodes.map((node) => [node.id, node]));
  const hubs: LayoutHub[] = [];
  const edges: LayoutEdge[] = [];

  for (const edge of parentEdges) {
    if (!local.has(edge.parentId) || !local.has(edge.childId)) continue;
    edges.push({
      id: edge.id,
      fromId: edge.parentId,
      toId: edge.childId,
      kind: "parent",
      stroke: edge.stroke,
      restricted: edge.restricted ?? false,
    });
  }

  for (const partnership of partnerships) {
    if (!partnership.memberIds.every((id) => local.has(id))) continue;
    const members = partnership.memberIds.flatMap((id) => {
      const node = byId.get(id);
      return node ? [node] : [];
    });
    if (members.length < 2) continue;
    const center = hubCenter(members);
    hubs.push({ id: partnership.id, x: center.x, y: center.y, memberIds: partnership.memberIds });
    for (const memberId of partnership.memberIds) {
      edges.push({
        id: `partner:${partnership.id}:${memberId}`,
        fromId: memberId,
        toId: partnership.id,
        kind: "partner",
        stroke: "solid",
        restricted: false,
      });
    }
  }

  return { nodes: placed.nodes, hubs, edges, width: placed.width, height: placed.height };
}

function resolveParentEdges(
  people: PersonNode[],
  existing: Set<string>,
  supplied: LayoutParentEdge[] | undefined,
): LayoutParentEdge[] {
  if (supplied) {
    return supplied.filter(
      (edge) =>
        edge.parentId !== edge.childId &&
        existing.has(edge.parentId) &&
        existing.has(edge.childId),
    );
  }
  const edges: LayoutParentEdge[] = [];
  for (const person of people) {
    for (const parentId of knownIds(person.parentIds, existing, person.id)) {
      edges.push({
        id: `parent:${parentId}:${person.id}`,
        parentId,
        childId: person.id,
        stroke: "solid",
        restricted: false,
      });
    }
  }
  return edges;
}

function resolvePartnerships(
  people: PersonNode[],
  existing: Set<string>,
  supplied: LayoutPartnership[] | undefined,
): LayoutPartnership[] {
  if (supplied) {
    return supplied
      .map((partnership) => ({
        id: partnership.id,
        memberIds: knownIds(partnership.memberIds, existing, ""),
      }))
      .filter((partnership) => partnership.memberIds.length >= 2);
  }

  const partnerships: LayoutPartnership[] = [];
  const seen = new Set<string>();
  for (const person of people) {
    for (const partnerId of knownIds(person.partnerIds, existing, person.id)) {
      const [left, right] = person.id < partnerId ? [person.id, partnerId] : [partnerId, person.id];
      const key = `${left}:${right}`;
      if (seen.has(key)) continue;
      seen.add(key);
      partnerships.push({ id: `pair:${key}`, memberIds: [left, right] });
    }
  }
  return partnerships;
}

function parentsByChild(ids: string[], edges: LayoutParentEdge[]): Map<string, string[]> {
  const parents = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const edge of edges) {
    const list = parents.get(edge.childId);
    if (!list || list.includes(edge.parentId)) continue;
    list.push(edge.parentId);
  }
  return parents;
}

function partnersByPerson(ids: string[], partnerships: LayoutPartnership[]): Map<string, string[]> {
  const partners = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const partnership of partnerships) {
    for (const memberId of partnership.memberIds) {
      const list = partners.get(memberId);
      if (!list) continue;
      for (const otherId of partnership.memberIds) {
        if (otherId !== memberId && !list.includes(otherId)) list.push(otherId);
      }
    }
  }
  return partners;
}

function connectedComponents(
  ids: string[],
  parentsOf: Map<string, string[]>,
  partnersOf: Map<string, string[]>,
): string[][] {
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (id: string) => {
    let root = id;
    const seen = new Set<string>();
    while (parent.get(root) !== root) {
      if (seen.has(root)) break;
      seen.add(root);
      root = parent.get(root) ?? root;
    }
    return root;
  };
  const unite = (left: string, right: string) => {
    const rootA = find(left);
    const rootB = find(right);
    if (rootA !== rootB) parent.set(rootB, rootA);
  };

  for (const id of ids) {
    for (const parentId of parentsOf.get(id) ?? []) unite(id, parentId);
    for (const partnerId of partnersOf.get(id) ?? []) unite(id, partnerId);
  }

  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const root = find(id);
    const list = groups.get(root) ?? [];
    list.push(id);
    groups.set(root, list);
  }
  return [...groups.values()];
}

function minName(ids: string[], names: Map<string, string>): string {
  return ids.map((id) => names.get(id) ?? id).sort((a, b) => a.localeCompare(b))[0] ?? "";
}

function dedupePeople(people: PersonNode[]): PersonNode[] {
  const seen = new Set<string>();
  const result: PersonNode[] = [];
  for (const person of people) {
    if (!person.id || seen.has(person.id)) continue;
    seen.add(person.id);
    result.push(person);
  }
  return result;
}

function knownIds(ids: string[], existing: Set<string>, selfId: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (!id || id === selfId || !existing.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

function assignGenerations(
  ids: string[],
  parentsOf: Map<string, string[]>,
  partnersOf: Map<string, string[]>,
): Map<string, number> {
  const cap = Math.max(ids.length, 1);
  const generation = new Map<string, number>(ids.map((id) => [id, 0]));

  for (let pass = 0; pass < cap * cap; pass += 1) {
    let changed = false;
    for (const id of ids) {
      let next = 0;
      for (const parentId of parentsOf.get(id) ?? []) {
        const parentGen = generation.get(parentId);
        if (parentGen !== undefined) next = Math.max(next, parentGen + 1);
      }
      for (const partnerId of partnersOf.get(id) ?? []) {
        const partnerGen = generation.get(partnerId);
        if (partnerGen !== undefined) next = Math.max(next, partnerGen);
      }
      if (next > cap) next = cap;
      if (next !== generation.get(id)) {
        generation.set(id, next);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return generation;
}

function orderGenerations(
  ids: string[],
  names: Map<string, string>,
  generation: Map<string, number>,
  parentsOf: Map<string, string[]>,
  partnersOf: Map<string, string[]>,
): Map<number, string[]> {
  const maxGen = Math.max(...ids.map((id) => generation.get(id) ?? 0));
  const ordered = new Map<number, string[]>();

  for (let gen = 0; gen <= maxGen; gen += 1) {
    const row = ids.filter((id) => generation.get(id) === gen);
    const parentIndex = new Map<string, number>();
    (ordered.get(gen - 1) ?? []).forEach((id, index) => parentIndex.set(id, index));

    row.sort((a, b) => {
      const anchorA = anchor(a, parentIndex, parentsOf, partnersOf);
      const anchorB = anchor(b, parentIndex, parentsOf, partnersOf);
      if (anchorA !== anchorB) return anchorA - anchorB;
      const parentsA = (parentsOf.get(a) ?? []).length > 0 ? 0 : 1;
      const parentsB = (parentsOf.get(b) ?? []).length > 0 ? 0 : 1;
      if (parentsA !== parentsB) return parentsA - parentsB;
      return (names.get(a) ?? a).localeCompare(names.get(b) ?? b);
    });

    ordered.set(gen, pullPartners(row, partnersOf));
  }

  return ordered;
}

function anchor(
  id: string,
  parentIndex: Map<string, number>,
  parentsOf: Map<string, string[]>,
  partnersOf: Map<string, string[]>,
  depth = 0,
): number {
  const indexes = (parentsOf.get(id) ?? [])
    .map((parentId) => parentIndex.get(parentId))
    .filter((index): index is number => index !== undefined);
  if (indexes.length > 0) {
    return indexes.reduce((sum, index) => sum + index, 0) / indexes.length;
  }
  if (depth < 2) {
    for (const partnerId of partnersOf.get(id) ?? []) {
      if ((parentsOf.get(partnerId) ?? []).length > 0) {
        return anchor(partnerId, parentIndex, parentsOf, partnersOf, depth + 1);
      }
    }
  }
  return Number.POSITIVE_INFINITY;
}

function pullPartners(ids: string[], partnersOf: Map<string, string[]>): string[] {
  const result = [...ids];
  const handled = new Set<string>();

  for (const id of ids) {
    for (const partnerId of partnersOf.get(id) ?? []) {
      const pairKey = id < partnerId ? `${id}:${partnerId}` : `${partnerId}:${id}`;
      if (handled.has(pairKey)) continue;
      handled.add(pairKey);

      const i = result.indexOf(id);
      const j = result.indexOf(partnerId);
      if (i < 0 || j < 0 || Math.abs(i - j) === 1) continue;

      const left = Math.min(i, j);
      const right = Math.max(i, j);
      const leftId = result[left];
      const rightId = result[right];
      if (!leftId || !rightId) continue;
      result.splice(right, 1);
      result.splice(result.indexOf(leftId) + 1, 0, rightId);
    }
  }

  return result;
}

function placeNodes(
  ordered: Map<number, string[]>,
  generation: Map<string, number>,
): { nodes: LayoutNode[]; width: number; height: number } {
  const rows = [...ordered.values()];
  const widest = Math.max(1, ...rows.map((row) => row.length));
  const width = widest * NODE_WIDTH + Math.max(0, widest - 1) * GAP_X;
  const nodes: LayoutNode[] = [];
  let maxGen = 0;

  for (const [gen, row] of ordered) {
    maxGen = Math.max(maxGen, gen);
    const rowWidth = row.length * NODE_WIDTH + Math.max(0, row.length - 1) * GAP_X;
    const offset = (width - rowWidth) / 2;
    row.forEach((id, index) => {
      nodes.push({
        id,
        x: offset + index * (NODE_WIDTH + GAP_X),
        y: gen * (NODE_HEIGHT + GAP_Y),
        generation: generation.get(id) ?? gen,
      });
    });
  }

  const height = (maxGen + 1) * NODE_HEIGHT + maxGen * GAP_Y;
  return { nodes, width, height };
}

function hubCenter(members: LayoutNode[]): { x: number; y: number } {
  const minX = Math.min(...members.map((node) => node.x));
  const maxX = Math.max(...members.map((node) => node.x + NODE_WIDTH));
  const minY = Math.min(...members.map((node) => node.y));
  const x = (minX + maxX) / 2;
  const y = minY + NODE_HEIGHT / 2;
  const insideCard = members.some(
    (node) => x > node.x + 8 && x < node.x + NODE_WIDTH - 8 && y >= node.y && y <= node.y + NODE_HEIGHT,
  );
  return insideCard ? { x, y: minY - 22 } : { x, y };
}

function finalize(nodes: LayoutNode[], hubs: LayoutHub[], edges: LayoutEdge[]): TreeLayout {
  if (nodes.length === 0) return EMPTY_LAYOUT;
  const xs = [
    ...nodes.flatMap((node) => [node.x, node.x + NODE_WIDTH]),
    ...hubs.flatMap((hub) => [hub.x - HUB_CLEARANCE, hub.x + HUB_CLEARANCE]),
  ];
  const ys = [
    ...nodes.flatMap((node) => [node.y, node.y + NODE_HEIGHT]),
    ...hubs.flatMap((hub) => [hub.y - HUB_CLEARANCE, hub.y + HUB_CLEARANCE]),
  ];
  const shiftX = PAD - Math.min(...xs);
  const shiftY = PAD - Math.min(...ys);
  for (const node of nodes) {
    node.x += shiftX;
    node.y += shiftY;
  }
  for (const hub of hubs) {
    hub.x += shiftX;
    hub.y += shiftY;
  }
  return {
    nodes,
    hubs,
    edges,
    width: Math.max(...xs) + shiftX + PAD,
    height: Math.max(...ys) + shiftY + PAD,
  };
}
