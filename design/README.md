# Images sources

`source-images/` contient les images originales (PNG haute résolution) fournies pour le projet :

- `*-icon.png` : pictogrammes des groupes musculaires (onglets de la bibliothèque d'exercices) ;
- les autres fichiers : illustrations des exercices (positions de départ et d'arrivée).

Le site n'utilise pas ces fichiers directement. Ils ont été redimensionnés et convertis en WebP
(environ 1,5 Mo au lieu de 24 Mo) dans `frontend/public/images/exercises/` et `frontend/public/images/muscles/`.

`site/` contient les originaux JPG/PNG des autres visuels du site (bannières, coachs, produits, logo,
silhouettes du dashboard). Ils ont été convertis en WebP pendant l'optimisation du site (474 Ko → 158 Ko) ; seules
les versions WebP sont dans `frontend/public/images/` (sauf `logo-mark.png`, gardé pour l'icône iOS).
