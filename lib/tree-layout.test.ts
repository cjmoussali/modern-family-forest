import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layoutFamilyTree, NODE_HEIGHT, NODE_WIDTH } from "./tree-layout.ts";
import type { PersonNode } from "../types/family.ts";

function person(
  id: string,
  links: Partial<Pick<PersonNode, "parentIds" | "partnerIds">> = {},
): PersonNode {
  return {
    id,
    name: id,
    pronouns: null,
    isRedacted: false,
    birthDate: null,
    deathDate: null,
    birthPlace: null,
    deathPlace: null,
    thumbnailUrl: null,
    parentIds: links.parentIds ?? [],
    partnerIds: links.partnerIds ?? [],
  };
}

describe("layoutFamilyTree", () => {
  it("returns an empty layout for no people", () => {
    const layout = layoutFamilyTree([]);
    assert.deepEqual(layout, { nodes: [], hubs: [], edges: [], width: 0, height: 0 });
  });

  it("places a single node and ignores null fields", () => {
    const layout = layoutFamilyTree([person("ada")]);
    assert.equal(layout.nodes.length, 1);
    assert.equal(layout.hubs.length, 0);
    assert.equal(layout.edges.length, 0);
    assert.equal(layout.nodes[0]?.generation, 0);
    assert.ok(layout.width > 0 && layout.height > 0);
  });

  it("places children below parents and keeps partners on one generation", () => {
    const layout = layoutFamilyTree([
      person("helen", { partnerIds: ["thomas"] }),
      person("thomas", { partnerIds: ["helen"] }),
      person("claire", { parentIds: ["helen", "thomas"], partnerIds: ["omar"] }),
      person("omar", { partnerIds: ["claire"] }),
      person("maya", { parentIds: ["claire", "omar"], partnerIds: ["eli"] }),
      person("eli", { partnerIds: ["maya"] }),
      person("sofia", { parentIds: ["maya", "eli"] }),
    ]);

    const byId = new Map(layout.nodes.map((node) => [node.id, node]));
    const helen = byId.get("helen");
    const claire = byId.get("claire");
    const maya = byId.get("maya");
    const eli = byId.get("eli");
    const sofia = byId.get("sofia");

    assert.ok(helen && claire && maya && eli && sofia);
    assert.ok(claire.y > helen.y);
    assert.equal(eli.generation, maya.generation);
    assert.equal(sofia.generation, maya.generation + 1);
    assert.ok(sofia.y >= maya.y + NODE_HEIGHT);
    assert.equal(
      layout.edges.filter((edge) => edge.kind === "partner" && edge.fromId === "helen").length,
      1,
    );
    assert.equal(layout.hubs.filter((hub) => hub.memberIds.includes("helen")).length, 1);
  });

  it("ignores dangling relationship ids", () => {
    const layout = layoutFamilyTree([
      person("ada", { parentIds: ["missing"], partnerIds: ["also-missing"] }),
    ]);
    assert.equal(layout.nodes.length, 1);
    assert.equal(layout.edges.length, 0);
    assert.equal(layout.hubs.length, 0);
    assert.equal(layout.nodes[0]?.generation, 0);
  });

  it("finishes when parent links form a cycle", () => {
    const layout = layoutFamilyTree([
      person("a", { parentIds: ["b"] }),
      person("b", { parentIds: ["a"] }),
    ]);
    assert.equal(layout.nodes.length, 2);
    assert.ok(layout.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y)));
  });

  it("keeps the first node when ids are duplicated", () => {
    const layout = layoutFamilyTree([person("ada"), person("ada", { parentIds: ["ghost"] })]);
    assert.equal(layout.nodes.length, 1);
    assert.equal(layout.edges.length, 0);
  });

  it("draws one hub for a triad and an edge for each member", () => {
    const layout = layoutFamilyTree([person("ari"), person("bo"), person("cass")], {
      partnerships: [{ id: "triad", memberIds: ["ari", "bo", "cass"] }],
    });
    assert.equal(layout.hubs.length, 1);
    assert.deepEqual([...layout.hubs[0].memberIds].sort(), ["ari", "bo", "cass"]);
    assert.equal(layout.edges.filter((edge) => edge.kind === "partner").length, 3);
    assert.equal(new Set(layout.nodes.map((node) => node.generation)).size, 1);
  });

  it("places a child under three parents", () => {
    const layout = layoutFamilyTree(
      [person("ari"), person("bo"), person("cass"), person("ren")],
      {
        parentEdges: [
          { id: "g1", parentId: "ari", childId: "ren", stroke: "dotted" },
          { id: "g2", parentId: "bo", childId: "ren", stroke: "dotted" },
          { id: "c1", parentId: "cass", childId: "ren", stroke: "solid" },
        ],
      },
    );
    const ren = layout.nodes.find((node) => node.id === "ren");
    const ari = layout.nodes.find((node) => node.id === "ari");
    assert.ok(ren && ari);
    assert.ok(ren.y > ari.y);
    assert.equal(layout.edges.filter((edge) => edge.kind === "parent").length, 3);
    assert.equal(ren.generation, ari.generation + 1);
  });

  it("separates disconnected clusters", () => {
    const layout = layoutFamilyTree([
      person("anna", { parentIds: [], partnerIds: [] }),
      person("aaron", { parentIds: ["anna"] }),
      person("mia"),
      person("zoe"),
      person("zed", { parentIds: ["zoe"] }),
    ]);
    const byId = new Map(layout.nodes.map((node) => [node.id, node]));
    const anna = byId.get("anna");
    const mia = byId.get("mia");
    assert.ok(anna && mia);
    const gap = mia.x - (anna.x + NODE_WIDTH);
    assert.ok(gap >= 100, `expected a forest gap, got ${gap}`);
  });

  it("drops a partnership that has only one known member", () => {
    const layout = layoutFamilyTree([person("ada")], {
      partnerships: [{ id: "broken", memberIds: ["ada", "missing"] }],
    });
    assert.equal(layout.hubs.length, 0);
    assert.equal(layout.edges.length, 0);
  });
});
