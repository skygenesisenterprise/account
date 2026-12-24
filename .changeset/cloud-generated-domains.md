---
"@aether-meet/server": minor
"@aether-meet/app": minor
---

Add Aether Meet Cloud generated hostnames: applications deployed on managed Cloud
receive a stable `<application>.aether-meet.app` URL. Allocation is atomic (unique
hostname index with collision suffixes), survives redeployments, is routed
through the existing Traefik file provider and provisioned over HTTPS. The
central `*.aether-meet.app` wildcard is bootstrapped through the Cloudflare API with
a scoped token, and released hostnames are kept as tombstones so a name can
never be reused by another tenant.
