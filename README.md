# Maison Noire — Réservations

Prototype web responsive pour organiser les réservations du vendredi et du samedi.

## Lancement

Lancer le serveur depuis le dossier du projet :

```bash
python3 server.py
```

Puis ouvrir `http://localhost:8000`. Les réservations sont enregistrées dans `data/reservations.sqlite3` sur le serveur, et non dans le stockage/cache du navigateur. Tous les RP qui accèdent à la même instance voient les mêmes données; l’écran se synchronise automatiquement toutes les 15 secondes.

Pour héberger le site, démarrer `server.py` sur un serveur avec un disque persistant. Le chemin de la base peut être configuré avec `OSIRIS_DB_PATH`. Un hébergement de fichiers statiques seul ne suffit pas. Avant de rendre le serveur accessible sur Internet, ajouter une authentification et des sauvegardes régulières de la base.

Le plan de salle, les capacités et la carte des bouteilles sont des exemples à remplacer par les éléments réels de l’établissement. Les fichiers de plan, de prix et les captures d’inspiration n’étaient pas présents dans le dépôt.
