# Voix naturelle (lecture audio)

Route serveur : `POST /api/tts` (authentifiée, limitée à 120 req/min) avec
`{ text, lang, gender }` — `lang` ∈ `fr en es pt ar de`, `gender` ∈ `female male`.
Le client lit **paragraphe par paragraphe** (`src/utils/tts.ts`, `ReadingView.tsx`) :
chaque paragraphe = une requête = une entrée de cache, ce qui garde le surlignage
du paragraphe courant (pas besoin des timepoints SSML).

## Cadenas : `SERVER_VOICES_ENABLED` (défaut `false`)
Pour le moment, **seule la voix Piper** (sur l'appareil, repli sur la voix du
téléphone) est utilisable. Tant que `SERVER_VOICES_ENABLED` ne vaut pas exactement
`true` :
- `GET /api/features` renvoie `serverVoices`, `naturalVoice`, `neuralVoice`,
  `googleVoice` = `false` ; `GET /api/tts/health` renvoie `available: false`
  (sonde ElevenLabs `?probe=1` coupée) ;
- `POST /api/tts` répond `503 { disabled: true }` (aucun appel Google/ElevenLabs) ;
- `GET /api/chapters/:id/premium-audio` répond `{ available: false, disabled: true }`
  et `POST …/premium-audio/request` `503 { disabled: true }` ;
- `GET /api/premium-audio/jobs` et `POST /api/premium-audio/complete` (routes
  machine, jeton `PREMIUM_AUDIO_TOKEN`) restent accessibles : l'application ne
  s'en sert pas, elles ne servent qu'au générateur hors ligne ;
- côté client (`serverVoices` de `/api/features`) : Ryan, Aiden, Serena et Clara
  restent visibles dans le sélecteur avec un **cadenas**, grisés, non
  sélectionnables, sans extrait, mention « Bientôt disponible » ; le choix
  « Automatique » est retiré ; un narrateur déjà choisi est ramené sur la voix
  standard ; aucune requête vers `/api/tts` ni `/premium-audio`. Les réglages
  Piper (voix féminine/masculine, qualité/rapide) restent actifs.

**Réactiver** : définir `SERVER_VOICES_ENABLED=true` sur Render (ou `.env`), avec
les clés voulues (`GOOGLE_TTS_API_KEY`, `ELEVENLABS_API_KEY`) et/ou l'audio premium
généré, puis redémarrer le serveur (lu au démarrage). Aucun code à modifier :
les cadenas disparaissent dès que `/api/features` renvoie `serverVoices: true`.

## Ordre des fournisseurs
1. **Google Cloud Text-to-Speech** (`src/server/googleTts.ts`) si `GOOGLE_TTS_API_KEY`
   est défini et que le quota mensuel n'est pas atteint.
2. **ElevenLabs** si `ELEVENLABS_API_KEY` est défini.
3. Sinon **503** : l'app bascule sur la voix du téléphone.

`GET /api/features` expose `naturalVoice` (et `neuralVoice`, même valeur, compatibilité).

## Variables d'environnement
| Variable | Défaut | Rôle |
|---|---|---|
| `GOOGLE_TTS_API_KEY` | — | Clé API Google Cloud (restreinte à l'API Text-to-Speech). **Jamais dans le code.** |
| `GOOGLE_TTS_MONTHLY_CHAR_LIMIT` | `900000` | Plafond mensuel (UTC) de caractères envoyés à Google ; au-delà, plus d'appel Google ce mois-ci. |
| `GOOGLE_TTS_VOICE_FAMILY` | `neural2` | `neural2` (WaveNet pour l'arabe) ou `chirp3hd`. |
| `TTS_CACHE_MAX_MB` | `200` | Taille max du cache audio en base ; éviction des passages les moins écoutés. |

Créer la clé : console Google Cloud → activer « Cloud Text-to-Speech API » →
Identifiants → Clé API → restreindre à cette API. Palier gratuit : 1 M caractères/mois
pour Neural2 / WaveNet / Chirp 3 HD (vérifier la grille tarifaire en vigueur).

## Voix
Table `GOOGLE_VOICES` dans `src/server/googleTts.ts` (fr-FR, en-US, es-ES, pt-BR,
ar-XA, de-DE × féminine/masculine). Si Google renomme une voix, modifier cette table
(liste officielle : cloud.google.com/text-to-speech/docs/voices).

## Découpage
Google limite à 5000 octets par requête : le texte est coupé sous 4800 octets aux fins
de phrases (coupe aux mots, puis aux caractères en dernier recours) et les MP3 sont
concaténés.

## Cache
Table Postgres `TtsAudio` (bytea, clé = sha256(fournisseur|voix|texte)), plus le
compteur `TtsUsage` (fournisseur, mois). Un passage n'est synthétisé qu'une fois par
voix ; un second lecteur est servi depuis la base sans appel Google. Choix : aucun
identifiant Cloudinary **serveur** (seul un upload preset non signé côté client existe),
donc pas d'upload/suppression maîtrisés ; Postgres est déjà là, transactionnel et
privé. La taille est plafonnée (`TTS_CACHE_MAX_MB`) pour rester dans les 0,5 Go de Neon.

## Voix hors ligne Piper (sur l'appareil, gratuite et illimitée)
Ordre côté client (`src/components/ReadingView.tsx`) : **voix serveur** (si
`/api/tts/health` répond disponible) → **Piper sur l'appareil** (si la voix est déjà
téléchargée) → **voix du téléphone**. Pendant le premier téléchargement, la voix du
téléphone lit ; les paragraphes suivants passent sur Piper dès que la voix est prête.

### Technique
- `src/utils/piper/` : `voices.ts` (catalogue + logique pure), `phonemes.ts` (port de
  piper1-gpl : phrases, groupes vocaliques, ids), `cache.ts` (Cache API
  `plume-piper-v1`), `engine.ts` (téléchargement, Wi-Fi, place, Worker, pré-génération),
  `piper.worker.ts` (synthèse dans un Web Worker).
- **ONNX Runtime Web** `onnxruntime-web@1.23.2` (MIT), un seul fil : **pas de
  SharedArrayBuffer ni d'en-têtes COOP/COEP**, compatible WebView Android.
- **Phonémiseur** : `@diffusionstudio/piper-wasm@1.0.0` (glue MIT ; contient
  **espeak-ng, GPL-3.0**, chargé comme module WebAssembly séparé, non modifié ; source :
  github.com/espeak-ng/espeak-ng et github.com/diffusion-studio/piper-wasm). Usage
  commercial permis par la GPL ; obligation : mentionner la licence et pointer vers la
  source (à garder dans « À propos »/licences).
- Pourquoi pas `@mintplex-labs/piper-tts-web` / `@diffusionstudio/vits-web` (MIT) :
  session unique, pas d'annulation, `length_scale` figé, phonèmes → ids codés en dur
  incompatibles avec les modèles Piper 1.5 (groupes vocaliques), miroir HF non officiel.
  `piper-tts-web` tire `@huggingface/transformers` (160 Mo installés). sherpa-onnx WASM
  (Apache-2.0) impose un build de 10–15 Mo par langue. On reprend donc l'approche de
  vits-web (ONNX Runtime + phonémiseur WASM) dans ~300 lignes à nous.
- Vitesse : `length_scale = 1 / vitesse` (pas de playbackRate → pas de voix « chipmunk »).
- Paragraphe suivant pré-généré pendant la lecture du courant (3 en mémoire max).
- Pause/Stop : `ttsCancel()` annule les synthèses en cours (jeton de génération +
  message `cancel` au worker) : aucune lecture fantôme.
- CSP serveur : `script-src` inclut `'wasm-unsafe-eval'` (compilation WebAssembly).
  `connect-src https:` couvre Hugging Face et jsDelivr. Dans l'APK (androidScheme
  https, pas de CSP), les fichiers sont lus depuis la Cache API → hors ligne.
- Le binaire ONNX Runtime (12 Mo) est retiré du build (`vite.config.ts`,
  `dropOrtWasm`) : **rien n'est ajouté à l'APK** (worker : 164 Ko).

### Téléchargements (une fois, puis hors ligne)
| Fichier | Taille | Source |
|---|---|---|
| Moteur (ORT wasm + phonémiseur wasm + données espeak-ng) | 30,6 Mo, partagé | cdn.jsdelivr.net (versions figées) |
| Voix « medium » à 1 locuteur | 63 Mo | huggingface.co/rhasspy/piper-voices (révision figée `670c4b32…`) |
| Voix « medium » à 2 locuteurs (upmc, sharvard) | 77 Mo | idem |

Réglage « Télécharger les voix uniquement en Wi-Fi » (activé par défaut, par appareil) :
plugin Capacitor `Network` s'il est installé, sinon `navigator.connection`.
Place vérifiée avec `navigator.storage.estimate()` (marge 20 %), `persist()` demandé.
Paramètres › Lecture : liste des voix téléchargées avec taille + suppression.

### Voix retenues (licence du jeu de données vérifiée dans chaque MODEL_CARD)
| Langue | Voix | Genre | Licence du dataset | Source du dataset |
|---|---|---|---|---|
| fr | fr_FR-siwis-medium | F | CC BY 4.0 | SIWIS (datashare.is.ed.ac.uk/handle/10283/2353) |
| fr | fr_FR-upmc-medium (locuteur `pierre`) | M | CC BY-SA 4.0 | github.com/marytts/upmc-pierre-data |
| en | en_US-kristin-medium | F | Domaine public | LibriVox (brycebeattie.com/files/tts) |
| en | en_US-norman-medium | M | Domaine public | LibriVox (brycebeattie.com/files/tts) |
| es | es_ES-sharvard-medium (locuteur `F`) | F | CC BY 3.0 | datashare.ed.ac.uk/handle/10283/574 |
| es | es_ES-davefx-medium | M | CC0 | github.com/OHF-Voice/voice-datasets |
| pt | pt_BR-faber-medium | M (seule) | CC0 | github.com/OHF-Voice/voice-datasets |
| ar | ar_JO-clartts-medium | M (seule) | CC BY 4.0 | clartts.com |
| de | de_DE-kerstin-medium | F | CC0 | github.com/OHF-Voice/voice-datasets |
| de | de_DE-thorsten-medium | M | CC0 | github.com/thorstenMueller/Thorsten-Voice |

Modèles : dépôt rhasspy/piper-voices sous licence MIT. Attribution CC BY à afficher
(SIWIS, UPMC, Sharvard, ClArTTS). Pas de voix féminine commerciale en pt (cadu, jeff,
tugão : masculines) ni en ar : une seule voix, le choix F/M est ignoré.

Écartées (licence incompatible ou floue) : en_US-lessac (licence Blizzard, recherche),
en_US-ryan, en_US-hfc_female/hfc_male (CC BY-NC-SA), en_GB-alan (tous droits réservés),
en_US-amy et ar_JO-kareem (« See URL », licence non établie), fr_FR-tom (AGPL),
es_AR-daniela (CC BY-SA, voix argentine, inutile).

Limite connue : l'arabe est phonémisé sans diacritisation automatique (le « tashkeel »
de piper1-gpl n'est pas porté) : prononciation moins juste sur un texte non vocalisé.

## Voix premium pré-générées (Ryan, Aiden, Serena, Clara)
Générées à l'avance sur GPU Kaggle, stockées sur Cloudinary, lues comme un seul
fichier MP3 par chapitre. Mise en place pas à pas : `docs/VOIX-PREMIUM.md`.
