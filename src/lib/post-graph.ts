import { parseWikilinks } from "./wikilinks";
import { readMinutes } from "./read-time";

export interface GraphNode {
  id: string;
  href: string;
  title: string;
  description: string;
  createdAt: string;
  tags: string[];
  primaryTag?: string;
  readMinutes: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface PostGraphInput {
  id: string;
  body?: string | null;
  data: {
    title?: string;
    description?: string;
    createdAt?: Date;
    tags?: string[];
  };
}

export interface PostGraph {
  nodes: GraphNode[];
  links: GraphLink[];
}

interface ResolvedRef {
  fromId: string;
  toId: string;
}

function toNode(post: PostGraphInput): GraphNode {
  return {
    id: post.id,
    href: `/posts/${post.id}`,
    title: post.data.title ?? post.id,
    description: post.data.description ?? "",
    createdAt: post.data.createdAt?.toISOString() ?? "",
    tags: post.data.tags ?? [],
    primaryTag: post.data.tags?.[0],
    readMinutes: readMinutes(post.body ?? ""),
  };
}

function buildLookups(nodes: GraphNode[]): {
  idSet: Set<string>;
  titleMap: Map<string, string[]>;
} {
  const idSet = new Set(nodes.map((n) => n.id));
  const titleMap = new Map<string, string[]>();
  for (const node of nodes) {
    const key = node.title.toLowerCase().trim();
    if (!key) continue;
    const list = titleMap.get(key);
    if (list) list.push(node.id);
    else titleMap.set(key, [node.id]);
  }
  return { idSet, titleMap };
}

function* iterateRefs(
  posts: PostGraphInput[],
  idSet: Set<string>,
  titleMap: Map<string, string[]>,
  options: { warnUnresolved: boolean },
): Generator<ResolvedRef> {
  for (const post of posts) {
    const body = post.body ?? "";
    if (!body) continue;
    for (const ref of parseWikilinks(body)) {
      const resolved = resolveTarget(ref.target, idSet, titleMap);
      if (!resolved) {
        if (options.warnUnresolved) {
          console.warn(
            `[buildPostGraph] unresolved wikilink in ${post.id}: [[${ref.target}]]`,
          );
        }
        continue;
      }
      yield { fromId: post.id, toId: resolved };
    }
  }
}

export function buildPostGraph(posts: PostGraphInput[]): PostGraph {
  const nodes = posts.map(toNode);
  const { idSet, titleMap } = buildLookups(nodes);

  const seen = new Set<string>();
  const links: GraphLink[] = [];

  for (const { fromId, toId } of iterateRefs(posts, idSet, titleMap, {
    warnUnresolved: true,
  })) {
    if (fromId === toId) continue;
    const [a, b] = [fromId, toId].sort();
    const key = `${a}|${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ source: a, target: b });
  }

  return { nodes, links };
}

export function getBacklinks(
  posts: PostGraphInput[],
  targetId: string,
): GraphNode[] {
  const nodes = posts.map(toNode);
  const { idSet, titleMap } = buildLookups(nodes);
  const nodesById = new Map(nodes.map((n) => [n.id, n]));

  const seen = new Set<string>();
  const result: GraphNode[] = [];
  for (const { fromId, toId } of iterateRefs(posts, idSet, titleMap, {
    warnUnresolved: false,
  })) {
    const otherId =
      fromId === targetId ? toId : toId === targetId ? fromId : null;
    if (otherId === null) continue;
    if (otherId === targetId) continue;
    if (seen.has(otherId)) continue;
    seen.add(otherId);
    const node = nodesById.get(otherId);
    if (node) result.push(node);
  }
  return result;
}

function resolveTarget(
  target: string,
  idSet: Set<string>,
  titleMap: Map<string, string[]>,
): string | null {
  const normalized = target.replace(/\.md$/i, "").replace(/^\/+/, "");
  if (idSet.has(normalized)) return normalized;

  const candidates = titleMap.get(target.toLowerCase().trim());
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const sorted = [...candidates].sort();
  console.warn(
    `[buildPostGraph] ambiguous title "${target}" matches ${candidates.length} posts: ${sorted.join(", ")}; using ${sorted[0]}.`,
  );
  return sorted[0];
}

const NARROW_WIDTH = 640;
const RING_TOP_MARGIN = 60;
// Space below the ring's lowest node center: its radius and label.
const RING_NODE_EXTENT = 90;
// Room beside the ring for the largest node radius.
const RING_SIDE_MARGIN = 60;

/**
 * Center and radii of the ring that unlinked nodes are laid out on.
 * `bottomReserve` is the height of the overlay (hints) at the canvas bottom.
 */
export function ringLayout(
  width: number,
  height: number,
  bottomReserve: number,
): { cx: number; cy: number; rx: number; ry: number; tilt: number } {
  const cx = width / 2;
  const usable = Math.max(0, height - bottomReserve);
  // On short canvases shrink the margins so the ring never reaches the reserve.
  const margins = Math.min(RING_TOP_MARGIN + RING_NODE_EXTENT, usable * 0.6);
  const topMargin =
    (margins * RING_TOP_MARGIN) / (RING_TOP_MARGIN + RING_NODE_EXTENT);
  const availableRy = (usable - margins) / 2;
  const cy = topMargin + availableRy;
  if (width >= NARROW_WIDTH) {
    // Keep the ring inside the canvas on portrait tablets too.
    const maxRx = Math.max(0, cx - RING_SIDE_MARGIN);
    const r = Math.min(availableRy, maxRx);
    // Short landscape: widen into an ellipse so labels don't pile up. Blend by
    // how compressed the ring is so resizing never makes it jump.
    const t = Math.min(1, Math.max(0, (150 - r) / 150));
    const rx = r + (maxRx - r) * t;
    return { cx, cy, rx, ry: r, tilt: 0 };
  }
  const ry = availableRy;
  // Narrow screens: stretch into a tall ellipse using the full width.
  // Tilt it (radians) so left/right nodes don't share a row and collide labels.
  // Never place node centers outside very narrow canvases.
  const rx = Math.min(cx, Math.max(60, cx - 40));
  return { cx, cy, rx, ry, tilt: -0.12 };
}
