// Secret JWT des scripts de vérification locaux (une seule définition).
// Sans danger tant que les scripts refusent toute cible non locale.
export const DEV_JWT_SECRET = process.env.JWT_SECRET || 'plume_secret_dev_change_later';
