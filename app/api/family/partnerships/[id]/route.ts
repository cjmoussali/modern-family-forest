import { NextResponse } from "next/server";
import { readJson, repositoryErrorResponse } from "@/lib/api/http";
import { getFamilyRepository } from "@/lib/repositories";
import { parsePartnershipInput } from "@/lib/validation/kinship-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = parsePartnershipInput(body.value);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const partnership = getFamilyRepository().updatePartnership(id, parsed.value);
    return NextResponse.json({ partnership });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    getFamilyRepository().deletePartnership(id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
