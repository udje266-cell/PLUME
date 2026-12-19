/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Guide d'utilisation de PLUME (en francais), affiche par UserGuide.
 * Mise en forme : **gras** seulement. Ne decrire que ce qui existe vraiment
 * dans l'appli. La boutique est un secret : ne jamais la nommer ici.
 */

export type GuideBlock =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'steps'; items: string[] }
  | { kind: 'list'; items: string[] }
  | { kind: 'tip'; text: string }
  | { kind: 'note'; text: string };

export type GuideAction =
  | { kind: 'settings'; section: 'account' | 'notifications' | 'privacy' | 'reading' | 'help'; label: string }
  | { kind: 'tab'; tab: 'explore' | 'library' | 'challenges' | 'write' | 'messages'; label: string }
  | { kind: 'bug'; label: string };

export interface GuideSection {
  id: string;
  title: string;
  summary: string;
  blocks: GuideBlock[];
  /** Raccourcis montres seulement aux membres connectes. */
  actions?: GuideAction[];
}

export interface GuideFaq { q: string; a: string }

export const GUIDE_TITLE = 'Guide PLUME';
export const GUIDE_INTRO =
  "PLUME est une appli gratuite pour lire, écouter et écrire des histoires. Si tu t'y perds un peu au début, c'est normal : il y a beaucoup de choses dedans. Touche une partie pour l'ouvrir. Pas besoin de tout lire d'un coup.";

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'install',
    title: 'Installer et mettre à jour',
    summary: 'Android, iPhone, ordinateur',
    blocks: [
      { kind: 'p', text: "Ton compte est le même partout : tu peux commencer un livre sur ton téléphone et le finir sur ton ordinateur." },
      { kind: 'h', text: 'Sur Android' },
      { kind: 'p', text: "L'appli ne se trouve pas encore sur le Play Store. On la télécharge depuis le site de PLUME, sous la forme d'un fichier **PLUME.apk**." },
      { kind: 'steps', items: [
        "Sur le site de PLUME, touche **Télécharger l'appli Android** (en bas de la page de connexion, ou dans le menu).",
        "Ouvre le fichier téléchargé, depuis la notification ou depuis l'appli **Fichiers** › **Téléchargements**.",
        "Android demande sans doute d'autoriser l'installation depuis cette source : touche **Paramètres**, active **Autoriser depuis cette source**, puis reviens en arrière.",
        'Touche **Installer**, puis **Ouvrir**.',
      ] },
      { kind: 'note', text: "Android peut afficher un avertissement parce que l'appli ne vient pas du Play Store. C'est normal pour un fichier APK. Les mots changent selon la marque du téléphone, mais l'idée reste la même : autoriser, puis installer." },
      { kind: 'p', text: "**Mettre à jour :** l'appli ne se met pas à jour toute seule. Quand une nouvelle version sort, retélécharge le fichier et installe-le par-dessus l'ancienne, sans désinstaller. Tes livres et ta progression sont liés à ton compte, tu les retrouves." },
      { kind: 'h', text: 'Sur iPhone ou sur ordinateur' },
      { kind: 'p', text: "Utilise le site dans ton navigateur. Sur ordinateur, PLUME te propose parfois de l'**installer** : c'est un raccourci qui l'ouvre en plein écran." },
      { kind: 'p', text: "Sur iPhone, dans Safari, touche **Partager** (le carré avec une flèche vers le haut), puis **Sur l'écran d'accueil**. Ouvre ensuite PLUME depuis cette icône : c'est la seule façon de recevoir les notifications sur iPhone." },
    ],
  },
  {
    id: 'account',
    title: 'Ton compte',
    summary: "Inscription, code par e-mail, connexion",
    blocks: [
      { kind: 'h', text: "S'inscrire" },
      { kind: 'steps', items: [
        "Sur la page de connexion, touche **S'inscrire gratuitement**.",
        "Choisis ton **nom de plume** : c'est le nom que les autres verront.",
        "Entre ton **e-mail** et un **mot de passe** d'au moins 8 caractères, avec une lettre et un chiffre.",
        "Indique ta **date de naissance** (13 ans minimum). Elle sert à te montrer les histoires adaptées à ton âge.",
        "Choisis ton **genre**, ton **type de compte** (Lecteur ou Auteur) et, si tu veux, tes genres préférés.",
        'Touche **Créer mon compte**.',
      ] },
      { kind: 'p', text: "PLUME t'envoie alors un e-mail avec un **code à 6 chiffres**. Tape-le ou colle-le, puis touche **Vérifier le code**." },
      { kind: 'tip', text: "Le mail n'arrive pas ? Regarde dans les **spams** ou l'onglet **Promotions**, attends une minute, puis touche **Renvoyer le code**. Utilise toujours le dernier code reçu." },
      { kind: 'p', text: "Avec le bouton **Google**, PLUME te demande juste ta date de naissance et ton type de compte. Pour pouvoir aussi te connecter par e-mail plus tard : **Paramètres** › **Compte** › **Créer un mot de passe**." },
      { kind: 'h', text: 'Lecteur ou Auteur ?' },
      { kind: 'list', items: [
        '**Lecteur** : tu lis, tu écoutes, tu commentes, tu suis tes auteurs.',
        '**Auteur** : tout ça, et en plus tu écris et publies tes histoires.',
      ] },
      { kind: 'note', text: "Tu ne peux changer de type de compte **qu'une seule fois**, dans **Paramètres** › **Compte** › **Type de compte**." },
      { kind: 'p', text: "**Mot de passe oublié ?** Sur la page de connexion, touche **Oublié ?**. Tu reçois un code par e-mail, puis tu choisis un nouveau mot de passe." },
    ],
    actions: [{ kind: 'settings', section: 'account', label: 'Ouvrir Paramètres › Compte' }],
  },
  {
    id: 'navigate',
    title: "Se repérer dans l'appli",
    summary: 'Les boutons du bas, du haut et le menu',
    blocks: [
      { kind: 'h', text: 'La barre du bas' },
      { kind: 'list', items: [
        "**Accueil** : les histoires proposées et celle que tu es en train de lire.",
        '**Biblio** : ta bibliothèque.',
        "**Écrire** (au milieu) : ton atelier d'écriture, pour les comptes Auteur.",
        '**Messages** : tes conversations et tes clubs de lecture.',
        '**Profil** : ta page, tes trophées et les paramètres.',
      ] },
      { kind: 'h', text: 'La barre du haut' },
      { kind: 'list', items: [
        "Les **trois traits**, à gauche, ouvrent le menu. Un point violet dessus veut dire qu'un défi est prêt à être récupéré.",
        'Le **soleil** ou la **lune** passe en mode clair ou sombre.',
        'La **cloche** affiche tes notifications.',
        'Ta **photo** ouvre ton profil.',
      ] },
      { kind: 'p', text: "Dans le menu, tu trouves aussi **Explorer**, **Succès** (tes trophées), **Défis**, **Mon mois sur PLUME**, les **Paramètres**, ce guide et **Signaler un bug**." },
      { kind: 'note', text: "Le message « **PLUME s'étire…** » veut dire que le serveur se réveille après un moment sans visite. Ça peut prendre jusqu'à une minute. Patiente, ça repart tout seul." },
    ],
  },
  {
    id: 'find',
    title: 'Trouver une histoire',
    summary: "L'accueil, la recherche, la fiche d'un livre",
    blocks: [
      { kind: 'p', text: "Fais défiler l'**accueil** : **Continuer la lecture**, **Dernières sorties**, **Sélection pour toi** (filtrable par genre), **Tendances**, et **Bientôt dans ta bibliothèque** pour les prochains chapitres annoncés." },
      { kind: 'p', text: "La barre **Que cherches-tu ?** trouve à la fois des livres et des membres. Dans le menu, **Explorer** montre toutes les histoires, avec des filtres par genre et un tri (tendances, plus populaires, mieux notées…). Touche **Sauvegarder ce filtre** pour garder une recherche." },
      { kind: 'h', text: "La fiche d'un livre" },
      { kind: 'p', text: "La première fois que tu touches un livre, sa **fiche** s'ouvre : résumé, auteur, liste des chapitres. Touche **Commencer la lecture**." },
      { kind: 'p', text: "Si tu as déjà commencé ce livre, un simple toucher te ramène là où tu en étais. Pour revoir la fiche, **garde le doigt appuyé** une demi-seconde sur la couverture." },
      { kind: 'p', text: "Quand l'auteur annonce un prochain chapitre, un compte à rebours s'affiche sur la fiche : touche **Me prévenir** pour être averti à sa sortie." },
      { kind: 'tip', text: "Certaines histoires demandent un âge minimum (12, 16 ou 18 ans). Si un livre te refuse l'accès, c'est pour ça." },
    ],
    actions: [{ kind: 'tab', tab: 'explore', label: 'Ouvrir Explorer' }],
  },
  {
    id: 'read',
    title: 'Lire',
    summary: "Chapitres, affichage, commentaires, hors ligne",
    blocks: [
      { kind: 'p', text: "En haut de la liseuse : la flèche pour **revenir**, puis les **chapitres** (le sommaire), le **défilement automatique**, le **téléchargement** pour lire sans internet, et les **réglages d'affichage**." },
      { kind: 'p', text: "Pour changer de chapitre, descends en bas du texte : **Chapitre suivant**, ou **Précédent** / **Suivant**. Le sommaire marque chaque chapitre Lu, Entamé ou Non lu." },
      { kind: 'h', text: "Régler l'affichage" },
      { kind: 'list', items: [
        'la **taille du texte**, la **police**, l\'**interligne** et les **marges** ;',
        'le **thème** : clair, sépia, OLED (noir complet), et d\'autres ;',
        'le **filtre lumière bleue** et **garder l\'écran allumé** ;',
        'le **mode cinéma** et le **mode immersion** (plein écran) ;',
        'une **ambiance sonore** : pluie, forêt, feu de cheminée, océan…',
      ] },
      { kind: 'h', text: 'Toucher un paragraphe' },
      { kind: 'p', text: "Touche un paragraphe : une petite barre apparaît pour le **commenter**, **aimer** le passage, **sauvegarder la citation**, le **surligner** ou y ajouter une **note** (ces deux-là, toi seul les vois), ou créer une **PlumeCard**, une image de la citation à partager." },
      { kind: 'h', text: 'À la fin du chapitre' },
      { kind: 'p', text: "Touche **J'aime ce chapitre** : c'est ce qui donne envie à l'auteur d'écrire la suite. Tu peux aussi noter le livre de 1 à 5, l'ajouter en favori, suivre l'auteur et le ranger dans **En cours**, **Terminé** ou **À lire**. Le bouton **Commentaires** ouvre les avis sur le chapitre." },
      { kind: 'p', text: "Certains chapitres ont une **musique** choisie par l'auteur. Un petit lecteur te permet de régler le volume, de la couper ou de le cacher." },
      { kind: 'h', text: 'Lire sans internet' },
      { kind: 'p', text: "Avant de partir sans connexion, ouvre le livre et touche l'icône de **téléchargement** en haut de la liseuse. Le livre apparaît alors dans **Disponibles hors ligne** sur l'accueil." },
    ],
    actions: [{ kind: 'settings', section: 'reading', label: 'Ouvrir Paramètres › Lecture' }],
  },
  {
    id: 'listen',
    title: 'Écouter une histoire',
    summary: 'Le livre audio et les narrateurs',
    blocks: [
      { kind: 'steps', items: [
        "Ouvre un chapitre. En haut du texte, tu vois la carte **Lecture audio**.",
        'Touche **Écouter ce chapitre**. Le texte se surligne au fil de la voix.',
        'Règle la **vitesse** si besoin.',
        "Touche **Pause** pour t'arrêter, **Arrêter** pour couper, ou **réduis** le lecteur.",
      ] },
      { kind: 'h', text: 'Choisir ta voix' },
      { kind: 'p', text: "Touche **Narrateur** pour choisir qui te lit l'histoire. Chaque narrateur a un bouton **Écouter un extrait**." },
      { kind: 'list', items: [
        "**Automatique** : le meilleur narrateur déjà prêt pour ce chapitre. Le plus simple si tu hésites.",
        "**Les narrateurs** (Rani, Ryan…) : des voix naturelles enregistrées à l'avance, pour les livres en français.",
        "**Voix standard** : la voix de ton téléphone. Elle marche tout de suite et sans internet, mais elle est plus robotique.",
      ] },
      { kind: 'p', text: "Un chapitre qui vient de sortir n'est pas encore enregistré : la voix standard lit en attendant. Tu peux recevoir la notification « **Version audio disponible** » quand l'enregistrement est prêt." },
      { kind: 'tip', text: "Dans **Paramètres** › **Lecture**, tu peux télécharger une **voix hors ligne**, plus naturelle que la voix standard. Coche « uniquement en Wi-Fi » pour ne pas utiliser tes données mobiles." },
    ],
  },
  {
    id: 'library',
    title: 'Ta bibliothèque',
    summary: 'Retrouver et ranger tes livres',
    blocks: [
      { kind: 'p', text: "L'onglet **Biblio** range tes livres en trois étagères : **En cours**, **À lire** et **Terminés**. **Reprendre une histoire**, en haut, te ramène au bon chapitre en un geste, et une pastille te signale les nouveaux chapitres." },
      { kind: 'p', text: "Tu peux créer des **collections**, par exemple « Lectures du soir » : touche **Créer**, donne un nom, puis coche les livres. Supprimer une collection ne supprime ni tes livres ni ta progression." },
    ],
    actions: [{ kind: 'tab', tab: 'library', label: 'Ouvrir ma bibliothèque' }],
  },
  {
    id: 'notifications',
    title: 'Les notifications',
    summary: 'Être prévenu des nouveaux chapitres',
    blocks: [
      { kind: 'p', text: "Elles te préviennent quand un auteur que tu suis publie, quand on te répond, quand on t'écrit ou quand un chapitre attendu sort." },
      { kind: 'p', text: "Au début, PLUME te propose **Active les notifications** : touche **Activer**, puis **Autoriser**." },
      { kind: 'p', text: "Tu as refusé ? Va dans **Paramètres** › **Notifications** et touche **Activer**. Si ça ne marche toujours pas, autorise-les dans les réglages du téléphone : **Applications** › **PLUME** › **Notifications**." },
      { kind: 'p', text: "Au même endroit, choisis ce que tu reçois et règle les sons. La **cloche** en haut garde tes notifications ; **Tout lu** les marque toutes comme lues." },
    ],
    actions: [{ kind: 'settings', section: 'notifications', label: 'Ouvrir Paramètres › Notifications' }],
  },
  {
    id: 'profile',
    title: 'Ton profil, tes Plumes et les défis',
    summary: 'Photo, bannière, trophées, confidentialité',
    blocks: [
      { kind: 'p', text: "Dans **Profil**, touche ta **photo** ou ta **bannière** pour les changer. La bannière peut être animée : un GIF, ou une petite vidéo de 10 secondes maximum." },
      { kind: 'p', text: "Touche **Modifier** pour ta biographie et tes genres préférés. Tu peux mettre trois trophées **à la une** : touche un emplacement vide pour en choisir un." },
      { kind: 'h', text: 'Les Plumes et les défis' },
      { kind: 'p', text: "Les **Plumes** se gagnent en relevant des défis. **Rien ne s'achète avec de l'argent.**" },
      { kind: 'steps', items: [
        'Ouvre le menu et touche **Défis**.',
        'Tu vois les défis du jour et de la semaine : lire des chapitres, commenter, suivre un auteur…',
        'Quand un défi est réussi, touche **Récupérer**.',
      ] },
      { kind: 'p', text: "Ce que tu peux faire de tes Plumes ? À toi de le découvrir." },
      { kind: 'h', text: 'Confidentialité' },
      { kind: 'p', text: "Dans **Paramètres** › **Confidentialité & sécurité**, tu choisis ce que les autres voient (profil privé, abonnés, lectures en cours…), qui peut te suivre, commenter tes histoires ou t'écrire, et tu retrouves les comptes bloqués." },
    ],
    actions: [
      { kind: 'tab', tab: 'challenges', label: 'Ouvrir les Défis' },
      { kind: 'settings', section: 'privacy', label: 'Ouvrir la confidentialité' },
    ],
  },
  {
    id: 'messages',
    title: 'Messages et clubs de lecture',
    summary: 'Écrire aux autres membres',
    blocks: [
      { kind: 'p', text: "Pour écrire à quelqu'un, va sur son profil et touche **Message**. Avec tes amis, tu écris librement. Avec quelqu'un d'autre, ton premier message part comme une **demande** : après quelques messages, il faut que la personne accepte. Quand on t'écrit pour la première fois, tu choisis **Accepter** ou **Refuser**." },
      { kind: 'p', text: "Le bouton **+** envoie une photo, un document ou un livre de PLUME. Tu peux aussi envoyer une note vocale, un sticker, ou cacher un message derrière un « spoiler ». **Appuie longuement** sur un message pour y répondre, le modifier, le supprimer ou le signaler." },
      { kind: 'p', text: "Un **club de lecture**, c'est une discussion de groupe. Dans **Messages**, crée le tien ou rejoins un club public." },
      { kind: 'note', text: "Quelqu'un te met mal à l'aise ? Sur son profil, touche **Bloquer ce profil** ou **Signaler ce profil**." },
    ],
    actions: [{ kind: 'tab', tab: 'messages', label: 'Ouvrir mes messages' }],
  },
  {
    id: 'write',
    title: 'Écrire et publier',
    summary: 'Pour les comptes Auteur',
    blocks: [
      { kind: 'h', text: 'Créer ton histoire' },
      { kind: 'steps', items: [
        'Touche **Écrire**, puis **Nouvelle histoire**.',
        'Donne un **titre** et un **résumé** qui donne envie.',
        "Ajoute une **couverture** (sinon PLUME en crée une) et choisis au moins un **genre**.",
        'Choisis la structure : **par chapitres** ou **par tomes**.',
        "Touche **Valider et créer l'œuvre**.",
      ] },
      { kind: 'p', text: "**Publier en anonyme** affiche « Anonyme » à la place de ton nom et de ta photo." },
      { kind: 'h', text: 'Écrire un chapitre' },
      { kind: 'p', text: "Touche **Écrire le premier chapitre** ou **Nouveau chapitre**. Tu as le gras, l'italique, le souligné, un séparateur et l'ajout d'une illustration. **Tout s'enregistre automatiquement.**" },
      { kind: 'tip', text: "Tu écris dans Word ? Le bouton **Importer** de l'atelier prend un fichier .docx ou .txt et peut le découper en chapitres, en brouillon." },
      { kind: 'h', text: 'Publier' },
      { kind: 'p', text: 'Un chapitre est **Brouillon** (toi seul le vois), **Prêt** ou **En ligne**. Pour être lu, il faut deux choses :' },
      { kind: 'steps', items: [
        "**Mettre le chapitre en ligne** (bouton **Mettre en ligne** dans l'atelier, ou **Publier le chapitre** dans l'éditeur).",
        "**Publier l'œuvre** elle-même, une fois, depuis les options du livre. Sans ça, ses chapitres restent « Prêt » et personne ne les voit.",
      ] },
      { kind: 'p', text: "**Programmer la publication** fait sortir un chapitre tout seul à la date choisie. Coche **Annoncer ce chapitre** pour afficher un compte à rebours à tes lecteurs." },
      { kind: 'p', text: "Le bouton **OST** d'un chapitre ajoute une musique : YouTube, Spotify, une ambiance PLUME ou ton propre MP3. L'onglet **Statistiques** montre où tes lecteurs décrochent." },
    ],
    actions: [{ kind: 'tab', tab: 'write', label: "Ouvrir mon atelier" }],
  },
];

export const GUIDE_FAQ: GuideFaq[] = [
  { q: "L'appli reste sur « PLUME s'étire… ».", a: "Le serveur se réveille, ça peut prendre une minute. Si ça dure, vérifie ta connexion et relance l'appli." },
  { q: 'Je ne reçois pas le code par e-mail.', a: "Regarde les spams et l'onglet Promotions, vérifie l'adresse, attends une minute, puis touche « Renvoyer le code »." },
  { q: '« Code invalide ou expiré ».', a: 'Demande un nouveau code et utilise le tout dernier reçu.' },
  { q: "Je ne peux pas écrire d'histoire.", a: "Ton compte est en mode Lecteur. Passe en Auteur dans Paramètres › Compte › Type de compte (une seule fois possible)." },
  { q: "Un livre me refuse l'accès.", a: "Il demande un âge supérieur au tien, d'après ta date de naissance." },
  { q: 'La voix ne lit rien.', a: "Monte le volume. Pour la voix standard, vérifie que la synthèse vocale du téléphone (Google ou Samsung) est installée et activée. Tu peux aussi choisir un narrateur." },
  { q: "Je ne reçois pas de notifications.", a: "Active-les dans Paramètres › Notifications, puis autorise PLUME dans les réglages du téléphone. Sur iPhone, ouvre PLUME depuis l'icône de l'écran d'accueil." },
  { q: 'Un bandeau parle d\'« actions en attente ».', a: "Tu as aimé ou rangé un livre sans connexion. Tout sera envoyé dès que tu retrouveras internet." },
  { q: '« Session expirée ».', a: 'Touche « Se reconnecter » et entre à nouveau ton e-mail et ton mot de passe.' },
  { q: 'Changer de pseudo ou d\'e-mail.', a: 'Paramètres › Compte. Le pseudo change une fois tous les 30 jours, l\'e-mail une fois tous les 90 jours.' },
  { q: '« Traduction bientôt disponible ».', a: "La traduction automatique des histoires n'est pas encore ouverte." },
  { q: 'Supprimer mon compte.', a: "Paramètres › Données › Supprimer mon compte. C'est définitif. Tu peux d'abord télécharger une copie de tes données au même endroit." },
];

export const GUIDE_HELP_TITLE = "Besoin d'aide ?";
export const GUIDE_HELP_TEXT =
  "Un problème que ce guide ne règle pas ? Touche **Signaler un bug** : explique ce qui s'est passé, une capture de l'écran est jointe. On lit tous les messages.";
export const GUIDE_FAQ_TITLE = 'Questions fréquentes';
export const GUIDE_BUG_LABEL = 'Signaler un bug';
export const GUIDE_CLOSE_LABEL = 'Fermer le guide';

/** Decoupe « **gras** » en morceaux { text, bold }. */
export function splitBold(text: string): { text: string; bold: boolean }[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? { text: part.slice(2, -2), bold: true }
      : { text: part, bold: false });
}
