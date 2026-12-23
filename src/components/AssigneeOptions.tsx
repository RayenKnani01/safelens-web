import type { Assignee } from "../lib/actions";

/** Personnes à choisir, celles qui travaillent sur le site en premier. Les autres restent possibles (remplacement). */
export function AssigneeOptions({ people, siteId }: { people: Assignee[]; siteId?: string | null }) {
  const option = (p: Assignee) => <option key={p.id} value={p.id}>{p.fullName}</option>;
  const here = siteId ? people.filter((p) => p.siteIds?.includes(siteId)) : [];
  if (!here.length) return <>{people.map(option)}</>;
  return (
    <>
      <optgroup label="Sur ce site">{here.map(option)}</optgroup>
      <optgroup label="Autres sites">{people.filter((p) => !here.includes(p)).map(option)}</optgroup>
    </>
  );
}
