# Design system web

> Issue #24. Charte graphique : [discombobulate-brand-sheet.pdf](../projet/discombobulate-brand-sheet.pdf). Composants : PrimeVue 4 (ADR-0004), figé en 4.x pour sa licence MIT.

Page de démonstration : **`/design-system`**, accessible sans connexion. Elle montre chaque jeton et chaque composant, et sert de page type aux tests d'accessibilité (`e2e/design-system.spec.ts`).

## 1. Où vivent les jetons

| Fichier | Contenu |
|---|---|
| `apps/web/src/theme.ts` | Preset PrimeVue : couleurs (clair et sombre), rayon, contour de focus, champs, boutons, messages. Génère les variables CSS `--p-…` |
| `apps/web/src/tokens.css` | Espacements, tailles de texte, interlignes, polices, rayon, taille minimale des cibles (`--eq-…`) ; coupure des animations sous `prefers-reduced-motion` |
| `apps/web/src/App.vue` | Styles de base de la page : fond, police, titres, liens, remplissage automatique |

Dans un composant, toujours utiliser ces variables, jamais une valeur en dur : `color: var(--p-text-muted-color)`, `gap: var(--eq-space-4)`. Les couleurs basculent ainsi seules entre clair et sombre.

## 2. Couleurs

Le mode sombre (Navy) est celui de la table de jeu et de toutes les pages actuelles ; il s'active avec la classe `epiquest-dark` sur `<html>` (`main.ts`). Le mode clair (Parchment) est prévu pour les fiches de personnage.

Contrastes vérifiés (WCAG 2.2 AA : 4,5 pour le texte, 3 pour les bordures et le focus) :

| Usage | Couleurs | Contraste |
|---|---|---|
| texte | `#F6EFDF` sur `#14213D` | 13,94 |
| texte secondaire | `#C4B9A2` sur `#14213D` | 8,22 |
| focus, liens | `#F2A900` sur `#14213D` | 7,95 |
| texte du bouton principal | `#14213D` sur `#F2A900` | 7,95 |
| erreurs | `#E8A496` sur `#14213D` | 7,74 |
| texte du bouton danger | `#14213D` sur `#E8A496` | 7,74 |
| bordures des champs | `#9C937F` sur `#14213D` | 5,24 |
| texte dans un champ | `#F6EFDF` sur `#0C152A` | 15,85 |
| texte (clair) | `#14213D` sur `#F6EFDF` | 13,94 |
| texte secondaire (clair) | `#5C5C5C` sur `#F6EFDF` | 5,84 |
| erreurs (clair) | `#962C17` sur `#F6EFDF` | 6,87 |
| bouton danger (clair) | `#FFFFFF` sur `#B3361C` | 6,07 |

**Écarts à la charte**, parce que ces combinaisons de la fiche ne passent pas AA :

- contour de focus **Navy** sur Parchment, l'or n'y fait que 1,75 ;
- erreurs et bouton danger en **`#E8A496`** sur Navy, Ember Red n'y fait que 2,63 ;
- jamais de texte blanc sur l'or (2,01) : le texte des boutons or est Navy.

Un état ne passe jamais par la seule couleur : une erreur a toujours une icône et un texte.

## 3. Typographie, espacements, formes

| Jeton | Valeur | Usage |
|---|---|---|
| `--eq-text-sm` | 14 px | libellés secondaires, jamais pour un paragraphe |
| `--eq-text-md` | 16 px | texte courant (minimum de la charte) |
| `--eq-text-lg` | 18 px | introduction d'une page |
| `--eq-text-xl` | 24 px | sous-titres |
| `--eq-text-2xl` | 32 px | titres de section (Lora) |
| `--eq-text-3xl` | 44 px | titre de page (Lora) |
| `--eq-space-1` à `--eq-space-8` | 4, 8, 12, 16, 24, 32, 48, 64 px | marges et écarts |
| `--eq-radius` | 12 px | champs, cartes, boutons, modales |
| `--eq-stroke` | 2 px | traits et bordures |
| `--eq-target-min` | 44 px | hauteur minimale d'un élément cliquable (WCAG 2.5.8 demande 24 px) |

Polices auto-hébergées (Fontsource, aucune requête vers un tiers) : **Inter** pour le texte, **Lora** pour les titres et le logo. **JetBrains Mono** est réservée aux notations de dés.

## 4. Composants

| Besoin | Composant | Points d'accessibilité |
|---|---|---|
| Bouton | `Button` de PrimeVue | vrai `<button>` ; variantes principale (or), secondaire (contour), texte et danger |
| Champ | `FormField` + `InputText` | label, aide et erreur reliés par `for` et `aria-describedby` ; état `aria-invalid` |
| Mot de passe | `PasswordInput` | remplace `Password` de PrimeVue, dont le bouton d'affichage était inaccessible au clavier ; vrai bouton avec `aria-pressed` |
| Erreurs d'un formulaire | `FormErrorSummary`, `FieldError` | résumé en `role="alert"` qui prend le focus, liens vers les champs, icône et texte |
| Modale | `Dialog` de PrimeVue | `role="dialog"`, `aria-modal`, focus piégé, fermeture avec Échap ; **rendre le focus au bouton d'ouverture** dans `@after-hide`, PrimeVue ne le fait pas seul |
| Onglets | `Tabs`, `TabList`, `Tab`, `TabPanels`, `TabPanel` | modèle WAI-ARIA : flèches pour passer d'un onglet à l'autre, Entrée pour l'ouvrir |
| Liste à choix | `Listbox` de PrimeVue | `aria-labelledby` vers le titre ; flèches et Entrée ; voir la correction ci-dessous |
| Liste simple | `<ul>` stylée | sémantique HTML native |
| Marque | `BrandMark`, `BrandLockup`, `HexArt`, `HexBackdrop` | SVG décoratifs : `aria-hidden="true"` et `focusable="false"` |

**Correction de `Listbox`** : PrimeVue rend la liste inaccessible au clavier (`tabindex="-1"`) et délègue le focus à deux éléments cachés (`aria-hidden="true"` mais atteignables au clavier, signalés par axe). Le pass-through global `accessiblePassThrough` (`theme.ts`, branché dans `main.ts`) rend la liste atteignable directement et retire ces deux éléments de l'ordre de tabulation, pour toutes les `Listbox` de l'application.

## 5. Mouvement

Sous `prefers-reduced-motion: reduce`, `tokens.css` ramène toutes les transitions et animations à une durée quasi nulle, y compris celles de PrimeVue (ouverture des modales). Toute nouvelle animation doit rester compréhensible sans mouvement : l'état final apparaît directement.

## 6. Ce que les tests vérifient

`e2e/design-system.spec.ts` sur la page `/design-system` :

- audit axe WCAG 2.2 AA de la page, et de la modale ouverte ;
- modale : focus piégé, Échap, focus rendu au bouton, confirmation annoncée ;
- onglets et liste au clavier ;
- animations coupées sous `prefers-reduced-motion` ;
- **zoom à 200 %** (fenêtre de 640 px) et largeur de 320 px : pas de défilement horizontal, audit axe.

## 7. Limites connues

- Le mode est choisi pour toute la page (classe sur `<html>`). Une fiche de personnage en Parchment au milieu d'une page Navy demandera un sélecteur de mode par conteneur (`darkModeSelector` du thème) : à faire avec la première page claire.
- Les composants PrimeVue non listés ici n'ont pas encore été vérifiés : les passer par la page `/design-system` et son test avant de les utiliser.
