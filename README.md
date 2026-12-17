# Mamba Forest Adventures

Vitrine en français pour le projet de Mamba Petit près de Yabassi, dans le Nkam au Cameroun. Les visuels, prix et phases représentent des projections. Le projet est au stade des études. Le site présente 18 fiches d’activités, 10 formules et un plan illustré interactif.

## Démarrer

Depuis ce dossier, utiliser Node.js 24 LTS (minimum 22.19 avec SQLite intégré). Installer les dépendances avec `npm ci`. La publication Cloudflare utilise Wrangler.

```sh
npm test
npm start
```

Ouvrir le site sur le port 3000. La variable `PORT` permet de changer de port. Le service écoute sur toutes les interfaces. En développement, `npm run dev` redémarre le serveur lors des changements de code serveur.

## Ambiance sonore

« Au fil du Nkam » est une composition stéréo originale de deux minutes. Les sons de rivière, oiseaux, singes, grenouilles, insectes et motocross sont synthétisés. Le site héberge la piste dans `assets/nkam.mp3`.

Le lecteur Web Audio joue la piste en boucle pendant la visite. La lecture démarre à 35 % si le navigateur l’autorise, sinon au premier clic, toucher ou appui sur Entrée ou Espace. Le bouton haut-parleur coupe et réactive le son. Survoler le bouton, le toucher ou y accéder au clavier pour afficher le curseur. Le navigateur conserve le volume et le choix de couper le son dans `localStorage` sous la clé `mamba-ambiance`. Un appareil en veille ou un navigateur en arrière-plan peut suspendre la lecture.

## Publier sur Cloudflare Workers

Domaine cible : **mariageanadacketvanessa2026.com**. La publication sur ce domaine y remplacera la page existante. Vérifier la répartition des usages du domaine et sauvegarder le site précédent ainsi que les valeurs DNS actuelles avant la bascule. Conserver les enregistrements de messagerie. Le sous-domaine www est indépendant.

Avant le déploiement, vérifier **mambaaventures@gmail.com** comme adresse de destination dans **Email Routing → Destination addresses**. Le titulaire de la boîte doit cliquer sur le lien reçu. Le Worker utilise l’expéditeur `demandes@mariageanadacketvanessa2026.com` sur le domaine du projet. Il doit être autorisé à envoyer avec Email Routing. Si le domaine reçoit déjà des e-mails via un autre fournisseur, ne pas remplacer les MX de ce domaine. Utiliser un sous-domaine dédié, activer le routage pour celui-ci et adapter l’expéditeur dans `cloudflare-mail.js` avant déploiement. Aucun mot de passe Gmail n’est nécessaire pour le Worker.

1. Dans Cloudflare, ouvrir **Workers & Pages → Create application → Import a repository** et choisir **Anadack/Mamba-Adventures**, branche **main**, à la racine du dépôt. Utiliser un Worker nommé `mamba-forest-adventures`.
2. Choisir Node 24, commande de construction `npm run build`, commande de déploiement `npm run deploy` pour le premier essai sur workers.dev. Cloudflare installe les dépendances depuis le fichier de verrouillage. Wrangler peut créer la base D1 `mamba-forest-demandes` liée sous le nom `DB`. Si une base est demandée, sélectionner cette base ou la créer.
3. Vérifier le formulaire sur l’adresse du Worker, la présence de la demande dans D1 et la réception du message dans Gmail. La table est créée à la première demande valide ou au premier déclenchement quotidien. Les données SQLite du serveur local restent indépendantes.
4. Pour la bascule finale, utiliser `npm run deploy:domain` comme commande de déploiement et relancer la construction. Cette commande cible uniquement le domaine principal. En mode non interactif, Wrangler peut remplacer les enregistrements Web conflictuels. Ne pas l’utiliser avant d’avoir validé la bascule. Si le domaine est déjà attaché à un autre projet Cloudflare Pages, vérifier cette association avant de le détacher.
5. Contrôler le certificat HTTPS, la page d’accueil et les formulaires après publication. Gérer les demandes depuis la console privée de **D1 → mamba-forest-demandes**. La tâche planifiée vérifie toutes les cinq minutes les envois en attente et la limite de conservation de douze mois.

Pour tester sur un poste équipé de Node 24, exécuter `npm ci`, `npm test` puis `npm run dev:cloudflare`. Les fichiers publiés sont générés dans `dist`. Ne jamais utiliser la racine du dépôt comme dossier de fichiers publics.

## Traiter les demandes

Le formulaire envoie une demande de visite, d’information, de partenariat ou d’exercice des droits via `POST /api/demandes`. Les quatre formulaires utilisent le destinataire fixe **mambaaventures@gmail.com**. La réponse contient une référence et le statut de notification. `accepted` indique que le service d’envoi a accepté le message. `pending` signale un envoi en attente. L’adresse de réponse est celle du visiteur. Aucun paiement ni blocage de place.

La demande et une entrée dans la file `envois` sont créées dans une seule transaction. Les messages en échec sont relancés avec des délais croissants. Contrôler les entrées restantes avec `SELECT reference, essais FROM envois`. Utiliser la référence pour identifier les doublons en cas de panne après acceptation. Les demandes historiques antérieures à l’installation de la file ne sont pas renvoyées. Organiser aussi la suppression des messages de la boîte Gmail et des sauvegardes dans le délai annoncé sur le site.

Avec Wrangler en mode local, les e-mails sont simulés. Utiliser des adresses fictives pour les essais. Sur l’hébergement Node alternatif, définir côté serveur seulement `SMTP_URL` (connexion SMTP chiffrée, idéalement `smtps://`) et `MAIL_FROM` (expéditeur autorisé). En leur absence les messages restent en file et le visiteur peut ouvrir son propre logiciel de messagerie. Le fichier HTML autonome prépare systématiquement un e-mail à envoyer manuellement.

Pour la version Node, sur le serveur, avec le même compte et le même répertoire de données, utiliser `npm run demandes` pour lire les demandes. La sortie JSON contient des données personnelles et doit rester privée. L’équipe doit suivre les demandes et y répondre manuellement. Aucun accès en lecture n’est publié sur le Web.

Par défaut la base est dans `data/demandes.sqlite`, hors des chemins servis. Définir `MAMBA_DATA_DIR` sur un répertoire privé et persistant avant tout déploiement. Utiliser une seule instance du service avec un volume local et des sauvegardes protégées. Le serveur purge les demandes de douze mois au démarrage puis toutes les heures. Appliquer également une politique de conservation aux sauvegardes.

## Hébergement alternatif sur Node et précautions

- Publier l’application Node avec HTTPS et stockage persistant. Un hébergement purement statique ne peut pas enregistrer les demandes.
- Vérifier les mentions légales, la politique de confidentialité et le suivi des demandes avec le responsable du projet.
- Prévoir une limitation des abus à l’entrée du service. Le limiteur intégré s’appuie sur l’adresse réseau directe, potentiellement celle du proxy.
- Revoir le périmètre, les conditions d’accès, les prix et les chiffres avec les porteurs du projet avant diffusion. Le budget retenu de 71 M FCFA comprend l’extension spa de 5 M. Les tracés et distances de pistes restent à valider.
- Activer une billetterie seulement après validation des dates, capacités, conditions de vente et du prestataire de paiement.

## Contenus

- `index.html` et `style.css` portent la présentation. `app.js` pilote les interactions et formulaires. `catalog.js` regroupe les fiches, tarifs, formules et galeries. Conserver les identifiants utilisés dans les favoris et le plan.
- `assets/photos` contient des visuels extraits des maquettes fournies et des projections générées pour ce projet. Les plans techniques viennent des documents fournis. Le dossier de synthèse est dans `assets/presentation.pdf`.
- Les polices Anton et DM Sans et les icônes Lucide sont servies localement. Leurs licences accompagnent les fichiers dans `assets`.
- Les tests utilisent une base éphémère, vérifient les ressources publiques, les restrictions de lecture, la validation et la persistance des quatre types de demandes.
