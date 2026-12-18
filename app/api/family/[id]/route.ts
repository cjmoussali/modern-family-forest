import { NextResponse } from "next/server";
import { repositoryErrorResponse, readJson } from "@/lib/api/http";
import { getFamilyRepository } from "@/lib/repositories";
import { parsePersonInput } from "@/lib/validation/person-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const person = getFamilyRepository().getPerson(id);
    if (!person) {
      return NextResponse.json({ error: `No person exists with id "${id}".` }, { status: 404 });
    }
    return NextResponse.json({ person });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = parsePersonInput(body.value, id);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const person = getFamilyRepository().updatePerson(id, parsed.value);
    return NextResponse.json({ person });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    getFamilyRepository().deletePerson(id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
