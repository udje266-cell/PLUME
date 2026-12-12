# PLUME — consignes pour les agents

Application de lecture et d'écriture : React/Vite/TypeScript + Capacitor (Android), serveur Express + Prisma/PostgreSQL + Socket.io (Render).

## Règles de code (ECC — everything-claude-code, licence MIT)
Avant d'écrire ou de relire du code, suivre les règles de `.claude/rules/ecc/` :
- `common/` (style, sécurité, tests, revue, git) ;
- `typescript/`, `react/`, `web/` pour ce projet.

Agents de revue et de correction : `.claude/agents/` (code-reviewer, security-reviewer, typescript-reviewer, react-reviewer, database-reviewer, tdd-guide, build-error-resolver…).

## Contraintes du projet
- Jamais de secret (mots de passe, URL de base de production, clés API, keystore) dans le code ou les commits.
- Messages de commit sans accents.
- Vérifier avant de pousser : `npx tsc --noEmit`, `npx vitest run`, `npm run build`, puis `npm run test:e2e` (base PostgreSQL locale) dès qu'un écran ou un parcours change.
