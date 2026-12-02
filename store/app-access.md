# Accès à l'application — instructions pour les testeurs Google

À coller dans Play Console > Contenu de l'application > **Accès à l'application** > « Tout ou partie des fonctionnalités sont limitées » > Ajouter des instructions.

> Ne mets **jamais** de mot de passe réel ni de compte administrateur ici. Si tu préfères fournir un compte de test, crée un compte dédié (ex. `play-review@<ton-domaine>`), avec un mot de passe unique que tu saisis **uniquement** dans le formulaire de la Play Console, et supprime-le après validation.

## Texte proposé (anglais, lu par les relecteurs Google)

**Name of instructions:** Create a free account

**Instructions:**
1. Open PLUME. On the welcome screen, tap **Sign up** (or **Continue with Google** to sign in with any Google account — fastest option).
2. With e-mail: enter an e-mail address you can access, a username and a password, then your date of birth (you must be **13 or older**) and choose an account type (**Reader** or **Author**; Author unlocks the Writing studio).
3. A 6-digit verification code is sent by e-mail. Enter it to finish sign-up.
4. You can now browse stories (Home), open a book and read (the reader has audio playback), use the Library, write in the Writing studio (Write tab), send messages and create a book club (Messages tab), and view trophies (Profile tab).
5. Account deletion: Profile > Settings (gear icon) > Account > Delete my account. Data export: Settings > Data.

No payment, subscription or invitation is required. All features are free.

## Option : identifiants de test (si Google les demande)
- Nom d'utilisateur : *(à créer par toi)*
- Mot de passe : *(à saisir directement dans la Play Console — ne pas écrire ici)*
- Si le code e-mail pose problème aux relecteurs, ce compte de test évite l'étape du code.

## À vérifier
- [ ] L'envoi des e-mails (Brevo, `BREVO_API_KEY`) fonctionne en production, sinon l'inscription par e-mail est impossible.
- [ ] La connexion Google fonctionne sur l'APK/AAB signé (empreinte SHA-1 de la clé de **signature Play** ajoutée dans Google Cloud).
