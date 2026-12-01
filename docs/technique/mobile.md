# Application mobile

> Issue #23. Décisions : [ADR-0002](adr/0002-mobile-kotlin-multiplatform.md) (Kotlin Multiplatform, cible Android, interface Jetpack Compose) et [ADR-0003](adr/0003-emplacement-moteur-de-regles.md) (aucune règle de jeu dans l'application).

## 1. Organisation

```
apps/mobile/
├── settings.gradle.kts, build.gradle.kts, gradle.properties
├── gradle/libs.versions.toml     catalogue des versions (une seule source pour tout le projet)
├── gradle/wrapper/               Gradle 9.9.3, empreinte SHA-256 vérifiée au téléchargement
├── shared/                       Kotlin Multiplatform : modèles et client d'API Ktor, sans règle de jeu
│   └── src/commonMain/kotlin/dev/epiquest/shared/
│       ├── model/Models.kt       User, Message, MobileSession, LoginInput, RegisterInput, Health
│       └── api/EpiQuestApi.kt    health, login, register, me, logout ; jeton en Bearer ; ApiException
└── androidApp/                   application Android en Jetpack Compose (Material 3)
    └── src/main/kotlin/dev/epiquest/android/
        ├── MainActivity.kt
        └── ui/                   AuthViewModel, AuthScreen, thème, traduction des codes
```

Ce projet Gradle est indépendant des espaces de travail npm : `npm test` ne le lance pas.

### Choix de structure

- **`shared` cible la JVM**, que l'application Android consomme directement. Il n'utilise aucune API propre à Android : ses tests tournent sans SDK Android, et une cible iOS (`iosArm64`…) pourra s'ajouter pour le bonus sans rien réécrire.
- **Le serveur renvoie des codes**, que l'application traduit (`ui/Messages.kt` et `res/values/strings.xml`), comme le web avec `locales/en.json` (ADR-0004).
- **Connexion** : l'application utilise les routes `POST /api/auth/mobile/login` et `/mobile/register`, qui renvoient `{ user, token, expiresAt }` sans cookie. Le jeton part ensuite dans l'en-tête `Authorization: Bearer`. Il est gardé en mémoire pour l'instant : il faudra se reconnecter après un redémarrage de l'application.
- **Versions Android** : compilation contre l'API 37.2, exigée par Compose 2026.11 ; `targetSdk` 37 ; `minSdk` 26 (Android 8).

## 2. Installer les outils

### JDK

Gradle 9.9 et Kotlin 2.4 fonctionnent avec Java 21 ou 25. Sous Fedora 44, seule la 25 est disponible :

```sh
sudo dnf install -y java-25-openjdk-devel
```

### SDK Android

Sans Android Studio, dans `~/Android/Sdk` :

1. Télécharger les outils en ligne de commande (`commandlinetools-linux-*_latest.zip`) depuis https://developer.android.com/studio#command-line-tools-only, puis les décompresser dans `~/Android/Sdk/cmdline-tools/latest`.
2. Installer la plateforme et les outils. Depuis fin 2026, `sdkmanager` est remplacé par la commande `android` ; `--no-metrics` coupe l'envoi de statistiques d'usage à Google :

   ```sh
   ~/Android/Sdk/cmdline-tools/latest/bin/android --no-metrics --sdk=$HOME/Android/Sdk \
     sdk install platforms/android-37.2 build-tools/37.0.0 platform-tools
   ```

3. Indiquer le SDK à Gradle dans `apps/mobile/local.properties` (fichier ignoré par Git) :

   ```properties
   sdk.dir=/home/<utilisateur>/Android/Sdk
   ```

Avec Android Studio, ouvrir `apps/mobile` : il installe le SDK et écrit `local.properties` tout seul.

## 3. Commandes

Depuis `apps/mobile` :

| Commande | Effet |
|---|---|
| `./gradlew :shared:jvmTest` | Tests du client d'API, avec un serveur simulé |
| `./gradlew :androidApp:testDebugUnitTest` | Tests du `ViewModel` et des écrans (Robolectric), avec `enableAccessibilityChecks()` |
| `./gradlew :androidApp:lintDebug` | Android Lint, dont ses règles d'accessibilité |
| `./gradlew :androidApp:assembleDebug` | APK de debug dans `androidApp/build/outputs/apk/debug/` |
| `./gradlew check` | Tout ce qui précède, comme la CI |

## 4. Lancer sur un émulateur

L'émulateur Android tourne mal sous WSL : on l'utilise **sous Windows**, avec Android Studio, et l'API dans WSL.

1. Démarrer la base et l'API dans WSL : `npm run db:up`, puis `npm run dev:server` (API sur le port 3000).
2. Sous Windows, dans Android Studio : *Device Manager* → créer un appareil (Pixel, image système API 36 ou 37) → le démarrer.
3. Installer l'application, au choix :
   - dans Android Studio, ouvrir `\\wsl$\<distribution>\home\<utilisateur>\repo\EpiQuest-DnDiscombobulate\apps\mobile` et lancer la configuration `androidApp` ;
   - ou glisser l'APK construit dans WSL (`androidApp/build/outputs/apk/debug/androidApp-debug.apk`) sur la fenêtre de l'émulateur.
4. Au premier lancement sur Android 17 (API 37), accepter la demande d'accès au **réseau local** (voir ci-dessous).
5. L'application affiche alors **« Server online »** si elle joint l'API, puis permet de se connecter avec un compte créé sur le web.

**Accès au réseau local (Android 17)** : une application qui cible l'API 37 ne peut plus joindre une adresse du réseau local (dont `10.0.2.2`) sans la permission `ACCESS_LOCAL_NETWORK` ; sans elle, les connexions sont abandonnées après 10 secondes, sans autre message. La permission n'est déclarée que dans la version de debug (`androidApp/src/debug/AndroidManifest.xml`) et l'application ne la demande que si l'adresse de l'API est locale (`LocalNetwork.kt`) : la version publiée visera une API publique en HTTPS.

**Diagnostiquer** : les erreurs réseau sont journalisées avec la balise `EpiQuestAuth`. Depuis WSL, avec l'`adb` d'Android Studio :

```sh
/mnt/c/Users/<utilisateur>/AppData/Local/Android/Sdk/platform-tools/adb.exe logcat -s EpiQuestAuth
```

L'émulateur joint la machine Windows à l'adresse `10.0.2.2`, et WSL transmet les ports de Windows à son propre `localhost`. L'application vise donc `http://10.0.2.2:3000/` par défaut. Pour une autre adresse (téléphone réel sur le réseau local, préproduction) :

```sh
./gradlew :androidApp:assembleDebug -Pepiquest.apiBaseUrl=https://159.173.138.75:8443/
```

Le HTTP non chiffré n'est autorisé que vers `10.0.2.2` et `localhost` (`res/xml/network_security_config.xml`) ; toute autre adresse doit être en HTTPS.

## 5. Accessibilité

Règles appliquées dès le squelette, à garder pour chaque écran :

- titres déclarés avec `Modifier.semantics { heading() }` ;
- erreurs d'un champ liées au champ (`semantics { error(...) }` et `supportingText`) ;
- messages qui apparaissent (état du serveur, erreur de connexion, accueil) dans une `liveRegion` ;
- boutons avec un nom accessible, et un `stateDescription` quand ils ont un état (bouton « Show password ») ;
- remplissage automatique des identifiants (`contentType` `Username`, `EmailAddress`, `Password`) ;
- cibles d'au moins 48 dp, textes en `sp` ; contrastes de la charte en mode sombre (or sur Navy, erreurs `#E8A496`).

Les tests d'écran activent `enableAccessibilityChecks()` : chaque action d'un test vérifie aussi la taille des cibles, les contrastes et les libellés. Les vérifications manuelles (TalkBack, texte agrandi à 200 %) suivent [accessibilite.md](accessibilite.md).

## 6. Pistes suivantes

- Garder le jeton entre deux lancements, chiffré (Android Keystore).
- Inscription depuis l'application (la route existe déjà côté serveur et dans `EpiQuestApi`).
- Polices de la charte (Inter et Lora) dans l'application.
- APK construit et publié par la CI à chaque merge (prévu en M2 par l'ADR-0002).
