# Publier PLUME sur Google Play — pas à pas

Pour une personne non technique. Coche au fur et à mesure. Tous les fichiers cités sont dans ce dossier `store/`.

## A. Avant de commencer
- [ ] Avoir un **compte développeur Google Play** (25 $ une fois, sur play.google.com/console). Pour un compte **personnel** créé récemment, Google impose un **test fermé avec au moins 12 testeurs pendant 14 jours** avant la production : prévois 12 adresses Gmail d'amis.
- [ ] Avoir le fichier **.aab** signé de la version 1.5.0 (versionCode 3), fourni par la personne qui gère le code. Garder la clé de signature (keystore) en lieu sûr, **jamais** dans le dépôt.
- [x] Pages légales en ligne (après déploiement, vérifier qu'elles s'ouvrent) :
  - Politique de confidentialité : https://plume-app-fudd.onrender.com/privacy.html
  - Conditions d'utilisation : https://plume-app-fudd.onrender.com/terms.html
  - Suppression de compte : https://plume-app-fudd.onrender.com/delete-account.html
  - Sécurité des enfants : https://plume-app-fudd.onrender.com/child-safety.html
- [x] Adresse e-mail de contact publique : udje266@gmail.com (éditeur : D. Group, Abidjan, Côte d'Ivoire).
- [ ] Faire relire ces pages par un juriste.

## B. Créer l'application
1. Play Console > **Créer une application**.
2. Nom : `PLUME : lire, écrire, partager` · Langue par défaut : **Français (France)** · Type : **Application** · **Gratuite**.
3. Accepter les déclarations (règles du programme, lois export US).

## C. Configurer le contenu de l'application (menu « Contenu de l'application »)
1. **Politique de confidentialité** : coller https://plume-app-fudd.onrender.com/privacy.html
2. **Accès à l'application** : suivre `app-access.md`.
3. **Annonces** : « Non, mon application ne contient pas d'annonces ».
4. **Classification du contenu** : remplir le questionnaire avec `content-rating.md` (adresse e-mail de contact demandée).
5. **Public cible** : 13-15, 16-17, 18+ (voir `content-rating.md`).
6. **Sécurité des données** : suivre `data-safety.md` (URL de suppression de compte : https://plume-app-fudd.onrender.com/delete-account.html).
7. **Applis gouvernementales** : Non. **Fonctionnalités financières** : aucune. **Santé** : aucune.
8. **Normes de sécurité des enfants** (applis sociales) : URL https://plume-app-fudd.onrender.com/child-safety.html ; contact : udje266@gmail.com.
9. **Autorisations sensibles** si demandées : micro (notes vocales, appels), notifications — expliquer leur usage.

## D. Fiche du Store (menu « Croissance > Présence sur le Store > Fiche principale »)
1. Copier depuis `listing/fr.md` : nom, description courte, description longue.
2. **Icône** : `icon-512.png`.
3. **Graphique de présentation** : `feature-graphic.png` (1024×500).
4. **Captures téléphone** : les 8 images de `screenshots/fr/` (dans l'ordre 01 → 08).
5. Catégorie : **Livres et références** · Tags : lecture, écriture, social.
6. Coordonnées : e-mail udje266@gmail.com (obligatoire), site web https://plume-app-fudd.onrender.com (facultatif), politique de confidentialité https://plume-app-fudd.onrender.com/privacy.html.
7. **Traductions** : « Gérer les traductions > Ajouter vos propres traductions » → anglais, espagnol, portugais (Brésil), arabe, allemand, en copiant `listing/en.md`, `es.md`, `pt.md`, `ar.md`, `de.md`. Pour l'anglais, utiliser les captures de `screenshots/en/`. Pour les autres langues, les captures anglaises peuvent servir en attendant.

## E. Tests puis production
1. **Tests > Test interne** : créer une version, importer le `.aab`, notes de version = section « Notes de version » de `listing/fr.md` (+ traductions). Ajouter ton adresse comme testeur, installer, vérifier : inscription, connexion Google, lecture, écriture, messages, notifications.
2. **Test fermé** (obligatoire pour les comptes personnels récents) : 12 testeurs ou plus, 14 jours.
3. **Production** : « Créer une version », réutiliser le même `.aab`, choisir les pays (ou tous), **Envoyer pour examen**. Délai habituel : de quelques heures à 7 jours.
4. Après acceptation : vérifier la fiche sur le Play Store dans 2-3 langues.

## F. Après la publication
- Répondre aux avis, surveiller « Android vitals » (plantages).
- Pour chaque mise à jour : augmenter `versionCode` (et `versionName`), nouvelle version, nouvelles notes de version.
