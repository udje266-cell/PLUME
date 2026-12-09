# Bannières de profil animées (Cloudinary)

Les bannières de profil acceptent : image fixe (recadrée 5:2 côté client),
GIF/WebP animé (≤ 8 Mo) et vidéo MP4/WebM (≤ 10 s, ≤ 15 Mo).
Les fichiers animés sont envoyés **tels quels** avec le preset non signé
(`VITE_CLOUDINARY_UPLOAD_PRESET`) ; le cadrage (point focal + zoom) est stocké
dans le fragment de l'URL (`#fx=..&fy=..&z=..`) et appliqué à l'affichage
(`object-position` + `scale`). Aucune migration.

## Réglage Cloudinary requis pour la vidéo
Console Cloudinary → Settings → Upload → Upload presets → preset PLUME (Unsigned) :
- **Resource type / Allowed formats** : laisser « Auto » (ou ajouter `mp4, webm`
  aux formats autorisés en plus des images). Si le preset est limité aux images,
  l'envoi vidéo échoue et l'app affiche `errors:upload.videoPresetRefused`.
- Facultatif : limiter la taille max (`max_file_size`) à 15 Mo.

## Serveur
`PUT` du profil : `banner` doit être `data:image/…`, une URL `https:`, et pour
une vidéo uniquement `https://res.cloudinary.com/<CLOUDINARY_CLOUD_NAME>/video/upload/…`
(`isAcceptableBannerUrl`, `src/utils/profileBanner.ts`). La variable
`VITE_CLOUDINARY_CLOUD_NAME` (ou `CLOUDINARY_CLOUD_NAME`) doit être définie côté
serveur, sinon les bannières vidéo sont refusées.

## Transformations d'URL
Posters/images fixes : `so_0` (1re image d'une vidéo) et `pg_1` (1re image d'un
GIF/WebP) — transformations publiques, sans signature, sauf si « Strict
transformations » est activé sur le compte (à laisser désactivé). Un recadrage
serveur `c_crop` n'est pas utilisé : il exige les dimensions du média et ne
réduirait que peu le poids ; le cadrage CSS garantit le même rendu partout.
