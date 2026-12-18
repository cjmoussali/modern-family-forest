import { NextResponse } from "next/server";
import { repositoryErrorResponse, readJson } from "@/lib/api/http";
import { getFamilyRepository } from "@/lib/repositories";
import { parsePersonInput } from "@/lib/validation/person-input";
import type { FamilyTreeData } from "@/types/family";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    const data: FamilyTreeData = getFamilyRepository().getSnapshot();
    return NextResponse.json(data);
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = parsePersonInput(body.value);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const person = getFamilyRepository().createPerson(parsed.value);
    return NextResponse.json({ person }, { status: 201 });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
