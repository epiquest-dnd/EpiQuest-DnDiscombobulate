# Dessiner une carte

> Pour le maître du jeu. Les murs, les portes et les pions arriveront dans une prochaine version.

## Créer la carte

1. Ouvrez votre campagne, puis choisissez **Create a map**.
2. Donnez-lui un nom, choisissez une grille **Square** (cases carrées) ou **Hex** (hexagones), puis sa largeur et sa hauteur en cases.
3. **Cell size (pixels)** est la taille d'une case sur votre image de fond. Si vous ne la connaissez pas, gardez la valeur proposée : vous pourrez caler la grille plus tard.
4. Choisissez **Create map** : l'éditeur s'ouvre.

## Ajouter une image de fond

Dans le cadre **Background image**, sous la carte :

1. Choisissez un fichier PNG, JPEG ou WebP (20 Mo au plus) dans **New image**.
2. Indiquez dans **Credit** qui a créé l'image, par exemple « Dessinée par le groupe » ou le nom de l'artiste et la licence. Utilisez uniquement des images libres ou créées par vous : le crédit est affiché avec la carte.
3. Choisissez **Import**. L'image devient le fond de la carte.

La liste **Image** permet de reprendre une image déjà importée dans la campagne, ou de retirer le fond (**No image**).

## Caler la grille sur l'image

Si les cases de l'image ne tombent pas sur la grille :

1. Comptez un certain nombre de cases sur l'image, par exemple 10, et mesurez leur longueur en pixels dans un logiciel d'image.
2. Saisissez ces deux valeurs dans **Number of cells** et **Length on the image (px)**, puis choisissez **Apply**. La carte se redessine aussitôt.
3. Décalez ensuite l'image avec les boutons **Left**, **Right**, **Up** et **Down**. **Step (cells)** règle la longueur d'un décalage : 0,1 case par défaut.

## Dessiner le décor

La barre d'outils au-dessus de la carte contient les outils, les calques, l'historique et les actions sur l'élément sélectionné. Chaque outil a aussi une touche, indiquée à côté de son nom.

| Outil | Touche | Utilisation |
|---|---|---|
| **Select** | V | Cliquez sur un élément pour le sélectionner, puis faites-le glisser ou déplacez-le avec les flèches du clavier |
| **Rectangle** | R | Faites glisser d'un coin à l'autre |
| **Shape** | P | Cliquez pour poser chaque point. Fermez la forme avec Entrée ou en cliquant sur le premier point |
| **Pan** | H | Faites glisser pour déplacer la vue |

- Les coins s'aimantent sur la grille. Maintenez **Maj** pour dessiner ou déplacer librement.
- Pendant une forme, **Retour arrière** ou le clic droit retire le dernier point, **Échap** annule la forme.
- Le cadre **Style** règle le contour, son épaisseur, le remplissage et l'opacité. Sans sélection, il s'applique aux prochains dessins. Avec une sélection, il modifie l'élément sélectionné.

## Les calques

Choisissez le calque de travail dans la barre d'outils :

- **Background** : le sol, les grandes zones ;
- **Decor** : le mobilier, les obstacles ;
- **Game master only** : vos repères, que les joueurs ne voient jamais. Ils s'affichent en transparence dans l'éditeur.

Vous ne sélectionnez que les éléments du calque de travail.

## Ordre, suppression et annulation

- **Send backward** et **Bring forward** (touches **[** et **]**) font passer l'élément sélectionné derrière ou devant ses voisins du même calque.
- **Delete** (touche **Suppr**) supprime l'élément sélectionné.
- **Undo** et **Redo** (**Ctrl+Z** et **Ctrl+Y**) annulent et rétablissent vos dernières actions, jusqu'à 100. L'historique repart à zéro quand vous quittez la page.

Chaque modification est enregistrée tout de suite : il n'y a pas de bouton pour sauvegarder.

## Sans souris ni écran

Sous la carte, **Map contents** décrit en texte le fond, son crédit et chaque élément, calque par calque. Un lecteur d'écran y lit tout ce que montre la carte.

Au clavier, placez le focus sur la carte avec Tab :

- les flèches déplacent la vue, ou l'élément sélectionné s'il y en a un ;
- **+** et **−** zooment, **0** recadre la carte ;
- les touches des outils et des actions ci-dessus fonctionnent aussi.
