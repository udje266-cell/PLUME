import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Express 4 ne capture pas les promesses rejetées : un handler async qui lève
 * laisse la requête pendante. Ce wrapper transmet l'erreur à `next`, ce qui
 * produit une réponse 500 au lieu d'un timeout côté client.
 */
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler {
  return (req, res, next) => {
    try {
      const out = fn(req, res, next);
      if (out && typeof (out as Promise<unknown>).catch === 'function') {
        (out as Promise<unknown>).catch((err: unknown) => {
          console.error('[route]', req.method, req.path, err);
          if (res.headersSent) return;
          next(err);
        });
      }
    } catch (err) {
      next(err);
    }
  };
}

const METHODS = ['get', 'post', 'put', 'delete', 'patch'] as const;

/**
 * Enveloppe automatiquement (via asyncHandler) tous les handlers des routes
 * déclarées APRÈS cet appel. `app.get(name)` à un seul argument (lecture de
 * réglage) n'est pas touché.
 */
export function wrapAsyncRoutes(app: Express): void {
  for (const method of METHODS) {
    const original = (app as any)[method].bind(app);
    (app as any)[method] = (...args: unknown[]) => {
      if (args.length < 2) return original(...args);
      const [routePath, ...handlers] = args;
      return original(routePath, ...handlers.map((h) => (typeof h === 'function' ? asyncHandler(h as any) : h)));
    };
  }
}
