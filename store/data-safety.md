# Formulaire « Sécurité des données » — réponses proposées (PLUME 1.5.0)

Déduites de `prisma/schema.prisma`, `server.ts`, `src/utils/` et `src/content/privacyPolicy.ts` (état du code au 2 décembre 2026). **À relire** si la configuration de production change (fonctions IA réactivées, nouveau SDK, etc.).

## 1. Questions générales

| Question | Réponse |
|---|---|
| L'application collecte-t-elle ou partage-t-elle des données utilisateur des types requis ? | **Oui** |
| Toutes les données collectées sont-elles chiffrées en transit ? | **Oui** (HTTPS/TLS vers le serveur Render, WSS pour Socket.io, HTTPS vers Cloudinary, Brevo, Google, ElevenLabs) |
| Fournissez-vous un moyen de demander la suppression des données ? | **Oui** : dans l'app (Paramètres > Compte > Supprimer mon compte, avec ré-authentification). Prévoir aussi une **URL web** de demande de suppression (exigée par Google, voir checklist). |
| Comptes : l'app permet-elle de créer un compte ? | Oui (e-mail + mot de passe avec code de vérification, ou « Continuer avec Google ») |
| Export des données | Oui, dans l'app (Paramètres > Données > Exporter, endpoint `/api/me/export`, fichier JSON) — à mentionner dans la politique, pas une question du formulaire. |
| Engagement Families Policy | Non applicable (public 13 ans et +, voir content-rating.md) |
| Validation de sécurité indépendante (MASA) | Non (facultatif) |

## 2. Données collectées

« Collectée » = transmise hors de l'appareil. « Partagée » = transmise à un **tiers** autre qu'un sous-traitant agissant pour nous (Google considère que les sous-traitants — Render, Cloudinary, Brevo, FCM — ne constituent **pas** un partage). Aucune donnée n'est vendue ni utilisée pour de la publicité.

| Catégorie Google | Type | Collectée | Partagée | Facultative ? | Finalités |
|---|---|---|---|---|---|
| Informations personnelles | **Nom** (pseudo, nom Google si connexion Google) | Oui | Non | Obligatoire | Fonctionnalité de l'app, Gestion du compte |
| Informations personnelles | **Adresse e-mail** | Oui | Non | Obligatoire | Gestion du compte, Communications (e-mails transactionnels), Sécurité/prévention de la fraude |
| Informations personnelles | **ID utilisateur** (id interne, identifiant Google) | Oui | Non | Obligatoire | Fonctionnalité, Gestion du compte |
| Informations personnelles | **Autres infos** : date de naissance, sexe (facultatif), biographie, genres préférés | Oui | Non | Date de naissance obligatoire, le reste facultatif | Fonctionnalité, Gestion du compte, Sécurité (âge minimum 13 ans) |
| Messages | **Autres messages intégrés à l'app** (messages privés, messages de clubs, commentaires, réponses) | Oui | Non | Facultatif | Fonctionnalité de l'app |
| Photos et vidéos | **Photos** (avatar, bannière, couvertures, images envoyées) | Oui | Non | Facultatif | Fonctionnalité, Personnalisation |
| Photos et vidéos | **Vidéos** (vidéos/stickers vidéo envoyés en message) | Oui | Non | Facultatif | Fonctionnalité |
| Fichiers audio | **Enregistrements vocaux** (notes vocales en message) | Oui | Non | Facultatif | Fonctionnalité |
| Fichiers et documents | Fichiers .docx/.txt importés (convertis en chapitres) | Oui | Non | Facultatif | Fonctionnalité |
| Activité dans l'app | **Interactions** (lectures, progression, likes, notes, favoris, abonnements, trophées) | Oui | Non | Obligatoire (inhérent au service) | Fonctionnalité, Personnalisation (sélection pour toi), Analyse (statistiques agrégées pour les auteurs) |
| Activité dans l'app | **Autre contenu généré par l'utilisateur** (histoires, chapitres, notes de passage, citations, sondages) | Oui | Non | Facultatif | Fonctionnalité |
| Activité dans l'app | **Historique de recherche dans l'app** | Oui (requête traitée par le serveur, non conservée en historique) | Non | Facultatif | Fonctionnalité — *peut être déclaré « traité de manière éphémère »* |
| Informations sur l'application et performances | **Journaux de plantage** (`/api/client-error`) | Oui | Non | Obligatoire | Analyse / diagnostic |
| Informations sur l'application et performances | **Diagnostic** (modèle d'appareil dans les rapports de support) | Oui | Non | Facultatif | Assistance |
| Identifiants de l'appareil ou autres | **ID de l'appareil** (jeton de notification FCM / Web Push) | Oui | Non | Facultatif (si notifications autorisées) | Fonctionnalité (notifications) |

**Non collectées** : position (précise ou approximative), contacts, agenda, santé/fitness, informations financières, historique web, liste des applications installées, identifiant publicitaire.

**Appels vocaux** : audio transmis en WebRTC entre participants (pair-à-pair, chiffré DTLS-SRTP), non enregistré par le serveur → pas une collecte au sens de Google ; le flux peut transiter par un relais TURN sans stockage.

**Synthèse vocale** : sur Android, la lecture audio utilise le moteur TTS **de l'appareil** (rien n'est envoyé). Si `ELEVENLABS_API_KEY` est configurée en production, le texte du passage écouté est envoyé à ElevenLabs : c'est du contenu public de l'histoire, pas une donnée personnelle de l'utilisateur ; aucune déclaration supplémentaire n'est nécessaire, mais la politique de confidentialité le mentionne déjà.

**Fonctions IA** (assistant d'écriture, traduction automatique, analyse de recommandations) : **désactivées** (`AI_*_ENABLED` absentes). Si elles sont réactivées un jour, le texte soumis partira chez DeepSeek/Google → mettre à jour ce formulaire (« Autre contenu généré par l'utilisateur » : **partagé**).

## 3. Pratiques de sécurité à déclarer
- Données chiffrées en transit : **Oui**.
- Mots de passe stockés sous forme de hash (bcrypt), jamais en clair.
- Suppression du compte possible par l'utilisateur : **Oui** (in-app + URL web à fournir).
- Public : 13 ans et plus (vérification de la date de naissance à l'inscription).

## 4. À vérifier par toi avant d'envoyer
- [ ] URL publique de la politique de confidentialité (ex. `https://<ton-domaine>/privacy.html`, fichier `public/privacy.html`) et URL de **demande de suppression** de compte.
- [ ] Remplir les champs « A COMPLETER » de `src/content/privacyPolicy.ts` (éditeur, adresse, e-mail de contact).
- [ ] Confirmer que ElevenLabs est (ou non) activé en production, et que les variables `AI_*_ENABLED` sont bien absentes.
