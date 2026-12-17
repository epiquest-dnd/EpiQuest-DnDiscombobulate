# Journal des modifications

Les changements notables du projet sont consignés ici.

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet respecte le [versionnage sémantique](https://semver.org/lang/fr/).

## [Non publié]

### Ajouté

- Éditeur de cartes web pour le MJ : dessiner des rectangles et des formes sur une grille carrée ou hexagonale, choisir leur calque et leur style, les déplacer, les supprimer et changer leur ordre, annuler et rétablir. Import d'images de fond créditées et calage de la grille sur l'image. Tout se fait aussi au clavier, et la vue textuelle de la carte décrit chaque élément et le crédit des images.
- Fiche de personnage interactive sur le web : toutes les valeurs calculées, et un clic ou une touche pour lancer un test, une sauvegarde, une compétence, l'initiative ou un dé de vie, avec avantage ou désavantage. Quatre personnages d'exemple à essayer depuis l'accueil.
- Jets de dés tirés par le serveur avec un générateur sûr (`POST /api/rolls`), avec le détail de chaque dé.
- API du moteur de règles (`POST /api/characters/compute`) : à partir d'un brouillon de personnage, renvoie la fiche calculée, les problèmes à corriger champ par champ et les choix encore possibles, pour le web et le mobile.
- Moteur de règles : calcul de la fiche d'un personnage (caractéristiques, maîtrise, sauvegardes, compétences et expertise, CA, PV, emplacements de sorts, poids porté), d'après les données du SRD 5.2.
- Campagnes : créer une campagne dont on devient le MJ, inviter des joueurs avec un code ou un lien valable 7 jours, rejoindre une campagne, voir ses membres. Seuls les membres voient une campagne, et seul le MJ peut la modifier ou gérer les invitations.
- Cartes côté serveur : le MJ crée des cartes à grille carrée ou hexagonale avec leurs calques fond, décor, pions et MJ, y place des éléments de décor et choisit les cartes montrées aux joueurs, plusieurs à la fois si le groupe se sépare. Les joueurs ne reçoivent que les cartes actives, sans le calque MJ.
- Images des cartes côté serveur : le MJ importe des images PNG, JPEG ou WebP (20 Mo et 16 384 px de côté au plus, avec leur crédit), les pose en fond de carte ou sur des éléments de décor, et les supprime. Les joueurs ne reçoivent que les images montrées sur une carte active. Les formes dessinées ont un style (contour, remplissage, épaisseur, opacité) et les éléments un ordre d'empilement.

### Modifié

- Le site s'appelle Discombobulate : titre des onglets (suivi du nom de la page), en-têtes et page de connexion, où « DnDiscombobulate » s'affiche en grand et se lit « Do Not Discombobulate » aux lecteurs d'écran. Un pied de page sur chaque page précise que le projet n'est ni approuvé ni sponsorisé par Wizards of the Coast.

### Corrigé

- Un visiteur qui crée son compte depuis la page de connexion revient sur la page qu'il avait demandée.

## [0.1.0] - 2026-12-01

Milestone M1 · Fondations ([revue](docs/projet/revues/m1-fondations.md)).

### Ajouté

- Journaux structurés du serveur (niveaux réglables, lisibles en développement, JSON en production) et format unique des erreurs de l'API : code, message pour les développeurs, identifiant de requête et erreurs par champ.
- Données de règles du SRD 5.2 dans la base : 9 espèces, 12 classes et leurs sous-classes, 4 historiques, 17 dons, 339 sorts, 963 objets, 331 monstres et les 15 états, importés depuis Open5e et mis à jour à chaque déploiement.
- Documentation de cadrage, backlog et fichiers de base du dépôt.
- Comptes utilisateurs côté serveur : inscription, connexion, déconnexion et sessions de 7 jours (cookie pour le web, jeton porteur pour le mobile).
- Application Android (Kotlin Multiplatform, Jetpack Compose) : état du serveur et connexion avec un compte existant.
- Produit en ligne : production sur https://159.173.138.75 (suit `main`) et préproduction sur https://159.173.138.75:8443 (suit `dev`), mises à jour automatiquement après chaque merge.
- Pages web de connexion et d'inscription aux couleurs de la charte Discombobulate, avec erreurs annoncées aux lecteurs d'écran, et page d'accueil provisoire avec déconnexion.

[Non publié]: https://github.com/epiquest-dnd/EpiQuest-DnDiscombobulate/compare/v0.1.0...dev
[0.1.0]: https://github.com/epiquest-dnd/EpiQuest-DnDiscombobulate/releases/tag/v0.1.0
