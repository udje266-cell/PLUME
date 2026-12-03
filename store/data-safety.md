# Formulaire « Sécurité des données » — réponses proposées (PLUME 1.5.0)

Déduites de `prisma/schema.prisma`, `server.ts`, `src/utils/` et `src/content/privacyPolicy.ts` (état du code au 2 décembre 2026). **À relire** si la configuration de production change (fonctions IA réactivées, nouveau SDK, etc.).

## 1. Questions générales

| Question | Réponse |
|---|---|
| L'application collecte-t-elle ou partage-t-elle des données utilisateur des types requis ? | **Oui** |
| Toutes les données collectées sont-elles chiffrées en transit ? | **Oui** (HTTPS/TLS vers le serveur Render, WSS pour Socket.io, HTTPS vers Cloudinary, Brevo, Google, Google Cloud TTS, ElevenLabs) |
| Fournissez-vous un moyen de demander la suppression des données ? | **Oui** : dans l'app (Paramètres > Données > Supprimer mon compte, aussi dans Paramètres > Compte). URL web : https://plume-app-fudd.onrender.com/delete-account.html |
| Comptes : l'app permet-elle de créer un compte ? | Oui (e-mail + mot de passe avec code de vérification, ou « Continuer avec Google ») |
| Export des données | Oui, dans l'app (Paramètres > Données > Exporter, endpoint `/api/me/export`, fichier JSON) — à mentionner dans la politique, pas une question du formulaire. |
| Engagement Families Policy | Non applicable (public 13 ans et +, voir content-rating.md) |
| Validation de sécurité indépendante (MASA) | Non (facultatif) |

## 2. Données collectées

« Collectée » = transmise hors de l'appareil. « Partagée » = transmise à un **tiers** autre qu'un sous-traitant agissant pour nous (Google considère que les sous-traitants — Render, Neon, Cloudinary, Brevo, FCM, Google Cloud TTS, ElevenLabs, GitHub — ne constituent **pas** un partage). Aucune donnée n'est vendue ni utilisée pour de la publicité.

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

**Voix hors ligne Piper (sur l'appareil)** : synthèse 100 % locale (WebAssembly), **aucun texte envoyé** → rien à déclarer. Le modèle de voix est téléchargé depuis Hugging Face / jsDelivr (simple téléchargement de fichier public, sans donnée utilisateur) et stocké sur l'appareil ; l'utilisateur peut le supprimer (Paramètres › Lecture).

**Synthèse vocale (Google Cloud Text-to-Speech en principal, ElevenLabs en secours)** : avec la voix de l'appareil, rien n'est envoyé. Quand l'utilisateur choisit la **voix naturelle**, le texte du chapitre écouté est envoyé par notre serveur à Google Cloud TTS (ou, à défaut, ElevenLabs ; sous-traitants, États-Unis), l'audio étant ensuite mis en cache côté serveur, pour générer l'audio ; aucune donnée de compte n'est transmise. Il s'agit du contenu de l'histoire (publié par l'auteur), traité par un sous-traitant → pas un « partage » au sens de Google. Si le chapitre lu est un brouillon de l'utilisateur lui-même, cocher par prudence « Autre contenu généré par l'utilisateur » : collecté, **non partagé** (sous-traitant), finalité Fonctionnalité — déjà le cas dans le tableau. La politique de confidentialité le décrit (section 5).

**Fonctions IA** (assistant d'écriture, traduction automatique, analyse de recommandations) : **désactivées** (`AI_*_ENABLED` absentes). Si elles sont réactivées un jour, le texte soumis partira chez DeepSeek/Google → mettre à jour ce formulaire (« Autre contenu généré par l'utilisateur » : **partagé**).

## 3. Pratiques de sécurité à déclarer
- Données chiffrées en transit : **Oui**.
- Mots de passe stockés sous forme de hash (bcrypt), jamais en clair.
- Suppression du compte possible par l'utilisateur : **Oui** (in-app + URL web à fournir).
- Public : 13 ans et plus (vérification de la date de naissance à l'inscription).

## 4. URL à renseigner
- Politique de confidentialité : https://plume-app-fudd.onrender.com/privacy.html
- Suppression de compte : https://plume-app-fudd.onrender.com/delete-account.html
- Conditions d'utilisation : https://plume-app-fudd.onrender.com/terms.html
- Normes de sécurité des enfants : https://plume-app-fudd.onrender.com/child-safety.html

## 5. À vérifier avant d'envoyer
- [x] Éditeur (D. Group, Abidjan, Côte d'Ivoire) et contact (udje266@gmail.com) renseignés dans la politique.
- [x] ElevenLabs actif en production : déclaré ci-dessus et dans la politique.
- [x] Google Cloud Text-to-Speech (voix naturelle principale) : déclaré ci-dessus et dans la politique.
- [ ] Confirmer que les variables `AI_*_ENABLED` sont bien absentes en production.
- [ ] Confirmer la région de la base Neon (la politique dit « Union européenne »).
- [ ] Faire relire la politique et les CGU par un juriste.
