// Proxy du serveur de développement pour `npm run banc` (E3-16, ADR 0033) : `/banc-api`
// vers le récepteur local, dont le port est choisi au démarrage (BANC_PORT).
const port = process.env.BANC_PORT;
if (!port) throw new Error('BANC_PORT manquant : lancer le banc par `npm run banc`.');

export default {
  '/banc-api': { target: `http://127.0.0.1:${port}`, secure: false, changeOrigin: true },
};
