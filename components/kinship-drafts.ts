import type { ParentageInput, PartnershipInput } from "@/types/family";

export const SELF_ID = "self";

export type KinshipDrafts = {
  parentage: ParentageInput[];
  partnerships: PartnershipInput[];
};

export const EMPTY_DRAFTS: KinshipDrafts = { parentage: [], partnerships: [] };
