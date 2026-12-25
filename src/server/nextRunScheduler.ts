/**
 * Minuterie « au prochain rendez-vous » pour la publication programmee.
 *
 * Avant : le serveur interrogeait la base CHAQUE MINUTE. Neon (offre gratuite)
 * ne se met en veille qu'apres 5 min sans requete : la base restait donc
 * allumee 24 h/24 et epuisait son quota de calcul mensuel.
 *
 * Maintenant : on lit UNE fois la prochaine echeance, on dort jusqu'a elle
 * (au plus `safetyMs`), on publie, puis on relit la suivante. Une
 * programmation ou une modification de chapitre appelle `rearm()`.
 * Base injoignable : nouvel essai apres `retryMs` ; les chapitres dont l'heure
 * est passee entre-temps sont publies des que la base repond.
 */
export interface NextRunSchedulerOptions {
  /** Prochaine echeance (date la plus proche), ou null s'il n'y en a aucune. */
  findNextDue: () => Promise<Date | null>;
  /** Publie ce qui est arrive a echeance (ne doit pas lever d'erreur). */
  run: () => Promise<void>;
  /** Delai maximal entre deux passages, meme sans echeance connue. */
  safetyMs: number;
  /** Delai avant un nouvel essai si la lecture de l'echeance echoue. */
  retryMs: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  onError?: (error: unknown) => void;
}

export interface NextRunScheduler {
  /** Premier passage (rattrapage) puis armement sur la prochaine echeance. */
  start: () => Promise<void>;
  /** Relit la prochaine echeance et reprogramme la minuterie. */
  rearm: () => Promise<void>;
  stop: () => void;
  /** Delai (ms) de la minuterie armee, ou null (pour les tests et les journaux). */
  pendingDelay: () => number | null;
}

/** setTimeout plafonne a ~24,8 jours (au-dela, Node declenche tout de suite). */
export const MAX_TIMER_MS = 2_147_483_647;

export function createNextRunScheduler(opts: NextRunSchedulerOptions): NextRunScheduler {
  const now = opts.now ?? Date.now;
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    (t as { unref?: () => void }).unref?.();
    return t;
  });
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let handle: unknown = null;
  let delay: number | null = null;
  let stopped = false;
  // Generation : seule la derniere relecture lancee peut armer la minuterie
  // (deux relectures concurrentes ne se marchent pas dessus).
  let generation = 0;

  const disarm = () => {
    if (handle !== null) clearTimer(handle);
    handle = null;
    delay = null;
  };

  const arm = (ms: number) => {
    disarm();
    if (stopped) return;
    const safe = Math.min(Math.max(0, Math.floor(ms)), MAX_TIMER_MS);
    delay = safe;
    handle = setTimer(() => { handle = null; delay = null; void tick(); }, safe);
  };

  const rearm = async () => {
    if (stopped) return;
    const gen = ++generation;
    try {
      const next = await opts.findNextDue();
      if (gen !== generation || stopped) return;
      if (!next) { arm(opts.safetyMs); return; }
      arm(Math.min(opts.safetyMs, next.getTime() - now()));
    } catch (error) {
      opts.onError?.(error);
      if (gen !== generation || stopped) return;
      arm(opts.retryMs);
    }
  };

  const tick = async () => {
    if (stopped) return;
    try { await opts.run(); } catch (error) { opts.onError?.(error); }
    await rearm();
  };

  return {
    start: tick,
    rearm,
    stop: () => { stopped = true; generation++; disarm(); },
    pendingDelay: () => delay,
  };
}
