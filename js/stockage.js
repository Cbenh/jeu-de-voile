// Records et réglages, gardés sur l'appareil dans IndexedDB. Tout est lu une fois au démarrage, puis chaque changement est écrit aussitôt.
const NOM = 'jeu-de-voile', memoire = new Map(); let base = null;
const promesse = r => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
export const pret = (async () => {
  try {
    const o = indexedDB.open(NOM, 1); o.onupgradeneeded = () => o.result.createObjectStore('valeurs'); base = await promesse(o);
    const m = base.transaction('valeurs').objectStore('valeurs'), [k, v] = await Promise.all([promesse(m.getAllKeys()), promesse(m.getAll())]); k.forEach((c, i) => memoire.set(c, v[i]));
    navigator.storage?.persist?.().catch(() => { });
  } catch (e) { base = null; console.warn('Sauvegarde indisponible, le jeu continue sans.', e); }
})();
export function memo(cle, valeur) {
  if (valeur === undefined) return memoire.get(cle) ?? null;
  const v = JSON.parse(JSON.stringify(valeur)); memoire.set(cle, v);
  try { base?.transaction('valeurs', 'readwrite').objectStore('valeurs').put(v, cle); } catch (e) { console.warn('Sauvegarde impossible', e); }
  return null;
}
