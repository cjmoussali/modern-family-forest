import { connection } from "next/server";
import { FamilyTreeApp } from "@/components/FamilyTreeApp";
import { getFamilyRepository } from "@/lib/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function HomePage() {
  await connection();
  const data = getFamilyRepository().getSnapshot();
  return <FamilyTreeApp initialData={data} />;
}
