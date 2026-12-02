// Regles d'ajout de membres a un club (partagees client/serveur).
// On ne peut ajouter que ses AMIS (amitie acceptee), jamais soi-meme, ni un
// compte banni de la plateforme, ni quelqu'un avec qui un blocage existe
// (dans un sens ou dans l'autre).

export interface AddableContext {
  selfId: string;
  friendIds: ReadonlySet<string>;
  blockedIds: ReadonlySet<string>;
  bannedIds: ReadonlySet<string>;
}

export interface AddableResult {
  allowed: string[];
  rejected: string[];
}

export function isAddableMember(id: string, ctx: AddableContext): boolean {
  return (
    id !== ctx.selfId &&
    ctx.friendIds.has(id) &&
    !ctx.blockedIds.has(id) &&
    !ctx.bannedIds.has(id)
  );
}

export function partitionAddableMembers(requested: readonly unknown[], ctx: AddableContext): AddableResult {
  const unique = Array.from(new Set(requested.filter((v): v is string => typeof v === 'string' && v.length > 0)));
  return {
    allowed: unique.filter((id) => isAddableMember(id, ctx)),
    rejected: unique.filter((id) => !isAddableMember(id, ctx)),
  };
}

// Paire (a,b) -> id de "l'autre" : utilitaire pour les relations bidirectionnelles.
export function otherPartyIds<T>(rows: readonly T[], selfId: string, a: keyof T, b: keyof T): Set<string> {
  const out = new Set<string>();
  for (const r of rows) {
    const x = String(r[a]);
    const y = String(r[b]);
    out.add(x === selfId ? y : x);
  }
  out.delete(selfId);
  return out;
}
