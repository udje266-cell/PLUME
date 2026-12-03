# Voix premium (Ryan, Aiden, Serena, Clara) — mise en place pas à pas

[![Ouvrir dans Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/udje266-cell/PLUME/blob/main/colab/plume_premium_voices.ipynb)


Les voix premium sont de très beaux modèles de synthèse vocale, trop lourds pour un
téléphone ou pour le serveur Render. On les fait donc tourner **chaque nuit** sur
un ordinateur à carte graphique **gratuit** de Kaggle (Google). Kaggle fabrique un
fichier audio (MP3) par chapitre publié et par voix, le dépose sur **Cloudinary**,
puis prévient PLUME. Dans le lecteur, si l'audio existe pour la voix choisie, il
est lu ; sinon, la voix habituelle prend le relais avec la mention
« Voix premium en préparation ».

| Voix affichée | Modèle | Licence |
|---|---|---|
| Ryan, Aiden (masculines), Serena (féminine) | Qwen3-TTS 0.6B CustomVoice | Apache-2.0 |
| Clara (Chatterbox) (féminine, voix synthétique par défaut du modèle) | Chatterbox Multilingual (Resemble AI) | MIT — l'audio contient un **filigrane inaudible Perth** (marque « généré par IA ») |

Langues : œuvres en **français** et en **anglais**.

Comptez environ **30 minutes** pour tout installer. Vous n'avez rien à installer sur
votre ordinateur : tout se fait dans le navigateur.

---

> **Nouveau : on utilise désormais Google Colab** (gratuit, carte graphique T4, lancé
> à la main quand vous le souhaitez). Suivez la section **« Colab »** ci-dessous.
> Les étapes Kaggle plus bas restent valables mais ne sont plus nécessaires.

## Colab — lancer un lot pas à pas
Préparation unique : faites d'abord les **étapes 3 et 4** plus bas (jeton PLUME + Render).

1. Ouvrez le lien : **<https://colab.research.google.com/github/udje266-cell/PLUME/blob/main/colab/plume_premium_voices.ipynb>**
   (ou cliquez sur le badge « Open in Colab » en haut). Connectez-vous avec votre compte Google.
2. Menu **Exécution → Modifier le type d'exécution** → choisissez **T4 GPU** → **Enregistrer**.
3. À gauche, cliquez sur l'icône 🔑 **Secrets** → **Ajouter un secret** pour chacun des 5
   (mêmes valeurs que dans le tableau de l'étape 6) et **activez « Accès au notebook »** pour chacun :
   `PLUME_API_URL`, `PREMIUM_AUDIO_TOKEN`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
   Les secrets restent enregistrés dans votre compte Google : à ne faire qu'une fois.
4. Menu **Exécution → Tout exécuter**. Si Colab affiche « Ce notebook n'a pas été créé par Google »,
   cliquez **Exécuter quand même**.
5. **Gardez l'onglet ouvert** (et l'ordinateur allumé, sans mise en veille) : Colab gratuit
   coupe la session si l'onglet est inactif trop longtemps, et au plus tard vers 3-4 h.
6. Durée : ~10 min d'installation, puis quelques minutes par chapitre et par voix. Le lot
   s'arrête de lui-même après **3 h** (réglage `MAX_HOURS` de la cellule 4).
7. C'est fini quand la dernière cellule (« 5. Résumé ») affiche le bilan :
   - « ✅ Terminé : plus aucun chapitre à générer » → tout est à jour, fermez l'onglet ;
   - « ⏸️ Durée max atteinte » → relancez plus tard (**Exécution → Tout exécuter**) pour la suite.

Pendant le lot, des lignes `[plume] chapitre … | voix ryan …` puis `[plume] OK …` montrent la progression.
Un ❌ dans les cellules 1 ou 3 indique exactement quoi corriger (GPU non choisi, secret manquant).

Le workflow GitHub « Voix premium (Kaggle) » n'est plus lancé chaque nuit (cron désactivé) ;
il reste disponible à la main (**Actions → Run workflow**) si vous revenez à Kaggle.

---

## Étape 1 — Créer le compte Kaggle et vérifier le téléphone
1. Allez sur <https://www.kaggle.com> → **Register** (vous pouvez utiliser votre compte Google).
2. Choisissez le nom d'utilisateur (ici : `urieldj`).
3. Cliquez sur votre photo (en haut à droite) → **Settings**.
4. Section **Phone verification** → entrez votre numéro et le code reçu par SMS.
   **Sans cette vérification, Kaggle refuse la carte graphique et Internet.**

## Étape 2 — Créer la clé API Kaggle
1. Toujours dans **Settings**, section **API** → **Create New Token**.
2. Un fichier `kaggle.json` se télécharge. Ouvrez-le avec le Bloc-notes : il contient
   `{"username":"urieldj","key":"xxxxxxxx..."}`.
3. Gardez-le précieusement (c'est un mot de passe) ; ne l'envoyez à personne.

## Étape 3 — Générer le jeton secret PLUME (PREMIUM_AUDIO_TOKEN)
Ce jeton permet à Kaggle de parler à PLUME. Il doit être **long et aléatoire**.
- Sur un ordinateur avec Node.js ou dans un terminal :
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  ou `openssl rand -hex 32`
- Sans terminal : <https://www.random.org/strings/> (longueur 32, chiffres + lettres),
  générez 2 chaînes et collez-les bout à bout.

Notez la valeur : elle va être collée à **deux** endroits (Render et Kaggle).

## Étape 4 — Ajouter les variables sur Render
Render → votre service PLUME → **Environment** → **Add Environment Variable** :
| Nom | Valeur |
|---|---|
| `PREMIUM_AUDIO_TOKEN` | le jeton de l'étape 3 |
| `CLOUDINARY_CLOUD_NAME` | déjà présent |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | déjà présents (Cloudinary → **Settings → API Keys**) ; ils servent à supprimer les anciens fichiers audio |

Enregistrez : Render redéploie tout seul (la table `PremiumAudio` est créée automatiquement).

## Étape 5 — Créer le kernel Kaggle une première fois
Le plus simple : laisser GitHub le créer (étape 7). Le premier lancement crée le
« notebook » `urieldj/plume-premium-voices` dans votre compte Kaggle. Il échouera
peut-être faute de secrets : c'est normal, on les ajoute à l'étape 6.

(Alternative manuelle : Kaggle → **Create → New Notebook** → **File → Import Notebook**
→ choisir `kaggle/premium-voices/generate.py` ; dans le panneau de droite **Session options** :
Accelerator **GPU T4 x2** ou **P100**, **Internet : On** ; renommez-le
`plume-premium-voices`.)

## Étape 6 — Ajouter les 5 secrets dans Kaggle
Ouvrez le notebook `plume-premium-voices` → **Edit** → menu **Add-ons → Secrets** →
**Add a new secret** pour chacun, puis **cochez la case** à côté pour l'attacher au notebook :
| Nom | Valeur |
|---|---|
| `PLUME_API_URL` | l'adresse de votre serveur PLUME (celle de Render, sans `/` final) |
| `PREMIUM_AUDIO_TOKEN` | le même jeton qu'à l'étape 3 |
| `CLOUDINARY_CLOUD_NAME` | comme sur Render |
| `CLOUDINARY_API_KEY` | comme sur Render |
| `CLOUDINARY_API_SECRET` | comme sur Render |

Enregistrez (**Save Version** n'est pas nécessaire ; les secrets restent attachés).

## Étape 7 — Ajouter la clé Kaggle dans GitHub
GitHub → dépôt PLUME → **Settings → Secrets and variables → Actions** :
- onglet **Secrets** → **New repository secret** :
  - `KAGGLE_USERNAME` = `urieldj`
  - `KAGGLE_KEY` = la valeur `key` du fichier `kaggle.json`
- (facultatif) onglet **Variables** → `KAGGLE_USERNAME` = `urieldj` (c'est déjà la valeur par défaut).

## Étape 8 — Lancer manuellement
GitHub → onglet **Actions** → **Voix premium (Kaggle)** → **Run workflow**.
(Le lancement automatique chaque nuit est désactivé depuis le passage à Colab.)

## Étape 9 — Vérifier
1. Kaggle → **Your Work → Code → plume-premium-voices** : la version tourne
   (« Running »), puis « Complete ». Dans **Logs** vous voyez des lignes
   `[plume] OK <chapitre> ryan 312.4s -> https://res.cloudinary.com/...`.
2. Cloudinary → **Media Library** → dossier `plume/premium-audio` : les MP3 apparaissent.
3. Dans l'app : ouvrez un chapitre publié en français ou en anglais → **Aa** (réglages)
   → **Voix premium** → choisissez Ryan → lancez l'écoute. Le paragraphe lu se surligne.

## Limites à connaître
- Kaggle offre environ **30 h de GPU par semaine** et une session dure **au plus 9 h** ;
  le script s'arrête de lui-même vers 7 h 30. Les chapitres non traités passent au lot suivant.
- Délai : un nouveau chapitre (ou un chapitre modifié) a sa voix premium **après le
  prochain lot** (quelques heures, souvent le lendemain). Les chapitres les plus lus
  récemment passent en premier.
- Quand un chapitre est modifié, l'ancien audio n'est plus proposé ; il est remplacé
  (et l'ancien fichier supprimé de Cloudinary) au lot suivant.
- **Règles Kaggle** : un compte par personne, pas de minage ni d'usage abusif ; le
  GPU sert ici à un usage raisonnable (génération par lots). Respectez les conditions
  d'utilisation de Kaggle et le quota Cloudinary gratuit (≈ 25 Go).
- Confidentialité : seuls les textes des chapitres **publiés** sont envoyés à Kaggle
  et Cloudinary (déclarés comme sous-traitants dans la politique de confidentialité).

## Pour les développeurs : test local de bout en bout
```bash
service postgresql start
DATABASE_URL=postgresql://plume:plume@localhost:5432/plume_promo DIRECT_URL=$DATABASE_URL \
  PREMIUM_AUDIO_TOKEN=un-jeton-de-test-assez-long PREMIUM_AUDIO_ALLOW_LOCAL=1 PORT=3123 npx tsx server.ts
# dans un venv avec : pip install qwen-tts==0.1.1 soundfile requests (torch CPU)
python kaggle/premium-voices/generate.py --dry-run --upload=local \
  --local-dir .data/premium-audio-local --api http://localhost:3123 \
  --token un-jeton-de-test-assez-long --skip-install --only-chapter <id_chapitre_court>
```
`--upload=local` et la route `/premium-audio-local/` ne fonctionnent **qu'en développement**
(`PREMIUM_AUDIO_ALLOW_LOCAL=1`, jamais en production).
