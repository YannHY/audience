# Consignes pour les agents

Le dépôt contient le site web d’Audience (racine) et les apps natives Mac et iPad (`app/`). La documentation de référence est `app/README.md` ; ce fichier ne note que ce qui ne s’en déduit pas.

## « Le site », après une modification des apps

Quand une modification des apps natives doit être reportée « sur le site », ne modifier que la page de l’app Mac, `app.html`, et les images qu’elle seule utilise. Les autres pages, les favicons, le logo et l’image de partage ne changent pas.

Les images de `img/app/` peuvent être partagées entre plusieurs pages : `img/app/icone-mac.png`, par exemple, sert aussi à `nouveautes.html` et aux notes de mise à jour Sparkle (`mac/Audience-…-macOS.html`). Avant d’en remplacer une, vérifier avec `git grep` (y compris dans `app/scripts/`) quelles pages l’utilisent, et créer au besoin un nouveau fichier référencé par `app.html` seul.

`nouveautes.html` et les notes Sparkle sont produits par `app/scripts/release-notes.py`, lancé par `publish-update.sh`, à partir de `app/Resources/ReleaseNotes.json` : ne pas les modifier à la main, mais modifier le script puis le relancer (`release-notes.py ../mac --max-build <build> --site ../nouveautes.html`, depuis `app/`).

## Page d’aide

`aide.html` est une aide, pas une annonce marketing : des titres sobres (texte simple, sans dégradé, sans grand titre d’accroche, sans badge ni étiquette promotionnelle) et des phrases courtes et factuelles. Le style « vitrine » est réservé à la page des applications, `app.html`.

Son contenu suit le site : quand une fonction, le nom d’un bouton ou le format Markdown change, mettre à jour la rubrique concernée et la ligne « Dernière mise à jour ».

## Captures d’écran

Les captures d’iPhone et d’iPad du site sont encadrées avec le CLI Frames de MacStories (`frames`, installé dans `~/.local/bin`). Il ajoute le cadre de l’appareil : ne plus le composer à la main dans une ancienne image. Pour le Mac, le cadre reste facultatif.

- Prendre la capture à la taille native d’un simulateur que Frames reconnaît. `frames list` donne les tailles, `frames info capture.png` vérifie l’appareil détecté, et `-d "<appareil>"` impose un cadre précis.
- Encadrer avec `frames capture.png -o <dossier>`, puis convertir en WebP pour le site. En cas d’erreur, lancer `frames doctor`.
- Les captures d’un même ensemble (par exemple les variantes clair et sombre) utilisent le même cadre et la même couleur.
- Les captures `img/app/ipad-*.webp` actuelles, composées à la main, sont correctes : les garder telles quelles et n’employer Frames qu’à la prochaine capture.

## Icône des apps

`app/Resources/AppIcon.icon` (Icon Composer) est commune au Mac et à l’iPad. `app/Resources/AppIcon.md` la décrit, et `app/scripts/generate-icon.py` la régénère.

- `actool` refuse une icône de plus de **quatre groupes**. L’aperçu d’`ictool` ne le signale pas : valider toute modification en compilant les deux cibles.
- `app.html`, `nouveautes.html` et les notes Sparkle montrent l’icône dans `img/app/icone-mac.png` et `icone-mac-sombre.png` (les anciens `icone.png` et `icone-sombre.png` ne servent plus). Ce sont des rendus macOS d’`ictool` (rendus `Default` et `Dark`), redimensionnés à 432 px sur un fond transparent de 512 px. Ils sont à refaire si l’icône change.

## Publication

Suivre « Préparer une publication Mac et TestFlight » dans `app/README.md` :

- augmenter la version dans `Info.plist` **et** `Info-iPad.plist` ;
- ajouter les notes de version dans `ReleaseNotes.json` ;
- compiler avec signature Developer ID et notarisation ;
- lancer `publish-update.sh` ;
- créer l’archive iPad, puis lancer `prepare-publication.py`.

Le certificat et le profil de notarisation figurent dans le README et restent dans le trousseau du Mac : ne pas les redemander. Les scripts préparent les fichiers sans rien téléverser.

## Mise en ligne

La mise en ligne se fait en SFTP avec le CLI de Cyberduck, `duck`. Le site est dans `/home/<compte>/www/apps/audience/` sur l’hébergement OVH. Le dépôt étant public, l’hôte et l’identifiant n’y figurent pas : les demander à l’utilisateur s’ils ne sont pas connus. Le mot de passe est dans le trousseau : ne pas le demander.

- Avant chaque envoi, montrer à l’utilisateur la liste des fichiers et leur destination, puis attendre son accord.
- Utiliser des chemins absolus : `/www/…` et `~/…` ne fonctionnent pas.
- Envoyer fichier par fichier ou dossier par dossier avec `duck --upload <url distante> <fichier local> --existing overwrite`, et vérifier ensuite avec `duck -L`. Ne pas utiliser `--synchronize`.
- `duck --version` affiche « Not registered » : macOS empêche la version Homebrew de lire la clé de don. Ce n’est pas gênant.

**Pages du site.** Envoyer les fichiers de la racine du dépôt qui ont changé depuis la dernière mise en ligne (pages, scripts PHP, CSS, JS, `lib/`, `img/`), au même chemin relatif sous `www/apps/audience/`. Comparer avec `git diff` et avec les dates de `duck -L`. Ne jamais envoyer `app/`, `tests/`, `output/`, `.git/`, `.claude/`, `AGENTS.md`, les fichiers de licence ni les fichiers de secrets (`config.local.php`, `audience-secrets.php`). `audience-secrets.php` se place à la main, hors de `www/`.

**Mise à jour Mac.** Après `publish-update.sh`, envoyer depuis `app/build/travail/updates/` vers `www/apps/audience/mac/` : la nouvelle archive `Audience-<version>-<build>-macOS.zip`, les nouveaux fichiers `.delta` et les pages de notes `.html`, puis `appcast.xml` **en dernier**. Ne pas envoyer `old_updates/`. Envoyer aussi `nouveautes.html`, régénéré à la racine, et `app.html` s’il a changé.

**iPad.** La version iPad passe par App Store Connect et TestFlight, pas par le serveur : son envoi reste à la charge de l’utilisateur.

Dans le dossier iCloud, la copie `app/build/Audience.app` peut échouer à la vérification de signature à cause des attributs ajoutés par iCloud. Vérifier plutôt l’archive ZIP, décompressée hors iCloud.
