# Maison Noire — Réservations

Application de réservation responsive, déployable sur GitHub Pages et persistée dans Supabase. L’accès à l’espace RP nécessite un compte créé par l’administrateur.

## Configuration locale

1. Installer Node.js 22.12 ou supérieur.
2. Copier `.env.example` vers `.env.local` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec l’URL du projet et sa clé publishable (ou anon legacy). Ne jamais utiliser une clé `service_role` ou une autre clé secrète côté client.
3. Dans Supabase, exécuter [`supabase/schema.sql`](supabase/schema.sql) dans le SQL Editor.
4. Dans **Authentication → Providers → Email**, désactiver les inscriptions publiques. Dans **Authentication → URL Configuration**, ajouter l’URL locale et l’URL Pages aux redirect URLs.
5. Créer les comptes RP depuis **Authentication → Users** avec invitation ou mot de passe provisoire. Les mots de passe sont gérés par Supabase Auth.
6. Dans le SQL Editor, trouver les UUID des comptes puis les ajouter à l’espace de travail. Exemple :

   ```sql
   select id, email from auth.users;

   insert into public.workspace_members (workspace_id, user_id, role) values
     ('00000000-0000-4000-8000-000000000001', '<UUID_DU_PROMOTEUR>', 'admin'),
     ('00000000-0000-4000-8000-000000000001', '<UUID_DU_RP>', 'member');
   ```

   L’espace accepte au plus cinq comptes. Ajoutez jusqu’à quatre membres en plus du promoteur.
7. Lancer `npm ci`, puis `npm run dev`. Les commandes `npm run build` et `npm run preview` permettent de vérifier et prévisualiser le build.

Les profils, préférences et autres données de l’application sont isolés par utilisateur via RLS. Les réservations sont partagées uniquement avec les membres explicitement ajoutés à l’espace Maison Noire. L’interface récupère les réservations à la connexion et les synchronise toutes les 15 secondes. Le SDK conserve la session d’authentification dans le navigateur pour permettre une reconnexion persistante ; les réservations, elles, sont exclusivement stockées dans Supabase. Il n’existe plus de serveur Python.

## Variables d’environnement

| Variable | Utilisation |
| --- | --- |
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clé publishable Supabase (ou clé anon legacy), publique par conception et protégée par RLS |

Pour un développement local, les valeurs vont dans `.env.local` (ignoré par Git). Le workflow GitHub Pages utilise par défaut l’URL et la clé publishable de ce projet, et permet de les remplacer par les Actions secrets portant les mêmes noms. Il vérifie que les deux valeurs sont présentes dans le bundle avant de le déployer. Vite intègre ces valeurs publiques au bundle, où elles sont visibles par conception. Ne jamais placer de clé `service_role` dans ces variables, dans GitHub, ou dans le navigateur.

## Déploiement GitHub Pages

Le workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) construit le site avec Vite puis le déploie à chaque push sur `main`. Dans **Settings → Pages**, sélectionner **GitHub Actions** comme source. Après configuration des deux secrets et exécution réussie du workflow, ajouter l’URL affichée par Pages aux redirect URLs Supabase.

La configuration Vite utilise des chemins relatifs (`base: "./"`) pour fonctionner sous une URL de projet Pages. Aucun serveur Node permanent n’est requis.

## Sécurité et limites

- Les politiques RLS du script SQL appliquent l’isolation des profils, préférences et données privées par `auth.uid()`. Les opérations sur les réservations nécessitent une appartenance à l’espace.
- Les inscriptions publiques ne sont pas créées par le code; désactivez-les également dans le tableau de bord Supabase. Les comptes sont administrés depuis Supabase Auth.
- Le script SQL doit être exécuté par un administrateur du projet Supabase. Chaque nouvel utilisateur Auth doit ensuite être ajouté manuellement à `workspace_members`.
- Aucun fichier de base SQLite ni réservation existante à migrer n’était présent dans le dépôt. Le plan, les capacités et les prix des bouteilles restent les exemples du prototype : les fichiers de référence annoncés n’étaient pas fournis.
- Une vraie validation de connexion, de sessions, des opérations et de l’isolation nécessite d’exécuter le SQL dans le projet et de tester avec des comptes Auth membres et non-membres. Ces accès au tableau de bord ne sont pas disponibles depuis ce dépôt.
