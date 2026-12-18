export function formatLifeSpan(birthDate: string | null, deathDate: string | null): string | null {
  const birthYear = birthDate?.slice(0, 4) || null;
  const deathYear = deathDate?.slice(0, 4) || null;
  if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
  if (birthYear) return `b. ${birthYear}`;
  if (deathYear) return `d. ${deathYear}`;
  return null;
}

export function formatPlaces(birthPlace: string | null, deathPlace: string | null): string | null {
  if (birthPlace && deathPlace && birthPlace !== deathPlace) {
    return `${birthPlace} → ${deathPlace}`;
  }
  return birthPlace ?? deathPlace;
}

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}
