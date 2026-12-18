"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FamilyNodeCard } from "@/components/FamilyNodeCard";
import {
  KINSHIP_VIEWS,
  STROKE_DASH,
  activeRoleBadges,
  legendForView,
  partnershipBondOpen,
  partnershipKindLabel,
  projectKinship,
  type KinshipView,
  type LegendItem,
  type Stroke,
} from "@/lib/kinship/roles";
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  layoutFamilyTree,
  type LayoutEdge,
  type LayoutHub,
  type LayoutNode,
  type TreeLayout,
} from "@/lib/tree-layout";
import type { ParentageLink, Partnership, PersonNode } from "@/types/family";

type View = { x: number; y: number; scale: number };
type Point = { x: number; y: number };

type FamilyTreeChartProps = {
  people: PersonNode[];
  partnerships: Partnership[];
  parentageLinks: ParentageLink[];
  selectedId: string | null;
  selectedPartnershipId: string | null;
  onSelect: (id: string) => void;
  onSelectPartnership: (id: string) => void;
};

const MIN_SCALE = 0.35;
const MAX_SCALE = 1.8;

export function FamilyTreeChart({
  people,
  partnerships,
  parentageLinks,
  selectedId,
  selectedPartnershipId,
  onSelect,
  onSelectPartnership,
}: FamilyTreeChartProps) {
  const [kinshipView, setKinshipView] = useState<KinshipView>("caregiving-legal");
  const projected = useMemo(
    () => projectKinship({ people, partnerships, parentageLinks }, kinshipView),
    [kinshipView, parentageLinks, partnerships, people],
  );
  const layout = useMemo(
    () =>
      layoutFamilyTree(people, {
        partnerships: projected.partnerships,
        parentEdges: projected.parentEdges,
      }),
    [people, projected],
  );
  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const partnershipById = useMemo(
    () => new Map(projected.partnerships.map((partnership) => [partnership.id, partnership])),
    [projected.partnerships],
  );
  const nodesById = useMemo(() => new Map(layout.nodes.map((node) => [node.id, node])), [layout.nodes]);
  const parentEdges = layout.edges.filter((edge) => edge.kind === "parent");
  const lanes = useMemo(() => parentLanes(parentEdges), [parentEdges]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    originX: number;
    originY: number;
    viewX: number;
    viewY: number;
  } | null>(null);
  const fittedRef = useRef(false);
  const [view, setView] = useState<View>({ x: 48, y: 48, scale: 1 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (fittedRef.current || layout.nodes.length === 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    setView(fitView(layout, viewport.getBoundingClientRect()));
    fittedRef.current = true;
  }, [layout]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const cursorX = event.clientX - rect.left;
      const cursorY = event.clientY - rect.top;
      setView((current) => zoomAt(current, cursorX, cursorY, event.deltaY > 0 ? 0.92 : 1.08));
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const node = nodesById.get(selectedId);
    const viewport = viewportRef.current;
    if (!node || !viewport) return;
    const rect = viewport.getBoundingClientRect();
    setView((current) => (isVisible(node, current, rect) ? current : centerOn(node, current.scale, rect)));
  }, [nodesById, selectedId]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof Element) || target.closest("[data-node], [data-chart-control]")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      viewX: view.x,
      viewY: view.y,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setView({
      scale: view.scale,
      x: drag.viewX + event.clientX - drag.originX,
      y: drag.viewY + event.clientY - drag.originY,
    });
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }

  function zoomBy(factor: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    setView((current) => zoomAt(current, rect.width / 2, rect.height / 2, factor));
  }

  const legend = legendForView(kinshipView);

  return (
    <div
      ref={viewportRef}
      className={`tree-canvas relative h-full overflow-hidden touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      role="application"
      aria-label="Family tree"
    >
      {layout.nodes.length === 0 ? (
        <div className="grid h-full place-items-center px-6 text-center">
          <div>
            <p className="text-lg font-semibold text-stone-900">No one is in the tree yet.</p>
            <p className="mt-1 text-sm text-stone-600">Add a person to start the chart.</p>
          </div>
        </div>
      ) : (
        <div
          className="absolute top-0 left-0"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            transformOrigin: "0 0",
          }}
        >
          <svg width={layout.width} height={layout.height} className="absolute inset-0" aria-hidden="true">
            {parentEdges.map((edge) => (
              <ParentEdge key={edge.id} edge={edge} nodesById={nodesById} lane={lanes.get(edge.id)} />
            ))}
            {layout.hubs.map((hub) => (
              <BondBars
                key={hub.id}
                hub={hub}
                nodesById={nodesById}
                open={partnershipBondOpen(partnershipById.get(hub.id) ?? { kind: "partner", status: "active" })}
              />
            ))}
          </svg>
          {layout.nodes.map((node) => {
            const person = peopleById.get(node.id);
            if (!person) return null;
            return (
              <div key={node.id} className="absolute z-[1]" style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: NODE_HEIGHT }}>
                <FamilyNodeCard
                  person={person}
                  selected={person.id === selectedId}
                  roleBadges={activeRoleBadges(person.id, projected.partnerships)}
                  onSelect={onSelect}
                />
              </div>
            );
          })}
          {layout.hubs.map((hub) => {
            const partnership = partnershipById.get(hub.id);
            const names = hub.memberIds.map((id) => peopleById.get(id)?.name ?? "Someone").join(", ");
            const kind = partnership ? partnershipKindLabel(partnership.kind) : "Partnership";
            const selected = hub.id === selectedPartnershipId;
            return (
              <button
                key={hub.id}
                type="button"
                data-node
                className={`absolute z-10 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border ${
                  selected ? "border-stone-900 bg-stone-900" : "border-stone-500 bg-[var(--card)]"
                }`}
                style={{ left: hub.x, top: hub.y }}
                aria-label={`${kind}: ${names}`}
                aria-pressed={selected}
                onClick={() => onSelectPartnership(hub.id)}
              >
                <span className={`h-2 w-2 rounded-full ${selected ? "bg-stone-50" : "bg-stone-500"}`} />
              </button>
            );
          })}
        </div>
      )}

      {layout.nodes.length > 0 ? (
        <div data-chart-control className="absolute top-4 left-4" onPointerDown={(event) => event.stopPropagation()}>
          <label className="sr-only" htmlFor="kinship-layer">
            Kinship layer
          </label>
          <select
            id="kinship-layer"
            value={kinshipView}
            onChange={(event) => setKinshipView(event.target.value as KinshipView)}
            className="h-9 max-w-[16rem] rounded-full border border-stone-300 bg-[var(--card)] px-3 text-xs text-stone-800 shadow-sm"
          >
            {KINSHIP_VIEWS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {layout.nodes.length > 0 ? (
        <ul
          data-chart-control
          className="absolute right-4 bottom-4 max-w-[15rem] space-y-1 rounded-2xl border border-stone-200 bg-[var(--card)]/95 px-3 py-2 shadow-sm"
          onPointerDown={(event) => event.stopPropagation()}
          aria-label="Edge legend"
        >
          {legend.map((item) => (
            <li key={item.stroke} className="flex items-center gap-2 text-[11px] text-stone-600">
              <StrokeSample item={item} />
              <span className="truncate">{item.label}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div
        data-chart-control
        className="absolute bottom-4 left-4 flex items-center gap-2"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button type="button" className={controlClass} onClick={() => zoomBy(1 / 1.1)} aria-label="Zoom out">
          −
        </button>
        <span className="min-w-12 text-center text-xs text-stone-600">{Math.round(view.scale * 100)}%</span>
        <button type="button" className={controlClass} onClick={() => zoomBy(1.1)} aria-label="Zoom in">
          +
        </button>
        <button
          type="button"
          className={`${controlClass} px-3`}
          onClick={() => {
            const viewport = viewportRef.current;
            if (!viewport) return;
            setView(fitView(layout, viewport.getBoundingClientRect()));
          }}
        >
          Fit
        </button>
      </div>
    </div>
  );
}

const controlClass =
  "grid h-9 min-w-9 place-items-center rounded-full border border-stone-300 bg-[var(--card)] px-2 text-sm text-stone-800 shadow-sm";

function ParentEdge({
  edge,
  nodesById,
  lane,
}: {
  edge: LayoutEdge;
  nodesById: Map<string, LayoutNode>;
  lane: { index: number; count: number } | undefined;
}) {
  const from = nodesById.get(edge.fromId);
  const to = nodesById.get(edge.toId);
  if (!from || !to) return null;
  const spread = ((lane?.index ?? 0) - ((lane?.count ?? 1) - 1) / 2) * 8;
  const x1 = from.x + NODE_WIDTH / 2 + spread;
  const y1 = from.y + NODE_HEIGHT;
  const x2 = to.x + NODE_WIDTH / 2 + spread;
  const y2 = to.y;
  const midY = (y1 + y2) / 2;
  return (
    <path
      d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
      stroke="#57534e"
      strokeWidth="1.5"
      strokeDasharray={STROKE_DASH[edge.stroke]}
      fill="none"
      opacity={edge.restricted ? 0.4 : 1}
    />
  );
}

function BondBars({
  hub,
  nodesById,
  open,
}: {
  hub: LayoutHub;
  nodesById: Map<string, LayoutNode>;
  open: boolean;
}) {
  const lines: { x1: number; y1: number; x2: number; y2: number; key: string }[] = [];
  for (const memberId of hub.memberIds) {
    const node = nodesById.get(memberId);
    if (!node) continue;
    const start = cardEdge(node, hub.x, hub.y);
    const end = pullToward(start, { x: hub.x, y: hub.y }, 14);
    for (const amount of [2.5, -2.5]) {
      const shifted = shiftLine(start, end, amount);
      lines.push({ ...shifted, key: `${memberId}:${amount}` });
    }
  }
  return (
    <g stroke="#78716c" strokeWidth="1.25" strokeDasharray={open ? undefined : "4 3"}>
      {lines.map((line) => (
        <line key={line.key} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
      ))}
    </g>
  );
}

function StrokeSample({ item }: { item: LegendItem }) {
  if (item.stroke === "bond") {
    return (
      <svg width="28" height="10" aria-hidden="true" className="shrink-0">
        <line x1="0" y1="3" x2="28" y2="3" stroke="#78716c" strokeWidth="1.25" />
        <line x1="0" y1="7" x2="28" y2="7" stroke="#78716c" strokeWidth="1.25" />
      </svg>
    );
  }
  return (
    <svg width="28" height="10" aria-hidden="true" className="shrink-0">
      <line
        x1="0"
        y1="5"
        x2="28"
        y2="5"
        stroke="#57534e"
        strokeWidth="1.5"
        strokeDasharray={STROKE_DASH[item.stroke as Stroke]}
      />
    </svg>
  );
}

function parentLanes(edges: LayoutEdge[]): Map<string, { index: number; count: number }> {
  const groups = new Map<string, LayoutEdge[]>();
  for (const edge of edges) {
    const key = `${edge.fromId}:${edge.toId}`;
    const list = groups.get(key) ?? [];
    list.push(edge);
    groups.set(key, list);
  }
  const lanes = new Map<string, { index: number; count: number }>();
  for (const list of groups.values()) {
    list.forEach((edge, index) => lanes.set(edge.id, { index, count: list.length }));
  }
  return lanes;
}

function cardEdge(node: LayoutNode, targetX: number, targetY: number): Point {
  const cx = node.x + NODE_WIDTH / 2;
  const cy = node.y + NODE_HEIGHT / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scaleX = dx > 0 ? NODE_WIDTH / 2 / dx : dx < 0 ? -NODE_WIDTH / 2 / dx : Number.POSITIVE_INFINITY;
  const scaleY = dy > 0 ? NODE_HEIGHT / 2 / dy : dy < 0 ? -NODE_HEIGHT / 2 / dy : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function pullToward(from: Point, to: Point, distance: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const trim = Math.min(distance, length);
  return { x: to.x - (dx / length) * trim, y: to.y - (dy / length) * trim };
}

function shiftLine(from: Point, to: Point, amount: number): { x1: number; y1: number; x2: number; y2: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ox = (-dy / length) * amount;
  const oy = (dx / length) * amount;
  return { x1: from.x + ox, y1: from.y + oy, x2: to.x + ox, y2: to.y + oy };
}

function fitView(layout: TreeLayout, rect: DOMRect): View {
  if (layout.width === 0 || layout.height === 0 || rect.width === 0 || rect.height === 0) {
    return { x: 48, y: 48, scale: 1 };
  }
  const scale = clamp(Math.min((rect.width - 80) / layout.width, (rect.height - 80) / layout.height, 1), 0.2, MAX_SCALE);
  return {
    scale,
    x: (rect.width - layout.width * scale) / 2,
    y: Math.max(28, (rect.height - layout.height * scale) / 2),
  };
}

function centerOn(node: LayoutNode, scale: number, rect: DOMRect): View {
  return {
    scale,
    x: rect.width / 2 - (node.x + NODE_WIDTH / 2) * scale,
    y: rect.height / 2 - (node.y + NODE_HEIGHT / 2) * scale,
  };
}

function isVisible(node: LayoutNode, view: View, rect: DOMRect): boolean {
  const left = node.x * view.scale + view.x;
  const top = node.y * view.scale + view.y;
  const right = left + NODE_WIDTH * view.scale;
  const bottom = top + NODE_HEIGHT * view.scale;
  return right > 24 && bottom > 24 && left < rect.width - 24 && top < rect.height - 24;
}

function zoomAt(current: View, cursorX: number, cursorY: number, factor: number): View {
  const nextScale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
  const worldX = (cursorX - current.x) / current.scale;
  const worldY = (cursorY - current.y) / current.scale;
  return { scale: nextScale, x: cursorX - worldX * nextScale, y: cursorY - worldY * nextScale };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
