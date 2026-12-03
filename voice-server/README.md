# Serveur de voix PLUME

Petit serveur qui transforme un texte en audio MP3 avec des voix de narration naturelles.
Il tourne gratuitement sur un « Space » Hugging Face (sans carte bancaire), avec le moteur
**Kokoro-82M** (licence Apache-2.0), assez léger pour un processeur sans carte graphique.

## Les 8 voix

| Identifiant | Nom | Langue | Genre |
|---|---|---|---|
| `claire` | Claire | français | F (voix par défaut) |
| `lea` | Léa | français | F |
| `hugo` | Hugo | français | M |
| `louis` | Louis | français | M |
| `grace` | Grace | anglais | F (voix par défaut) |
| `emma` | Emma | anglais (britannique) | F |
| `daniel` | Daniel | anglais | M |
| `arthur` | Arthur | anglais (britannique) | M |

Aucune voix n'est copiée d'une personne réelle : ce sont les voix intégrées de Kokoro
ou des mélanges de ces voix.

## Mise en ligne pas à pas

1. **Créer un compte** gratuit sur https://huggingface.co (une adresse e-mail suffit).
2. **Créer le Space** : cliquer sur votre avatar → *New Space*.
   - *Space name* : par exemple `plume-voix` ;
   - *License* : `apache-2.0` ;
   - *Space SDK* : choisir **Docker**, puis le modèle **Blank** ;
   - *Space hardware* : **CPU basic · 2 vCPU · 16 GB · FREE** ;
   - visibilité : **Public** (le serveur reste protégé par le jeton de l'étape 3)
     ou Private (dans ce cas l'application devra aussi fournir un jeton Hugging Face).
   - cliquer sur *Create Space*.
3. **Ajouter le secret** : dans le Space, onglet *Settings* → *Variables and secrets* →
   *New secret*.
   - *Name* : `VOICE_SERVER_TOKEN`
   - *Value* : une longue phrase de passe aléatoire (au moins 32 caractères, par exemple
     générée par un gestionnaire de mots de passe). Ne la publiez nulle part :
     on la donnera plus tard au serveur PLUME, côté serveur uniquement.
4. **Envoyer les fichiers** : onglet *Files* → *Add file* → *Upload files*, puis déposer
   les 4 fichiers de ce dossier : `Dockerfile`, `requirements.txt`, `app.py`, `voices.py`.
   Valider avec *Commit changes to main*.
5. **Ajouter l'en-tête du Space** : ouvrir le fichier `README.md` créé automatiquement
   par Hugging Face et vérifier que son en-tête contient bien :
   ```
   sdk: docker
   app_port: 7860
   ```
6. **Attendre la construction** : l'onglet *App* affiche « Building » (10 à 15 minutes
   la première fois : installation et téléchargement du modèle), puis « Running ».
   En cas d'erreur, le bouton *Logs* montre ce qui s'est passé.
7. **Tester** : ouvrir dans le navigateur
   `https://<votre-nom>-plume-voix.hf.space/health`
   Vous devez voir quelque chose comme `{"status":"ok","engine":"kokoro-82m",...}`.
   La liste des voix est sur `/voices`.

Pour tester une voix depuis un terminal (remplacer l'adresse et le jeton) :

```
curl -X POST https://<votre-nom>-plume-voix.hf.space/tts \
  -H "Authorization: Bearer <VOTRE_JETON>" \
  -H "Content-Type: application/json" \
  -d '{"text":"Bonjour, je suis Claire.","lang":"fr","voice":"claire"}' \
  -o essai.mp3
```

## Utilisation (API)

- `GET /health` : état (libre d'accès).
- `GET /voices` : liste des voix (libre d'accès).
- `POST /tts` (jeton obligatoire) : corps JSON `{"text": "...", "lang": "fr"|"en", "voice": "claire"}`
  → fichier MP3. 5 000 caractères maximum par requête (découper les chapitres en
  paragraphes). Une seule synthèse à la fois ; au-delà de 8 requêtes en attente,
  réponse 429 « serveur occupé ».

Réglages facultatifs (variables du Space) : `MAX_CHARS`, `MAX_QUEUE`, `MP3_BITRATE` (défaut `64k`).

## Bon à savoir

- Un Space gratuit **s'endort après 48 h sans visite** ; la requête suivante le réveille
  (1 à 2 minutes d'attente).
- Vitesse mesurée : environ 0,75 seconde de calcul par seconde d'audio sur 2 cœurs,
  soit ≈ 7 minutes pour un chapitre de 10 000 caractères (≈ 9 minutes d'écoute).
- Licences : Kokoro-82M et ses voix sont sous Apache-2.0 (usage commercial autorisé).
