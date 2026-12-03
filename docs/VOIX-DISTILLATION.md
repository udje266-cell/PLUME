# Voix PLUME légères (distillation) — Ryan en français

But : obtenir une voix **naturelle qui tourne sur le téléphone, sans Internet**.
On fait lire ~2 500 phrases à la grande voix Qwen3-TTS « Ryan » (trop lourde pour un
téléphone), puis on apprend à un petit modèle **Piper** (~60 Mo) à imiter ces
enregistrements. Le résultat se range dans le catalogue Piper de l'application.

Tout se fait **gratuitement dans le navigateur avec Google Colab** (carte graphique T4).
Rien à installer sur votre ordinateur. Il faut seulement un compte Google
(avec ~5 Go libres sur Google Drive).

| Étape | Carnet Colab | Durée estimée (T4 gratuit) |
|---|---|---|
| 1. Enregistrements | [Ouvrir dans Colab](https://colab.research.google.com/github/udje266-cell/PLUME/blob/main/colab/voice_distill_generate.ipynb) | 5 à 8 h de GPU → **2 à 3 sessions** |
| 2. Entraînement | [Ouvrir dans Colab](https://colab.research.google.com/github/udje266-cell/PLUME/blob/main/colab/voice_distill_train.ipynb) | 400 époques ≈ 20 à 35 h → **7 à 10 sessions** (voir plus bas) |

Ces durées sont des estimations (non mesurées sur T4) : la première session indique
la vitesse réelle dans ses messages.

> **Sauvegarde automatique :** tout est enregistré dans votre Google Drive, dossier
> `Mon Drive/PLUME-voix/ryan/`. Si Colab se déconnecte (c'est fréquent en gratuit),
> **rouvrez le carnet et relancez toutes les cellules** : le travail reprend là où il
> s'était arrêté. Chaque session s'arrête d'elle-même proprement après 3 h 15.

---

## Étape 1 — Fabriquer les enregistrements (carnet « generate »)

1. Cliquez sur le lien « Ouvrir dans Colab » de l'étape 1 ci-dessus.
2. Menu **Exécution → Modifier le type d'exécution → Accélérateur matériel : GPU T4** → Enregistrer.
3. Menu **Exécution → Tout exécuter**.
   - La cellule 2 demande l'accès à Google Drive : acceptez.
   - Colab peut avertir « Ce notebook n'a pas été créé par Google » : cliquez **Exécuter quand même**.
4. Laissez l'onglet ouvert. La cellule 4 affiche régulièrement « N ok, M rejets, X restants ».
5. Quand la session s'arrête (ou se déconnecte) : attendez si Colab dit que le quota GPU
   est épuisé (souvent quelques heures), puis recommencez au point 3.
6. C'est fini quand la cellule 5 affiche **`"complete": true`** (ou que les « restants »
   ne baissent plus : quelques phrases ratées 3 fois sont abandonnées, c'est normal).

Ce que fait le carnet : il lit chaque phrase du corpus avec Qwen « Ryan », convertit
le son en WAV 22 050 Hz mono 16 bits, coupe les silences au début et à la fin, puis
**rejette automatiquement** les ratés : durée anormale, son presque muet, long silence
au milieu, saturation, et relecture par **Whisper** (reconnaissance vocale) — si plus de
25 % des mots diffèrent du texte, la phrase est refaite (3 essais maximum).
Résultat : `PLUME-voix/ryan/dataset/` (format LJSpeech : `wavs/` + `metadata.csv`).

## Étape 2 — Entraîner la voix (carnet « train »)

1. Ouvrez le lien de l'étape 2, choisissez **GPU T4** comme ci-dessus, puis **Tout exécuter**.
2. L'entraînement part du modèle français existant **fr_FR-siwis-medium** et s'en
   éloigne peu à peu vers la voix Ryan. Les sauvegardes (« checkpoints », ~800 Mo)
   sont dans `PLUME-voix/ryan/train/`.
3. Après chaque déconnexion : **Tout exécuter** à nouveau — reprise automatique au dernier checkpoint.
4. À la fin des 400 époques, le carnet exporte tout seul le modèle. Vous pouvez aussi
   exporter **à tout moment** avec la cellule 7 pour écouter où on en est (cellule 8 :
   5 phrases de test). Si la voix est déjà bonne, on peut s'arrêter avant 400.

Réglages (cellule 6) :
- `EPOQUES = 400` : bon compromis pour le quota gratuit. Plus = un peu meilleur mais plus long.
  Ne changez pas ce nombre en cours de route (le rythme d'apprentissage en dépend).
- `--batch 8` si le message « CUDA out of memory » apparaît.
- `--precision 16-mixed` va plus vite, mais peut rendre l'entraînement instable.

## Récupérer le modèle et me l'envoyer

Dans Google Drive, dossier `PLUME-voix/ryan/train/export/` :
- `fr_FR-plume_ryan-medium.onnx` (le modèle, ~60 Mo)
- `fr_FR-plume_ryan-medium.onnx.json` (sa configuration)
- `LICENSE-ATTRIBUTION.txt` et `samples/extrait_1.wav` … `extrait_5.wav`

Écoutez les extraits. S'ils vous plaisent, faites un **clic droit sur le dossier
`export` → Partager** (« Tous les utilisateurs disposant du lien ») et envoyez le lien.

**Intégration (plus tard, pas encore faite) :** les deux fichiers seront hébergés avec
les autres voix et une ligne sera ajoutée à `src/utils/piper/voices.ts`
(`fr_FR-plume_ryan-medium`, masculin, taille du fichier, licence « CC BY 4.0 »), plus
l'attribution dans `src/content/licenses.ts`. L'application le téléchargera et le
mettra en cache comme les autres voix Piper.

## Licences

| Élément | Origine | Licence |
|---|---|---|
| Textes lus (corpus) | Romans français du **domaine public** via Project Gutenberg : Flaubert, Dumas père et fils, Hugo, Maupassant, Verne, Leblanc, Leroux, Zola, Voltaire (auteurs morts il y a plus de 70 ans, textes originaux, pas de traductions). En-têtes et licence Gutenberg retirés. | Domaine public |
| Audio d'apprentissage | Qwen3-TTS-12Hz-0.6B-CustomVoice, locuteur « Ryan » (Alibaba/Qwen) | Apache-2.0 |
| Vérification | Whisper small (OpenAI), sert seulement à filtrer | MIT |
| Modèle de départ | `fr_FR-siwis-medium` (rhasspy/piper-checkpoints) ; données SIWIS (Univ. d'Édimbourg/Idiap), lui-même parti de `hifi_tts_92` (Hi-Fi TTS) | CC BY 4.0 → **attribution obligatoire** |
| Logiciel d'entraînement | piper1-gpl 1.8.0 (OHF-Voice) | GPL-3.0 (l'outil seulement ; ne s'applique pas au modèle produit ni à l'app) |
| **Modèle final** `fr_FR-plume_ryan-medium` | dérivé des éléments ci-dessus | **CC BY 4.0** : usage commercial et redistribution permis, en citant l'attribution de `LICENSE-ATTRIBUTION.txt` |

## Pour les curieux / dépannage

- Code : `kaggle/voice-distill/` — `corpus/prepare_corpus.py` (fabrique `corpus/ryan_fr.tsv`,
  2 500 phrases : narration, dialogues, questions, exclamations, nombres, noms propres ;
  3 à 25 mots), `generate/generate.py` (étape 1), `train/train.py` (étape 2, modes
  `setup`, `train`, `export`).
- Refaire le corpus : `python kaggle/voice-distill/corpus/prepare_corpus.py` (résultat identique à chaque fois).
- **Alternative Kaggle (facultative)** : GitHub → Actions → « Distillation voix (Kaggle) »
  → Run workflow → étape `generate`, puis `train` (à relancer tant que ce n'est pas
  fini : chaque session de 11 h reprend la précédente), puis `export`. Utilise le
  secret `KAGGLE_API_TOKEN` déjà en place. La file d'attente GPU Kaggle peut être longue.
- « Quota GPU épuisé » sur Colab : attendre (souvent quelques heures à un jour) ;
  rien n'est perdu.
