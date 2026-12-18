import { SELF_ID, type KinshipDrafts } from "@/components/kinship-drafts";

export async function sendJson<T>(url: string, method: "POST" | "PATCH", body: unknown): Promise<T> {
  const response = await request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await readPayload(response)) as T;
}

export async function deleteResource(url: string): Promise<void> {
  const response = await request(url, { method: "DELETE" });
  if (response.status === 204) return;
  await readPayload(response);
}

export async function flushKinshipDrafts(personId: string, drafts: KinshipDrafts): Promise<void> {
  for (const link of drafts.parentage) {
    await sendJson("/api/family/parentage", "POST", {
      ...link,
      parentPersonId: link.parentPersonId === SELF_ID ? personId : link.parentPersonId,
      childPersonId: link.childPersonId === SELF_ID ? personId : link.childPersonId,
    });
  }
  for (const partnership of drafts.partnerships) {
    const memberIds = partnership.memberIds.map((id) => (id === SELF_ID ? personId : id));
    if (!memberIds.includes(personId)) memberIds.push(personId);
    await sendJson("/api/family/partnerships", "POST", { ...partnership, memberIds });
  }
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error("Could not reach the server.");
  }
}

async function readPayload(response: Response): Promise<unknown> {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(payload?.error ?? "Request failed.");
  return payload;
}
