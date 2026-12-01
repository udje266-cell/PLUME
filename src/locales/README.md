# Traductions PLUME

Langues : `fr` (source, par défaut), `en`, `es`, `pt`, `ar` (RTL), `de`.
Infrastructure : `src/i18n/` (i18next + react-i18next, chargement **statique** de
`src/locales/<lang>/<namespace>.json`, donc disponible hors ligne dans l'APK).

## Règle d'or : une modif = les 6 langues
Toute clé ajoutée, renommée ou supprimée l'est dans **les 6 fichiers** du namespace,
dans le même commit. `src/i18n/locales.test.ts` échoue sinon (mêmes clés que `fr`,
mêmes variables `{{…}}` et balises `<…>`).

## Un namespace par écran (un fichier par agent = pas de conflit)
| Namespace | Contenu |
|---|---|
| `common` | mots partagés : `cancel`, `save`, `close`, `back`, `retry`, `reload`, `delete`, `roles.*`… (ne pas y mettre de texte propre à un écran) |
| `nav` | barre du bas, en-tête, volet latéral (`MainNavigation`, `LateralMenu`) |
| `settings` | Paramètres (`components/settings/**`) |
| `auth` | connexion / inscription (`AuthView`) |
| `app` | `App.tsx` (toasts, bannières, écrans d'erreur), `ErrorBoundary`, `main.tsx` |
| à créer | `home`, `explore`, `library`, `detail`, `reader`, `write`, `editor`, `profile`, `messages`, `clubs`, `admin`, `achievements`… |

Pour un nouvel écran : crée `src/locales/<lang>/<ns>.json` dans les 6 dossiers (le
chargement est automatique, rien à déclarer).

## Clés
- camelCase, hiérarchie par zone : `login.title`, `privacy.showFollowers.desc`, `errors.loginFailed`.
- La clé décrit le **rôle**, pas le texte (`deleteConfirm`, pas `veuxTuVraiment`).
- Pas de concaténation de phrases : une phrase = une clé, avec interpolation
  `{{name}}`. Pour du gras / un lien dans une phrase : `<Trans>` avec balises nommées
  (`"Lu par <b>{{count}}</b>"`).
- **Pas de suffixes de pluriel** (`_one`/`_other`) : l'arabe a 6 formes. Formule la
  phrase sans accord (`"Brouillons : {{count}}"`).
- Les **valeurs stockées** (genres, statuts `Brouillon`/`Publié`, rôles `Lecteur`/`Auteur`,
  thèmes `Sépia`…) restent en français dans le code/la base : on traduit seulement
  l'**affichage** (`t(\`genres.${slug}\`)`), jamais la valeur envoyée à l'API.

## Dans le code
```tsx
import { useTranslation } from 'react-i18next';
const { t } = useTranslation('profile');      // namespace de l'écran
t('header.title');                            // clé du namespace
t('common:cancel');                           // mot partagé
t('stats.reads', { count: formatNumber(n) }); // interpolation
```
Hors composant (toast, classe) : `import i18n from '../i18n'; i18n.t('app:…')`.

Dates / nombres : **jamais** `toLocaleString('fr-FR')` ; utiliser
`formatDate`, `formatNumber`, `formatRelative` de `src/i18n/format.ts`.

## Style
- Français : **tutoiement**. Anglais neutre et chaleureux, espagnol **tú**,
  portugais (Brésil) **você**, allemand **du**, arabe standard moderne simple.
- Traductions naturelles, pas mot à mot ; garder la même longueur approximative
  (les boutons sont étroits sur mobile).

## RTL (arabe)
`<html dir="rtl">` est posé automatiquement. Dans les fichiers que tu touches :
classes logiques Tailwind (`ps-/pe-`, `ms-/me-`, `start-/end-`, `text-start`,
`rounded-s/e`, `border-s/e`), et `rtl:rotate-180` sur les flèches/chevrons
directionnels. Entourer les e-mails, codes et URL de `dir="ltr"`.
