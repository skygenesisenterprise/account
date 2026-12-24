# Aether Meet — Serveur et fondation backend

Ce document décrit l'architecture réelle de `packages/server` après la suppression
de l'héritage PaaS Notploy.

## 1. Responsabilités du serveur

`packages/server` fournit les primitives génériques d'une plateforme
collaborative :

- PostgreSQL avec Drizzle ORM et migrations versionnées.
- Authentification et sessions avec Better Auth.
- Utilisateurs, organisations, membres, invitations et rôles.
- RBAC multi-organisation (rôles système et rôles personnalisés).
- Clés API.
- OAuth 2.0 / OpenID Connect, SSO d'organisation, LDAP, SAML et SCIM.
- MFA, WebAuthn et clés de sécurité.
- Identité fédérée : champs `issuer` et `subject` prêts pour Aether Identity.
- Notifications événementielles génériques (canaux de notification configurables).
- Cache TTL et Redis optionnel.
- Limitation de débit.
- Journalisation Pino avec rédaction des secrets.
- Journal d'audit.
- Stockage objet compatible S3 (fournisseurs et buckets).
- Observabilité Prometheus / Grafana.
- Configuration d'instance (marque blanche, obligation SSO).
- Envoi d'emails de vérification et d'invitation.

Le serveur n'administre aucune infrastructure : pas de déploiement, pas de
serveur, pas de conteneur, pas de proxy inverse, pas de DNS, pas de certificat
ACME, pas de registre d'images, pas de sauvegarde d'application, pas de
facturation ni de suivi marketing.

## 2. Arborescence conservée

| Chemin | Rôle |
| --- | --- |
| `src/auth/` | Génération de mots de passe. |
| `src/constants/index.ts` | Produit configuré, indicateur cloud, chemins de configuration. |
| `src/db/constants.ts` | Résolution de `DATABASE_URL` ou `POSTGRES_PASSWORD_FILE`. |
| `src/db/index.ts` | Connexion Drizzle PostgreSQL. |
| `src/db/ids.ts` | Génération d'identifiants d'organisation. |
| `src/db/schema/` | Schémas Drizzle conservés. |
| `src/emails/` | Modèles d'emails React. |
| `src/lib/auth.ts` | Instance Better Auth et plugins. |
| `src/lib/auth-secret.ts` | Secret de session, échec explicite en production. |
| `src/lib/access-control.ts` | Ressources et rôles système. |
| `src/lib/logger.ts` | Logger Pino. |
| `src/lib/trusted-origins.ts` | Origines de confiance. |
| `src/lib/encryption*.ts` | Chiffrement des secrets stockés. |
| `src/lib/plugins/` | LDAP, OAuth social, WebAuthn. |
| `src/services/` | Services domaine : admin, rôles, permissions, utilisateurs, notifications, stockage objet, SSO, audit, réglages. |
| `src/services/observability/` | Métriques et diagnostics Prometheus/Grafana. |
| `src/services/proprietary/` | Audit, SSO, marque blanche. |
| `src/utils/cache/` | Cache TTL en mémoire. |
| `src/utils/redis/` | Client Redis et cache. |
| `src/utils/rate-limit.ts` | Limitation de débit. |
| `src/utils/security/redact.ts` | Rédaction des secrets. |
| `src/utils/notifications/` | Distribution des notifications. |
| `src/utils/identity/` | Identité : OAuth, LDAP, types. |
| `src/verification/` | Envoi des emails de vérification. |
| `src/index.ts` | Exports publics du paquet. |

## 3. Modèle de données

Les schémas Drizzle conservés sont dans `src/db/schema/` :

- `user.ts` : utilisateur avec `issuer` et `subject`.
- `session.ts` : session applicative.
- `account.ts` : comptes, vérification, organisations, rôles, membres,
  invitations, MFA, clés de sécurité, clés API.
- `sso.ts`, `scim.ts` : fournisseurs SSO et SCIM.
- `notification.ts` : notifications génériques et canaux.
- `object-storage.ts` : fournisseurs et buckets S3.
- `audit-log.ts` : journal d'audit.
- `web-server-settings.ts` : marque blanche et obligation SSO.

### Schéma de base

`apps/meet/drizzle/` contient un seul schéma SQL de base :

- `0000_minimal_schema.sql` (journal idx 0) :
- crée les 32 tables utilisées par l'API Aether Meet ;
- crée les 3 types énumérés (`notificationType`,
  `ObjectStorageProviderType`, `ObjectStorageCategory`) ;
- crée les index et contraintes nécessaires (organisation, membres,
  invitations, rôles, MFA/WebAuthn, SSO/SCIM, notifications, audit, stockage
  objet et réglages) ;
- ne contient plus aucune table, colonne ou type de l'héritage PaaS/Notploy.

Le schéma est généré depuis `packages/server/src/db/schema/`. La migration est
vérifiée sur une base PostgreSQL 17 vierge : 32 tables et 3 types énumérés.
L'ancien historique de migrations a été retiré ; une base créée avec cet
ancien historique doit être recréée ou marquée comme migrée avant d'appliquer
le schéma de base.

## 4. Configuration

Variables principales :

- `DATABASE_URL` ou `POSTGRES_PASSWORD_FILE` (+ `POSTGRES_*`).
- `REDIS_URL`.
- `BETTER_AUTH_SECRET` ou `BETTER_AUTH_SECRET_FILE`.
- `BETTER_AUTH_URL`, `BETTER_AUTH_TRUSTED_ORIGINS`.
- `AETHER_MEET_ENFORCE_SSO`.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`,
  `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.
- `SMTP_SERVER`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`,
  `SMTP_FROM_ADDRESS`.
- `AETHER_MEET_FLAVOR`, `AETHER_MEET_PRODUCT`, `IS_CLOUD` (affichage seulement).
- `AETHER_MEET_URL`, `NEXT_PUBLIC_API_URL`, `PORT`, `HOST`.
- `USER_ADMIN_ID`.

Aucun identifiant de base par défaut n'est accepté : sans
`DATABASE_URL` ni `POSTGRES_PASSWORD_FILE`, le serveur refuse de démarrer.
Le secret de session est obligatoire en production.

## 5. Authentification et Aether Identity

Better Auth gère les sessions, mots de passe, 2FA, WebAuthn, SSO et clés API.
Les champs `user.issuer` et `user.subject` stockent l'identité externe sans
remplacer l'identifiant local, la session, l'organisation ou les permissions.
Aether Identity est optionnel : aucune dépendance réseau obligatoire n'est
introduite. L'authentification est déléguée au fournisseur configuré ;
l'autorisation reste dans Aether Meet.

## 6. Organisations et RBAC

Toute ressource est liée à une organisation. `lib/access-control.ts` définit
les ressources `organization`, `member`, `invitation`, `team`, `ac`, `api`,
`auditLog`, `notification`, `objectStorage`. Les rôles `owner`, `admin` et
`member` sont statiques ; des rôles personnalisés sont stockés dans
`organization_role`. Toute permission inconnue est refusée. Les anciennes
permissions d'hébergement sont supprimées et ne sont pas remplacées par des
droits globaux.

## 7. API tRPC, notifications, stockage, observabilité

- tRPC expose les routeurs `organization`, `onboarding`, `user`, `notification`,
  `object-storage`, `settings`, `audit-log`, `custom-role`, `scim`, `sso`,
  `whitelabeling` dans `apps/meet/server/api/routers/`.
- Les notifications utilisent un événement générique (type, organizationId,
  payload, canal) et les canaux stockés en base.
- Le stockage objet expose fournisseurs et buckets S3, sans destination de
  déploiement ni `serverId`.
- L'observabilité expose métriques et diagnostics sans dépendance Docker/SSH.

## 8. Déploiement autonome

Le déploiement Docker garde quatre groupes :

1. `postgres` : base PostgreSQL.
2. `redis` : cache et coordination.
3. `client` : Next.js sur le port 3000, proxy `/api/*` vers l'API.
4. `api` : serveur et routeur API sur le port 4000.

L'image unique est construite depuis la racine. Le rôle est choisi au démarrage
par `AETHER_MEET_ROLE` (`api`, `client`, `migrate`) via `entrypoint.sh`.
Voir `docker-compose.yml`, `Dockerfile`, `.env.example` et le `Makefile`.

## 9. Contraintes connues

- Les pages `apps/meet/pages/meet*` sont conservées vides (0 octet) : l'interface
  Aether Meet n'est pas encore implémentée. La vérification TypeScript de Next
  échoue sur ces fichiers vides.
- Le dossier `apps/meet/drizzle` est un historique remis à plat : une seule
  migration de base, générée depuis le schéma Drizzle. Les modifications
  suivantes créent de nouvelles migrations versionnées.
