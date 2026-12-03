# Fonctions IA payantes

Trois fonctions utilisent un fournisseur IA payant (DeepSeek, repli Gemini).
Elles sont **désactivées par défaut** ; le code est conservé.

| Variable | Fonction |
|---|---|
| `AI_ASSIST_ENABLED` | Assistant d'écriture (`POST /api/ai/assist`) |
| `AI_TRANSLATION_ENABLED` | Traduction automatique des chapitres (`POST /api/chapters/:id/translate`) |
| `AI_RECO_ENABLED` | Analyse IA du contenu pour les recommandations (tâche de fond + `POST /api/admin/reco/analyze`) |

Une fonction n'est active que si sa variable vaut exactement `true` **et** qu'une
clé IA (`DEEPSEEK_API_KEY` ou `GEMINI_API_KEY`) est configurée. Désactivée, la
route répond `503 { error, unavailable: true, disabled: true }`.

## Réactiver

1. Sur Render (ou `.env`), définir la clé IA puis la/les variable(s) à `true`.
2. Redéployer / redémarrer le serveur (les drapeaux sont lus au démarrage).
3. Vérifier `GET /api/features` et `GET /api/ai/health`.

Le client lit `GET /api/features` (`src/utils/features.ts`, hook `useFeatures()`)
et masque les interfaces correspondantes. Les outils d'écriture locaux, les
recommandations sans IA et la voix naturelle (`naturalVoice`/`neuralVoice` : Google Cloud TTS puis ElevenLabs,
voir [VOIX.md](VOIX.md)) ne sont pas concernés.
