# Voix naturelle (lecture audio)

Route serveur : `POST /api/tts` (authentifiée, limitée à 120 req/min) avec
`{ text, lang, gender }` — `lang` ∈ `fr en es pt ar de`, `gender` ∈ `female male`.
Le client lit **paragraphe par paragraphe** (`src/utils/tts.ts`, `ReadingView.tsx`) :
chaque paragraphe = une requête = une entrée de cache, ce qui garde le surlignage
du paragraphe courant (pas besoin des timepoints SSML).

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
