import { NextResponse } from "next/server";
import {
  InvalidKinshipError,
  InvalidPersonError,
  KinshipNotFoundError,
  PersonNotFoundError,
} from "@/lib/repositories/family-repository";

export function repositoryErrorResponse(error: unknown): NextResponse {
  if (error instanceof PersonNotFoundError || error instanceof KinshipNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof InvalidPersonError || error instanceof InvalidKinshipError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  console.error(error);
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body must be JSON." }, { status: 400 }),
    };
  }
}
