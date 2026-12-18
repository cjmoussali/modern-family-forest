import type {
  ParentageInput,
  ParentageLink,
  Partnership,
  PartnershipInput,
  PersonInput,
  PersonNode,
  FamilyTreeData,
} from "@/types/family";

export interface FamilyRepository {
  listPeople(): PersonNode[];
  getSnapshot(): FamilyTreeData;
  getPerson(id: string): PersonNode | null;
  createPerson(input: PersonInput): PersonNode;
  updatePerson(id: string, input: PersonInput): PersonNode;
  deletePerson(id: string): void;
  createPartnership(input: PartnershipInput): Partnership;
  updatePartnership(id: string, input: PartnershipInput): Partnership;
  deletePartnership(id: string): void;
  createParentageLink(input: ParentageInput): ParentageLink;
  updateParentageLink(id: string, input: ParentageInput): ParentageLink;
  deleteParentageLink(id: string): void;
}

export class PersonNotFoundError extends Error {
  readonly code = "PERSON_NOT_FOUND";

  constructor(readonly personId: string) {
    super(`No person exists with id "${personId}".`);
    this.name = "PersonNotFoundError";
  }
}

export class InvalidPersonError extends Error {
  readonly code = "INVALID_PERSON";

  constructor(message: string) {
    super(message);
    this.name = "InvalidPersonError";
  }
}

export class KinshipNotFoundError extends Error {
  readonly code = "KINSHIP_NOT_FOUND";

  constructor(
    readonly kind: "partnership" | "parentage",
    readonly kinshipId: string,
  ) {
    super(
      kind === "partnership"
        ? `No partnership exists with id "${kinshipId}".`
        : `No parentage link exists with id "${kinshipId}".`,
    );
    this.name = "KinshipNotFoundError";
  }
}

export class InvalidKinshipError extends Error {
  readonly code = "INVALID_KINSHIP";

  constructor(message: string) {
    super(message);
    this.name = "InvalidKinshipError";
  }
}
