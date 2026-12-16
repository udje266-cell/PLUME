/**
 * Politique de confidentialité de PLUME.
 *
 * NOTE POUR L'ÉQUIPE : ce texte a été rédigé à partir des données réellement
 * traitées par le code (prisma/schema.prisma, server.ts, utils/*) et des grands
 * cadres légaux connus (RGPD/UK GDPR, CCPA/CPRA, LGPD, PIPEDA/Loi 25, PIPL,
 * APPI, PIPA, DPDP Act 2023, POPIA, NDPA 2023, loi ivoirienne 2013-450, loi
 * sénégalaise 2008-12, Privacy Act australien, COPPA). Il DOIT être relu par
 * un juriste avant publication (À FAIRE RELIRE PAR UN JURISTE). Informations
 * éditeur fournies par le propriétaire : D. Group, Abidjan (Côte d'Ivoire),
 * contact udje266@gmail.com ; serveur Render (Francfort) ; base PostgreSQL Neon
 * (région UE, non vérifiable dans le code : formulation volontairement prudente).
 * public/privacy.html reprend ce texte à l'identique : le mettre à jour en même temps.
 * Toute modification des sous-traitants dans le code doit être reportée ici.
 */

export interface PolicyBlock {
  /** Paragraphe simple. */
  p?: string;
  /** Liste à puces. */
  list?: string[];
  /** Sous-titre. */
  h?: string;
}

export interface PolicySection {
  id: string;
  title: string;
  blocks: PolicyBlock[];
}

export const PRIVACY_POLICY_VERSION = '2.2';
export const PRIVACY_POLICY_EFFECTIVE_DATE = '16 décembre 2026';
// Reste a valider par un juriste : DPO / representants UE-UK, Information
// Officer (POPIA), Grievance Officer (DPDP) si requis ; formalites ARTCI.
export const PRIVACY_PUBLISHER = 'D. Group';
export const PRIVACY_PUBLISHER_LOCATION = "Abidjan, Côte d'Ivoire";
export const PRIVACY_CONTACT_EMAIL = 'udje266@gmail.com';

export const PRIVACY_POLICY_INTRO =
  "PLUME est une application sociale de lecture et d'écriture. Cette politique explique quelles données personnelles nous traitons, pourquoi, combien de temps, avec qui nous les partageons et comment vous pouvez exercer vos droits, où que vous soyez dans le monde.";

export const PRIVACY_POLICY: PolicySection[] = [
  {
    id: 'responsable',
    title: '1. Qui est responsable de vos données ?',
    blocks: [
      { p: `Le responsable du traitement (ou « entreprise » au sens du droit californien, « agent de traitement » au sens du droit brésilien) est ${PRIVACY_PUBLISHER}, éditeur de PLUME, établi à ${PRIVACY_PUBLISHER_LOCATION}, joignable à l'adresse ${PRIVACY_CONTACT_EMAIL}.` },
      { p: `Pour toute question relative à vos données ou pour exercer vos droits : ${PRIVACY_CONTACT_EMAIL}.` },
      { p: "Le traitement est soumis à la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel, sous le contrôle de l'Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire (ARTCI), ainsi qu'aux lois de protection des données des pays où se trouvent nos utilisateurs lorsqu'elles s'appliquent (RGPD, etc., voir section 7)." },
      { p: "Lorsque la loi l'exige, nous désignerons un délégué à la protection des données (DPO), un représentant dans l'Union européenne et/ou au Royaume-Uni (art. 27 RGPD), un « Information Officer » (POPIA), un « Grievance Officer » (DPDP Act) ou un représentant local ; leurs coordonnées seront alors indiquées dans cette politique." },
    ],
  },
  {
    id: 'donnees',
    title: '2. Données que nous collectons',
    blocks: [
      { h: 'Données que vous nous fournissez' },
      { list: [
        "Compte : adresse e-mail, pseudo, mot de passe (stocké uniquement sous forme de hash, jamais en clair), type de compte (Lecteur / Auteur), date de naissance, sexe (facultatif).",
        "Connexion avec Google : identifiant Google, adresse e-mail, nom et photo de profil transmis par Google.",
        "Profil public : photo de profil, bannière, biographie, genres préférés, trophées mis en vitrine, stickers personnalisés.",
        "Contenus : histoires, chapitres, couvertures, commentaires, réponses, notes de passages, citations enregistrées, collections, sondages, réactions.",
        "Messages privés et messages de groupes de lecture, y compris les images ou fichiers partagés.",
        "Signalements de contenus ou de comptes et rapports envoyés au support (texte et modèle d'appareil/navigateur).",
        "Réglages : confidentialité (profil privé, visibilité des abonnés, qui peut vous écrire, vous suivre ou commenter), préférences de lecture et d'écriture, notifications.",
      ] },
      { h: "Données générées par votre utilisation" },
      { list: [
        "Activité de lecture : progression par chapitre, historique, listes de lecture, favoris, « j'aime », notes, événements de lecture servant aux statistiques des auteurs.",
        "Relations sociales : abonnements, amitiés, comptes bloqués.",
        "Gamification : points d'expérience, niveaux, accomplissements.",
        "Activité d'écriture : dates et heures (et fuseau horaire de l'appareil) de vos sessions d'écriture, avec le nombre de mots, enregistrées pour calculer vos succès d'auteur ; supprimées avec votre compte et incluses dans l'export de vos données.",
        "Données techniques : jetons de notification de l'appareil (Firebase Cloud Messaging / Web Push), adresse IP et horodatages traités dans les journaux du serveur et pour la limitation anti-abus, type d'appareil.",
        "Compteurs d'usage : nombre d'utilisations du jour, par compte, des services limités (assistance IA, traduction, voix, envois de fichiers, codes envoyés par e-mail), pour éviter les abus ; remis à zéro chaque jour.",
        "Sécurité et modération : indicateurs de confiance, signalements, codes de vérification à usage unique envoyés par e-mail.",
      ] },
      { p: "Nous ne collectons pas vos contacts téléphoniques, votre géolocalisation précise ni de données biométriques. Nous ne vendons pas vos données et n'affichons pas de publicité ciblée." },
      { p: "Données sensibles : vos lectures et écrits peuvent, indirectement, révéler des opinions ou des aspects de votre vie privée. Nous ne les utilisons jamais pour vous profiler à des fins publicitaires." },
    ],
  },
  {
    id: 'finalites',
    title: '3. Finalités et bases légales',
    blocks: [
      { list: [
        "Créer et gérer votre compte, vous authentifier, sécuriser l'accès — exécution du contrat.",
        "Publier vos histoires, afficher votre profil, permettre la lecture, les commentaires, la messagerie et les groupes — exécution du contrat.",
        "Synchroniser votre progression entre appareils et vous proposer des recommandations dans l'application — exécution du contrat et intérêt légitime.",
        "Envoyer des notifications push — votre consentement (autorisation donnée sur l'appareil, retirable à tout moment).",
        "Envoyer des e-mails transactionnels (codes de vérification, réinitialisation de mot de passe) — exécution du contrat.",
        "Fonctions d'assistance par intelligence artificielle et de lecture audio, lorsque vous les utilisez — exécution du contrat ; vous pouvez ne pas les utiliser.",
        "Modération, lutte contre le spam, la fraude et les abus, protection des mineurs — intérêt légitime et obligations légales.",
        "Statistiques agrégées pour les auteurs et amélioration du service — intérêt légitime.",
        "Vérifier l'âge minimum et appliquer les protections adaptées aux mineurs — obligation légale.",
        "Répondre aux demandes des autorités et défendre nos droits — obligation légale et intérêt légitime.",
      ] },
      { p: "Lorsque le traitement repose sur votre consentement, vous pouvez le retirer à tout moment, sans remettre en cause les traitements déjà effectués. Au Brésil (LGPD), en Inde (DPDP Act), en Chine (PIPL), en Corée (PIPA) et dans les autres pays où le consentement est la base principale, votre inscription et vos réglages valent consentement aux traitements décrits ici, que vous pouvez retirer en supprimant votre compte ou en modifiant vos réglages." },
    ],
  },
  {
    id: 'conservation',
    title: '4. Durées de conservation',
    blocks: [
      { list: [
        "Données de compte, profil, contenus et messages : tant que votre compte est actif.",
        "À la suppression du compte : effacement immédiat des données liées dans la base de production ; les sauvegardes chiffrées de la base (hebdomadaires) sont conservées au plus 90 jours, puis supprimées automatiquement.",
        "Codes de vérification à usage unique : quelques minutes, jusqu'à leur expiration ou utilisation.",
        "Jetons de notification : jusqu'à la déconnexion, la désinstallation ou leur invalidation par le fournisseur.",
        "Journaux techniques et de sécurité : durée limitée fixée par notre hébergeur.",
        "Signalements et décisions de modération : le temps nécessaire au traitement, puis jusqu'à 12 mois pour prévenir la récidive, sauf obligation légale contraire.",
      ] },
    ],
  },
  {
    id: 'destinataires',
    title: '5. Destinataires et sous-traitants',
    blocks: [
      { p: "Vos données publiques (pseudo, avatar, bannière, biographie, histoires publiées, commentaires, et les éléments que vos réglages rendent visibles) sont accessibles aux autres membres. Vos messages privés ne sont visibles que de leurs participants ; les administrateurs peuvent y accéder uniquement en cas de signalement ou d'obligation légale." },
      { p: "Modération : lorsqu'un contenu est signalé, l'équipe de modération ne voit que l'extrait signalé (jamais le reste d'une conversation). Chaque décision (avertissement, restriction, suspension, retrait de contenu, bannissement) est motivée, vous est notifiée dans l'application et peut être contestée. Les actions des administrateurs sont consignées dans un journal interne, qui ne contient jamais le contenu de vos messages et est conservé au plus 12 mois. Un contenu retiré est masqué, jamais réécrit." },
      { p: "Nous faisons appel aux prestataires suivants, liés par contrat et n'agissant que sur nos instructions :" },
      { list: [
        "Render (Render Services, Inc., États-Unis) — hébergement du serveur et de l'application web, dans sa région Europe (Francfort, Allemagne).",
        "Neon (États-Unis) — base de données PostgreSQL managée hébergée dans l'Union européenne : stockage de toutes les données de compte et de contenu.",
        "GitHub (États-Unis) — stockage des sauvegardes chiffrées de la base de données, conservées au plus 90 jours.",
        "Cloudinary — hébergement des images (avatars, bannières, couvertures, images partagées) et des fichiers audio envoyés par les auteurs pour les musiques de chapitre.",
        "Brevo — envoi des e-mails transactionnels (codes, réinitialisation).",
        "Google — connexion « Continuer avec Google » (Google Identity) et notifications push sur Android (Firebase Cloud Messaging).",
        "Services Web Push des navigateurs (Google, Mozilla, Apple, Microsoft) — notifications sur le web.",
        "DeepL (DeepL SE, Allemagne, Union européenne) — traduction automatique : lorsque vous demandez la traduction d'un chapitre publié, son texte est envoyé à DeepL ; l'assistance IA ci-dessous sert de secours si DeepL est indisponible.",
        "DeepSeek (Chine) ou, à défaut, Google Gemini — fonctions d'assistance IA, uniquement pour les textes que vous soumettez à ces fonctions.",
        "Google Cloud Text-to-Speech (Google, États-Unis) — synthèse vocale : lorsque vous écoutez un chapitre avec la voix naturelle, le texte de ce chapitre est envoyé à Google Cloud pour générer l'audio (l'audio obtenu est conservé en cache sur notre serveur pour ne pas renvoyer le même texte). Aucune donnée de compte (e-mail, pseudo) n'est transmise.",
        "Voix hors ligne Piper (sur l'appareil) : cette voix fonctionne entièrement sur votre téléphone ou ordinateur ; aucun texte n'est envoyé à PLUME ni à un tiers. À la première écoute dans une langue, le modèle de voix (environ 60 à 80 Mo) et le moteur de synthèse sont téléchargés depuis Hugging Face (rhasspy/piper-voices, États-Unis) et jsDelivr, puis conservés sur l'appareil ; ces services ne reçoivent que la requête de téléchargement (adresse IP, comme pour toute page web), jamais le texte lu. Vous pouvez supprimer les voix dans Paramètres › Lecture.",
        "ElevenLabs (États-Unis) — synthèse vocale de secours : lorsque vous choisissez la voix naturelle pour écouter un chapitre, le texte de ce chapitre est envoyé à ElevenLabs pour générer l'audio. Aucune donnée de compte (e-mail, pseudo) n'est transmise ; si vous utilisez la voix de l'appareil, rien n'est envoyé.",
        "Kaggle (Google, États-Unis) et Cloudinary (États-Unis) — voix premium : le texte des chapitres PUBLIÉS (jamais les brouillons) est transmis à Kaggle, qui génère à l'avance un fichier audio par chapitre et par voix ; ce fichier est stocké chez Cloudinary puis lu dans l'application. Aucune donnée de compte (e-mail, pseudo, historique de lecture) n'est transmise ; le fichier est supprimé ou remplacé quand le chapitre change ou est supprimé.",
        "YouTube (Google, États-Unis) et Spotify (Suède) — musiques de chapitre (OST) : quand un chapitre contient un lien musical choisi par l'auteur, le lecteur officiel de YouTube (mode « confidentialité renforcée », youtube-nocookie.com) ou de Spotify se charge depuis leurs serveurs. Ils reçoivent alors votre adresse IP et des informations techniques sur l'appareil, et peuvent déposer des cookies selon leurs propres politiques de confidentialité. PLUME ne leur transmet ni votre compte ni ce que vous lisez. Les ambiances PLUME, elles, sont générées sur votre appareil : rien n'est envoyé.",
        "Le cas échéant, un service de cache Redis hébergé — compteurs techniques temporaires.",
      ] },
      { p: "Nous pouvons aussi communiquer des données aux autorités lorsque la loi l'impose, ou à un acquéreur en cas de fusion ou de cession, avec information préalable." },
    ],
  },
  {
    id: 'transferts',
    title: '6. Transferts internationaux',
    blocks: [
      { p: "PLUME est édité depuis la Côte d'Ivoire ; le serveur et la base de données sont hébergés dans l'Union européenne (Render à Francfort, Neon dans l'UE). Certains sous-traitants sont établis aux États-Unis (Render, Neon, Cloudinary, Google (dont Kaggle), ElevenLabs, GitHub) ou, pour certains services d'IA, en Chine, et peuvent traiter des données hors de l'UE. Vos données circulent donc entre la Côte d'Ivoire, l'Union européenne et les États-Unis." },
      { list: [
        "Depuis l'UE/EEE, le Royaume-Uni et la Suisse : clauses contractuelles types de la Commission européenne (et addendum britannique), ou certification au Data Privacy Framework UE-États-Unis lorsque le prestataire y adhère, complétées par des mesures techniques (chiffrement en transit).",
        "Côte d'Ivoire (loi n° 2013-450) : les transferts vers l'UE et les États-Unis sont encadrés par des garanties contractuelles et effectués dans le respect des formalités prévues auprès de l'ARTCI.",
        "Depuis le Brésil (LGPD), l'Afrique du Sud (POPIA), le Nigeria (NDPA), le Sénégal et le Canada : garanties contractuelles équivalentes et, lorsque requis, autorisation ou déclaration auprès de l'autorité compétente (ARTCI, CDP…). Au Québec, une évaluation des facteurs relatifs à la vie privée précède tout transfert hors province.",
        "Depuis la Chine (PIPL) : nous recueillons votre consentement distinct avant tout transfert transfrontalier et appliquons le contrat type de la CAC lorsque requis.",
        "Depuis l'Inde (DPDP Act) : transferts autorisés sauf vers les pays faisant l'objet d'une restriction gouvernementale.",
        "Fonctions IA : le texte que vous soumettez peut être transmis à DeepSeek (Chine) ou Google (États-Unis). N'y incluez pas d'informations personnelles sensibles.",
      ] },
    ],
  },
  {
    id: 'droits',
    title: '7. Vos droits',
    blocks: [
      { p: "Quel que soit votre pays, vous pouvez : accéder à vos données, les rectifier, les supprimer, en obtenir une copie portable, retirer votre consentement et vous opposer à certains traitements." },
      { h: 'Comment les exercer' },
      { list: [
        "Dans l'application : Paramètres > Compte (rectification), Paramètres > Confidentialité & sécurité (visibilité, blocages), Paramètres > Données (télécharger mes données au format JSON, supprimer mon compte). Procédure détaillée : https://plume-app-fudd.onrender.com/delete-account.html.",
        `Contact : ${PRIVACY_CONTACT_EMAIL} (objet : « Données personnelles »). Nous pouvons vous demander de prouver votre identité. Réponse sous 30 jours (1 mois RGPD, 45 jours CCPA, 15 jours LGPD, délais locaux applicables), prolongeable dans les cas prévus par la loi.`,
      ] },
      { h: 'Précisions par juridiction' },
      { list: [
        "UE / EEE / Royaume-Uni (RGPD, UK GDPR) : droits d'accès, rectification, effacement, limitation, portabilité, opposition, et de ne pas faire l'objet d'une décision exclusivement automatisée produisant des effets juridiques. Réclamation possible auprès de votre autorité (ex. CNIL en France, ICO au Royaume-Uni).",
        "Californie (CCPA/CPRA) et autres États américains dotés d'une loi (Virginie, Colorado, Connecticut, Utah, Texas, Oregon, etc.) : droit de savoir, d'accéder, de corriger, de supprimer, de limiter l'usage des données sensibles et de refuser la « vente » ou le « partage » — PLUME ne vend ni ne partage vos données à des fins de publicité comportementale. Aucune discrimination en cas d'exercice de vos droits. Vous pouvez désigner un agent autorisé. Recours possible auprès du procureur général de votre État.",
        "Brésil (LGPD) : confirmation du traitement, accès, correction, anonymisation, portabilité, information sur les partages, révocation du consentement ; réclamation auprès de l'ANPD.",
        "Canada (PIPEDA, Loi 25 du Québec) : accès, rectification, retrait du consentement, désindexation et portabilité (Québec) ; plainte auprès du Commissariat à la protection de la vie privée ou de la Commission d'accès à l'information.",
        "Chine (PIPL) : droits d'information, de décision, de consultation, de copie, de portabilité, de correction, de suppression et d'explication des règles de traitement.",
        "Japon (APPI) : divulgation, correction, cessation d'utilisation et de transfert à des tiers ; réclamation auprès de la PPC.",
        "Corée du Sud (PIPA) : accès, correction, suppression, suspension du traitement, retrait du consentement ; réclamation auprès de la PIPC.",
        "Inde (DPDP Act 2023) : accès, correction, effacement, réclamation auprès de notre Grievance Officer puis du Data Protection Board, et désignation d'une personne pour exercer vos droits en cas de décès ou d'incapacité.",
        "Afrique du Sud (POPIA) : accès, correction, suppression, opposition ; plainte auprès de l'Information Regulator.",
        "Nigeria (NDPA 2023) : accès, rectification, effacement, portabilité, opposition ; plainte auprès de la Nigeria Data Protection Commission.",
        "Côte d'Ivoire (loi n° 2013-450, droit applicable à l'éditeur) et Sénégal (loi 2008-12) : droits d'information, d'accès, d'opposition, de rectification et de suppression ; recours auprès de l'ARTCI ou de la Commission de protection des données personnelles (CDP).",
        "Australie (Privacy Act 1988, APP) : accès et correction ; plainte auprès de l'OAIC si notre réponse ne vous satisfait pas.",
      ] },
    ],
  },
  {
    id: 'mineurs',
    title: '8. Mineurs',
    blocks: [
      { p: "PLUME n'est pas destiné aux enfants de moins de 13 ans. Nous demandons votre date de naissance à l'inscription et n'ouvrons pas de compte en dessous de cet âge." },
      { list: [
        "États-Unis (COPPA) : nous ne collectons pas sciemment de données d'enfants de moins de 13 ans ; si cela arrive, nous les supprimons dès que nous en avons connaissance.",
        "Union européenne : en dessous de l'âge du consentement numérique fixé par votre pays (de 13 à 16 ans ; 15 ans en France), l'autorisation d'un titulaire de l'autorité parentale est requise.",
        "Corée du Sud (moins de 14 ans), Chine (moins de 14 ans, données traitées comme sensibles), Brésil (moins de 18 ans : intérêt supérieur de l'enfant, consentement parental pour les moins de 12 ans), Inde (moins de 18 ans : consentement parental vérifiable), Afrique du Sud (moins de 18 ans), Nigeria, Québec (moins de 14 ans) : consentement parental requis selon les seuils locaux.",
        "Pour les mineurs, nous appliquons des protections renforcées : contenus réservés aux adultes masqués selon l'âge déclaré, possibilité de profil privé, restriction des messages privés et absence de publicité.",
      ] },
      { p: `Si vous êtes parent et pensez que votre enfant nous a fourni des données sans autorisation, contactez-nous à ${PRIVACY_CONTACT_EMAIL}.` },
    ],
  },
  {
    id: 'stockage-local',
    title: '9. Cookies et stockage local',
    blocks: [
      { p: "PLUME n'utilise ni cookies publicitaires ni traceurs tiers de mesure d'audience. Nous utilisons uniquement :" },
      { list: [
        "Un cookie de session sécurisé (httpOnly) et/ou un jeton d'authentification, strictement nécessaires à la connexion.",
        "Le stockage local de votre appareil (localStorage) pour vos préférences : thème, réglages de lecture, musique des chapitres (activée, volume, lecteur caché), sons et catégories de notifications, brouillons, cache d'affichage.",
      ] },
      { p: "Contenus tiers : les lecteurs YouTube et Spotify affichés pour les musiques de chapitre peuvent utiliser leurs propres cookies. Vous pouvez couper les musiques de chapitre depuis leur lecteur ; ils ne se chargent alors plus." },
      { p: "Ces éléments étant strictement nécessaires ou liés à vos préférences, ils ne requièrent pas de consentement préalable au sens de la directive ePrivacy. Vous pouvez les effacer depuis les réglages de votre navigateur ou de votre appareil (vous serez alors déconnecté)." },
    ],
  },
  {
    id: 'securite',
    title: '10. Sécurité',
    blocks: [
      { list: [
        "Chiffrement des échanges (HTTPS/TLS) entre l'application, le serveur et nos prestataires.",
        "Mots de passe hachés, jamais stockés en clair ; invalidation des sessions lors d'un changement de mot de passe.",
        "Codes de vérification par e-mail pour les opérations sensibles, limitation du nombre de tentatives et protection anti-abus.",
        "Accès administrateur restreint et journalisé.",
      ] },
      { p: "Aucun système n'est infaillible : utilisez un mot de passe unique et signalez-nous toute activité suspecte." },
    ],
  },
  {
    id: 'violations',
    title: '11. Violation de données',
    blocks: [
      { p: "En cas de violation de données présentant un risque, nous notifierons l'autorité compétente dans les délais légaux (72 heures au titre du RGPD, de la NDPA et de la loi 25 « avec diligence » ; « dès que possible » pour POPIA, le DPDP Act, l'APPI et le régime australien des Notifiable Data Breaches) et vous informerons directement lorsque la loi l'exige ou que le risque est élevé, avec les mesures à prendre." },
    ],
  },
  {
    id: 'modifications',
    title: '12. Modifications',
    blocks: [
      { p: "Nous pouvons mettre à jour cette politique pour refléter l'évolution du service ou de la loi. En cas de changement important, nous vous en informerons dans l'application avant son entrée en vigueur et, si nécessaire, recueillerons à nouveau votre consentement. La version et la date d'effet figurent en haut de ce document." },
    ],
  },
  {
    id: 'contact',
    title: '13. Nous contacter',
    blocks: [
      { p: `${PRIVACY_PUBLISHER}, ${PRIVACY_PUBLISHER_LOCATION} — ${PRIVACY_CONTACT_EMAIL}. Vous pouvez aussi saisir à tout moment l'ARTCI (Côte d'Ivoire) ou l'autorité de protection des données de votre pays.` },
    ],
  },
];
