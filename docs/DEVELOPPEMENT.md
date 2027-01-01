# Développer et héberger Genshin Tracker

## Organisation du dépôt

| Chemin | Contenu |
| --- | --- |
| `web/` | Site Next.js et React, API Node.js, stockage SQLite et tests web. |
| `InventoryKamera-FR/` | Scanner C# / WinForms basé sur Inventory Kamera, adapté au français. |
| `scripts/` | Préparation des données, modèles OCR et paquets de distribution. |
| `tests/` | Tests C# du scanner et contrôles Python du référentiel. |
| `licenses/` | Licences et notices des composants tiers. |
| `docs/` | Guide du scanner, développement et notes historiques. |
| `reports/` et `research_notes/` | Cadrage et recherches techniques conservés comme sources de travail. |

Le [README du projet](../README.md) décrit les fonctions utilisateur. La [provenance](../UPSTREAM.md) et les fichiers `SOURCES.md` documentent les versions des référentiels et du moteur.

## Lancer le site en développement

Prérequis : **Node.js 24+** et npm.

```sh
git clone https://github.com/Ashuraz91z/Genshin-Tracker.git
cd Genshin-Tracker/web
npm ci
npm run dev
```

Le serveur écoute sur **http://127.0.0.1:8788**. Aucun compte ni inventaire de démonstration n’est préchargé. Vous pouvez importer un fichier d’inventaire en mode visiteur ou créer un compte local.

## Vérifier le site

Depuis `web/` :

```sh
npm run build
npm test
npm run test:engine
```

Le build prépare la sortie Next.js autonome et ses ressources. Les tests HTTP lancent un serveur de production avec une base temporaire. Les tests du moteur exécutent le WebAssembly gcsim sur un inventaire de test, sans accès à Genshin.

## Héberger une instance

```sh
cd web
npm ci
npm run build
npm start
```

`npm start` écoute sur le port **3000** par défaut (`PORT` permet de le changer). Placez le serveur derrière un reverse proxy HTTPS pour un accès distant. Le [guide d’exploitation](../web/README.md) décrit aussi Docker/Caddy et les migrations de stockage.

| Variable serveur | Rôle |
| --- | --- |
| `PUBLIC_URL` | Origine HTTPS exacte de l’instance ; nécessaire pour l’accès distant et le contrôle des origines. |
| `DATABASE_PATH` | Chemin vers la base SQLite persistante, hors du dossier de build. |
| `DOWNLOAD_PATH` | Chemin du ZIP Kamera FR servi au téléchargement, si vous proposez le compagnon. |
| `PORT` | Port du serveur autonome ; 3000 par défaut. |
| `HOST` / `HOSTNAME` | Interface d’écoute du serveur. |
| `ADMIN_EMAILS` | Adresses e-mail (séparées par des virgules) des comptes administrateurs. L’adresse doit être confirmée ; le panel est sur `/admin`. Il demande aussi un code de double authentification (TOTP), activé à la première visite et redemandé toutes les 12 h. Téléphone perdu : sur le serveur, `sqlite3 tracker.sqlite "UPDATE users SET totp_secret=NULL,totp_pending=NULL WHERE email='…'"`, puis réactiver. |
| `MARKETING_EMAILS` | Adresses e-mail (confirmées, séparées par des virgules) de l’équipe marketing : accès à `/market` seulement (liens suivis `/go/…`, clics, comptes créés), avec la même double authentification. Les admins y ont accès aussi. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Identifiant OAuth Google (type « Application Web ») pour les stats YouTube de `/market`. URI de redirection : `https://<domaine>/api/market/youtube/callback`. API à activer : YouTube Data API v3 et YouTube Analytics API. Accès en lecture seule ; le jeton est chiffré en base avec une clé tirée du secret (changer le secret oblige à reconnecter la chaîne). |
| `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | App Meta (produit « API Instagram avec connexion Instagram ») pour les stats Instagram de `/market`. URL de redirection : `https://<domaine>/api/market/instagram/callback`. Compte Instagram professionnel ou créateur requis. Jeton de 60 jours chiffré en base, renouvelé chaque semaine par le serveur. |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | App X (OAuth 2.0, client confidentiel, type « Web App ») pour les stats X de `/market`. URL de rappel : `https://<domaine>/api/market/x/callback`. Lecture seule (`tweet.read users.read offline.access`). API payante à l’usage : lecture limitée au profil et aux 10 derniers posts, au plus toutes les 12 h. |
| `SUPPORT_EMAIL` | Boîte qui reçoit les demandes de la page `/aide` ; `contact@genshin-tracker.com` par défaut. |

### Accès d’une IA à l’administration (MCP)

`POST /api/mcp` est un serveur MCP en lecture seule : résumé, SEO, utilisateurs, problèmes, activité, support. Dans `/admin` → **Accès et journal**, créez une clé (90 jours, 5 au maximum) et collez la commande affichée dans le terminal. Seule l’empreinte de la clé est en base ; son propriétaire doit rester administrateur. Les e-mails sont masqués ; ni adresse IP, ni message de support ne sont transmis. N’y ajoutez pas d’outil qui écrit : les actions restent dans le panel, derrière la double authentification.

### Search Console dans `/admin`

Avec le même `GOOGLE_CLIENT_ID` que YouTube : activer « Google Search Console API » dans Google Cloud et ajouter l’URI de redirection `https://<domaine>/api/market/search/callback`, puis **Trafic et SEO → Connecter Search Console**.

Le volume SQLite contient les comptes, sessions, appareils associés et inventaires. Gardez le même `DATABASE_PATH` lors d’une mise à jour et effectuez une sauvegarde cohérente. **Ne supprimez pas la base ou le volume Docker pour déployer une nouvelle version.** N’ajoutez ni base utilisateur, ni export privé, ni `.env`, ni secret au dépôt.

## Construire le scanner Windows

Prérequis : **.NET SDK 8+**, **Python 3.9+** et un accès réseau pour les dépendances et modèles OCR. La cible de l’application reste .NET Framework 4.7.2.

Depuis la racine du dépôt :

```sh
bash scripts/build_windows.sh
```

Ce script récupère les modèles OCR figés et vérifie leurs empreintes, compile le compagnon, exécute les contrôles C#/Python, puis prépare le ZIP dans `dist/`. `DOTNET` et `PYTHON` permettent de choisir les exécutables. Une compilation depuis macOS ne valide pas WinForms, DPAPI ou la navigation réelle dans le jeu sur Windows.

Pour régénérer les données à partir d’un checkout de genshin-db :

```sh
python3 scripts/prepare_french_data.py /chemin/vers/genshin-db
python3 scripts/prepare_web_assets.py /chemin/vers/genshin-db
```

## Kamera debug : relire le rapport d'un utilisateur

Version interne, compilée avec `-p:Relecture=true` ; la version publique ne contient pas ce code. Le workflow [Kamera debug](../.github/workflows/kamera-debug.yml) la range dans la release brouillon `kamera-debug`, visible des seuls collaborateurs : **ne publiez pas ce brouillon**.

Sous Windows, extraire `Kamera-debug.zip`, puis glisser le ZIP ou le dossier d'un rapport sur `InventoryKamera.FR.exe`. Sans fenêtre : `InventoryKamera.FR.exe --relire <rapport>`. Kamera relit les cartes d'armes et d'artéfacts, les quantités de matériaux et les noms de personnages ratés, puis écrit à côté du rapport un dossier `…-relecture-<date>` avec `rapport.html` (différences avec la lecture d'origine) et `relecture-GOOD.json`. Le niveau, les aptitudes et les constellations des personnages ne peuvent pas être relus : leurs captures ne sont pas dans le rapport. Ces dossiers contiennent des données d'utilisateurs : ne les ajoutez pas au dépôt.

## Préparer les distributions

Le workflow [Build and release Windows app](../.github/workflows/release.yml) construit et teste le site, vérifie le moteur, puis compile et emballe le scanner et le serveur. Chaque push sur `main` produit une **release brouillon** (visible seulement par les collaborateurs du dépôt) pour la version de `web/package.json` ; les push suivants remplacent les fichiers de ce brouillon. Une version devient publique seulement quand on publie le brouillon après un essai réel sous Windows :

```bash
gh release edit vX.Y.Z --draft=false --latest
```

Une release déjà publique n’est jamais modifiée : changez la version dans `web/package.json` pour un nouveau cycle de test.

- Le paquet Windows inclut son guide utilisateur, les modèles, DLL et notices.
- Le paquet serveur inclut les sources web et le ZIP du compagnon attendu par `DOWNLOAD_PATH`.
- Les numéros de version du site et du scanner sont indépendants.
- `dist/`, les sorties de build, données locales et dépendances ne sont pas versionnés.

Avant une contribution, lancez les vérifications concernées, décrivez le changement et les limites de validation. Pour un changement du scanner, distinguez les tests automatisés d’un essai réel sur le jeu. Préservez les notices [AGPL du site](../LICENSE) et [MIT du scanner](../InventoryKamera-FR/LICENSE).
