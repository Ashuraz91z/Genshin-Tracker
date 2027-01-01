# Journal des changements

Format libre, du plus récent au plus ancien. Le détail des versions antérieures est dans [docs/HISTORIQUE.md](docs/HISTORIQUE.md).

## Site (01/01/2027)

- Discord : lien vers le serveur dans Aide et contact, et dans le pied de page de tout le site et dans l'e-mail d'aide envoyé après un scan plein d'erreurs.
- Page Équipes : l'éditeur passe en haut de la page. On compose l'équipe en choisissant les portraits (recherche par nom ou élément), le nom est facultatif, et les réglages de simulation sont repliés.
- Plan de farm : on peut cibler une équipe, comme un personnage. Le plan montre alors tout ce qui est utile à ses membres. Le bouton « Farmer pour cette équipe » de la page Équipes y mène.

## Kamera 1.0.9 · site 1.0.9 (01/01/2027)

- Kamera : le rang de raffinement 1 des armes est lu à l'intérieur du badge, en chiffres seulement. Chez certains joueurs, toutes les armes de rang 1 étaient exclues.
- Kamera : un Manekin ou une Manekina au nom proche de celui du Voyageur (« Lumineh » et « Lumine ») n'est plus pris pour lui, ce qui arrêtait la lecture des personnages sans erreur.
- Kamera : « Nom de Manekin ou Manekina » accepte les deux noms, séparés par une virgule.
- Kamera : noms en « q » lus avec un « g » (Xingqiu, Qiqi) reconnus, et lettre parasite avant le « + » d'une sous-statistique ignorée.
- Kamera : sous-statistiques illisibles relues en deux fois plus grand avant d'exclure l'artéfact.
- Kamera : quantités de matériaux contrôlées par la forme des chiffres. Un « 1 » pouvait être perdu ou ajouté sans erreur (« 11 » lu 1, « 171 » lu 11), et le nombre de lectures concordantes était parfois enregistré à la place de la quantité.
- Kamera : lien Discord dans le menu, sous « Signaler un bug ».
- Kamera : une erreur ne bloque plus la suite du scan. Un personnage pris pour un autre n'arrête plus le parcours, un personnage sans constellation est passé même si son nom est mal lu, et un inventaire ou un écran de personnages qui ne s'ouvre pas est rouvert jusqu'à trois fois.
- Kamera : les matériaux de développement ne sont plus sautés après un Manekin ou une Manekina (sans constellation ni aptitude, la touche Échap fermait l'écran et décalait la suite).

## Kamera 1.0.8 · site 1.0.8 (01/01/2027)

- Kamera : les artéfacts fabriqués avec un élixir sanctifiant sont lus (un bandeau violet décale leur fiche). Un niveau illisible est maintenant signalé, au lieu d'écarter la pièce sans rien dire (armes et artéfacts).
- Kamera : un « 1 » perdu au début d'une sous-statistique est rétabli quand la valeur lue est impossible (5★ et 4★) ; si elle reste impossible, la pièce est signalée et exclue.
- Kamera : le verrou des armes est lu au bon endroit ; toutes étaient notées déverrouillées.
- Kamera : nouveau réglage « Nom de Manekin ou Manekina » (Options > Noms personnalisés). Le personnage est passé sans erreur ; il n'est pas importé, et son équipement est importé sans porteur.
- Kamera : un nom de personnage lisible mais inconnu est signalé après une vingtaine d'essais au lieu de 75, avec le réglage à vérifier.
- Kamera : « Signaler un bug » joint aussi les journaux des sessions précédentes (20 gardés au lieu de 4) et les noms personnalisés réglés, masqués s'ils sont identiques au pseudo.

## Kamera 1.0.7 · site 1.0.7 (31/12/2026)

- Kamera : nouvelle page « Tutos vidéo » dans le menu, avec deux vidéos YouTube (utiliser Kamera, envoyer un bon rapport de bug), ouvertes dans le navigateur.

## Kamera 1.0.6 · site 1.0.6 (30/12/2026)

- Kamera : le rapport de « Signaler un bug » contient aussi les photos encore présentes dans le dossier `logging` (dernier scan et lectures ratées), sans l'écran du profil, 5 Go au maximum. Avant, il ne contenait que les journaux. La fenêtre reste utilisable pendant la préparation.

## Kamera 1.0.5 · site 1.0.5 (30/12/2026)

- Kamera : « Signaler un bug » ouvre le formulaire d'aide du site au lieu de GitHub, avec la version déjà remplie.
- Site : un fichier ZIP peut être joint au formulaire « Aide et contact » : 10 Mo maximum sans compte, 5 Go avec un compte (envoi par morceaux, avec reprise ; trois gros envois par semaine, 25 Go au total avec les scans de diagnostic). Il se télécharge depuis la demande dans l'admin et s'efface après 30 jours ou avec le compte. Page Confidentialité mise à jour.

## Site (30/12/2026, e-mails)

- Admin : nouvelle rubrique « E-mails » avec chaque message envoyé par le site (destinataire, texte, envoyé ou en échec), gardé 90 jours. Les liens de confirmation et de mot de passe y sont masqués. Page Confidentialité mise à jour.
- E-mails du site aux couleurs actuelles (fond clair, carte blanche, étoile, bouton indigo). E-mail d'aide après un scan en erreur : chiffres en grand, cinq étapes numérotées, réponses dirigées vers contact@genshin-tracker.com.

## Kamera 1.0.4 · site 1.0.4 (30/12/2026)

### Kamera
- Après un scan avec beaucoup d'erreurs, le joueur peut accepter d'en refaire un et de l'envoyer au support : toutes les images lues et les journaux, 5 Go au maximum, sans l'écran du profil. L'envoi se fait en arrière-plan, peut être annulé et reprend là où il s'était arrêté.
- Correction de la 1.0.3 : les textes d'explication ne s'affichent plus dans de grands cadres qui débordent.
- Fenêtre « Nouveautés », affichée une fois après chaque mise à jour et depuis le numéro de version en bas du menu. Elle indique aussi si une version plus récente existe et ce qu'elle apporte.

### Site
- Admin, rubrique « Scans » : liste des captures envoyées, à télécharger ou à supprimer. Elles sont effacées après 30 jours ; 25 Go au maximum au total et trois envois par joueur et par semaine.
- Page de confidentialité : scan de diagnostic (contenu, usage, durée).

## Kamera 1.0.3 · site 1.0.3 (30/12/2026)

### Kamera
- Fin de scan avec beaucoup d'erreurs : une fenêtre rappelle les réglages à vérifier (résolution, HDR, langue du jeu, fenêtre au premier plan, vitesse).
- Mise à jour en un clic : Kamera télécharge la nouvelle version, contrôle son empreinte SHA-256, remplace ses fichiers et se rouvre. Réglages, exports et journaux sont conservés ; en cas d'échec, l'ancienne version est remise en place.
- Le rapport de scan indique la résolution du jeu et la version de Kamera.

### Site
- E-mail d'aide au joueur après un scan avec beaucoup d'erreurs : adresse confirmée seulement, une fois par mois au maximum.
- Admin : toutes les sortes d'erreurs d'un scan sont comptées (avant, seules les 500 premières erreurs étaient gardées), avec la version de Kamera, la résolution et la langue du jeu.

## Site (30/12/2026)

- Admin : nouvelle rubrique « Scans » avec le résultat de chaque relevé (réussi, à vérifier, échec), les erreurs regroupées et la dernière étape avant un arrêt ; le résultat du dernier scan est affiché sur chaque compte.
- Admin : une couleur par rubrique (menu, titres, chiffres, graphiques, étiquettes), en clair et en sombre.

## Kamera 1.0.2 · site 1.0.2 (30/12/2026)

### Kamera et site
- Genshin 7.3 : Anastasya et Danica, 3 armes (Aube d'argent, Torrents de printemps, Croc-de-lion flamboyant), 2 sets d'artéfacts (Séjour empyréen, Avènement historique) et 6 matériaux, avec leurs noms français et anglais.

### Site
- Coûts, donjons et illustrations de ces nouveautés ; nouveau donjon « Brèche de l'hiver » dans le plan de farm.
- Bannière en cours (7.3, phase 1) dans la prévision de vœux.

## Kamera 1.0.1 · site 1.0.1 (28/12/2026)

### Kamera
- Personnage manquant corrigé : la pointe de l'emblème de Skirk était lue comme un « + » devant « Cryo / Skirk », et le personnage était abandonné.
- Équipement : « Équipé par … » reste lu quand le portrait déborde sur le texte ; un propriétaire illisible sur une arme est signalé.
- Les armes écartées par le filtre de rareté ou de niveau ne comptent plus comme des erreurs de lecture ; elles sont listées dans les étapes du scan.
- Artéfacts : « ATQ+12 » lu « atqh2 » est réparé.
- Noms avec « œ » (« Œil de la perception », « Cœur de cendre »…) : reconnus même quand la lecture donne « CEil », « OEil » ou « Gil ».
- Bandeau de fin de scan : il liste de nouveau tous les problèmes, même après un premier scan dans la même session.

## Kamera 1.0.0 · site 1.0.0 (27/11/2026)

### Kamera
- **Guide de démarrage** (français et anglais) : réglages de Genshin, de Kamera, compte, premier scan, avec une vidéo de démonstration, puis une **visite guidée** de l'écran Scan et des Options (zones assombries).
- **Profil et monnaies en direct** pendant le scan : pseudo, UID, moras, primogemmes, pierres de la destinée et de la fatalité, astéries et astrions libres.
- **Bandeau de fin de scan** : résumé, et liste des pièces à vérifier (artéfact, arme, matériau, personnage).
- **Signaler un bug** : prépare un rapport (version, réglages, journaux masquant pseudo, UID et noms du PC) et ouvre le formulaire GitHub.
- **Mise à jour** : Kamera indique quand une version plus récente est publiée (rien n'est installé automatiquement).
- **Se déconnecter** depuis « Mon compte ».
- Lecture des artéfacts fiabilisée : chiffres « 1 » lus comme des lettres, marqueur « (À activer) » tronqué, stat principale coupée (DÉF, PV), artéfacts 3★.
- Lecture des personnages : noms contenant un « q » (Xingqiu, Keqing), Voyageur conservé tel que lu (constellation et aptitudes).
- Lecture des quantités de matériaux : relecture de secours quand la première lecture est vide.
- Message clair pour les écrans ultra-larges (21:9).
- Les captures ne sont plus gardées par défaut ; seule la dernière archive est conservée.

### Site
- Aucune évolution fonctionnelle dans cette version (numéro aligné avec la release).
