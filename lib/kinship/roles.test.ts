import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activeRoleBadges,
  facetStroke,
  facetsInView,
  isParentageFacet,
  isPartnershipKind,
  legendForView,
  projectKinship,
} from "./roles.ts";
import type { ParentageLink, Partnership } from "../../types/family.ts";

function partnership(overrides: Partial<Partnership> = {}): Partnership {
  return {
    id: "p1",
    kind: "married",
    status: "active",
    startDate: null,
    endDate: null,
    label: null,
    notes: null,
    memberIds: ["a", "b"],
    ...overrides,
  };
}

function parentage(overrides: Partial<ParentageLink> = {}): ParentageLink {
  return {
    id: "l1",
    parentPersonId: "a",
    childPersonId: "c",
    facet: "legal",
    certainty: "confirmed",
    visibility: "public",
    note: null,
    ...overrides,
  };
}

const people = [{ id: "a", parentIds: ["missing"] }, { id: "b", parentIds: [] }, { id: "c", parentIds: ["a"] }];

describe("kinship roles", () => {
  it("keeps caregiving facets out of the genetic view", () => {
    assert.ok(facetsInView("caregiving-legal").includes("step"));
    assert.equal(facetsInView("caregiving-legal").includes("genetic"), false);
    assert.ok(facetsInView("genetic-gestational").includes("gestational"));
    assert.equal(facetsInView("full").length, 7);
  });

  it("maps facets to strokes from the registry", () => {
    assert.equal(facetStroke("genetic"), "dotted");
    assert.equal(facetStroke("gestational"), "dashed");
    assert.equal(facetStroke("legal"), "solid");
    assert.equal(facetStroke("step"), "dashed");
    assert.equal(isParentageFacet("legal"), true);
    assert.equal(isPartnershipKind("co-parent"), true);
    assert.equal(isPartnershipKind("spouse"), false);
  });

  it("filters a mixed graph by view", () => {
    const data = {
      people,
      partnerships: [partnership()],
      parentageLinks: [
        parentage({ id: "legal", facet: "legal" }),
        parentage({ id: "gene", facet: "genetic", parentPersonId: "b" }),
        parentage({ id: "self", facet: "caregiving", parentPersonId: "c", childPersonId: "c" }),
        parentage({ id: "gone", facet: "step", parentPersonId: "missing" }),
      ],
    };

    const care = projectKinship(data, "caregiving-legal");
    assert.deepEqual(
      care.parentEdges.map((edge) => edge.id),
      ["legal"],
    );
    assert.equal(care.partnerships.length, 1);

    const genetic = projectKinship(data, "genetic-gestational");
    assert.deepEqual(
      genetic.parentEdges.map((edge) => edge.id),
      ["gene"],
    );
    assert.equal(genetic.partnerships.length, 0);
    assert.equal(genetic.parentEdges[0]?.stroke, "dotted");

    const full = projectKinship(data, "full");
    assert.equal(full.parentEdges.length, 2);
    assert.equal(full.partnerships.length, 1);
  });

  it("falls back to parent ids only when no parentage links exist", () => {
    const projected = projectKinship(
      { people, partnerships: [], parentageLinks: [] },
      "caregiving-legal",
    );
    assert.deepEqual(
      projected.parentEdges.map((edge) => edge.parentId),
      ["a"],
    );
    const genetic = projectKinship(
      { people, partnerships: [], parentageLinks: [] },
      "genetic-gestational",
    );
    assert.equal(genetic.parentEdges.length, 0);
  });

  it("describes the visible strokes in the legend", () => {
    const care = legendForView("caregiving-legal");
    assert.ok(care.some((item) => item.stroke === "bond"));
    assert.equal(legendForView("genetic-gestational").some((item) => item.stroke === "bond"), false);
  });

  it("shows at most two active partnership roles", () => {
    const badges = activeRoleBadges("a", [
      partnership({ id: "ended", status: "ended", kind: "married" }),
      partnership({ id: "nest", kind: "nesting", memberIds: ["a", "b", "c"], label: "Home" }),
      partnership({ id: "co", kind: "co-parent", memberIds: ["a", "d"] }),
      partnership({ id: "extra", kind: "partner", memberIds: ["a", "e"] }),
    ]);
    assert.deepEqual(badges, ["Home", "Co-parent"]);
  });
});
