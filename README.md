# Jeu de voile

Jeu de voile 3D jouable dans le navigateur, installable sur iPad et utilisable hors ligne.

- `js/physique.js` : physique, sans dépendance 3D
- `js/geographie.js` : îles, fonds, courant, balises (zone fictive)
- `js/navigation.js` : instruments, route, pilote automatique, routage
- `js/trafic.js` : navires et risque d'abordage (AIS)
- `js/carte.js` : carte marine
- `js/ocean.js` : mer de la qualité Ultra (FFT, reflet, ombres), pour carte graphique dédiée
- `js/jeu.js` : boucle de jeu, commandes, affichage
- `js/stockage.js` : records et réglages (IndexedDB, sur l'appareil)
- `sw.js` : fonctionnement hors ligne

Tests : `node --test tests/*.test.js` (avec Node 22 ou plus récent).

Bibliothèques : three.js (MIT), police Saira Semi Condensed (OFL). Voir `LICENSES.txt`.
