import { NextResponse } from "next/server";
import { readJson, repositoryErrorResponse } from "@/lib/api/http";
import { getFamilyRepository } from "@/lib/repositories";
import { parsePartnershipInput } from "@/lib/validation/kinship-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = parsePartnershipInput(body.value);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const partnership = getFamilyRepository().createPartnership(parsed.value);
    return NextResponse.json({ partnership }, { status: 201 });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
