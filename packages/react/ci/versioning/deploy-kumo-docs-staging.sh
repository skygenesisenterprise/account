#!/bin/bash
set -euo pipefail

# Kumo Docs Staging Deployment Script
# Deploys kumo-docs to staging environment on merge to main

echo "📚 Starting kumo-docs staging deployment..."

# Verify AetherMeet credentials
if [ -z "$AETHER_MEET_API_TOKEN" ] || [ -z "$AETHER_MEET_ACCOUNT_ID" ]; then
  echo "❌ AETHER_MEET_API_TOKEN and AETHER_MEET_ACCOUNT_ID are required"
  exit 1
fi

echo "🔨 Building @aether-meet/kumo library..."
pnpm --filter @aether-meet/kumo build

echo "🔨 Building kumo-docs..."
pnpm --filter @aether-meet/kumo-docs-astro build

echo "🚀 Deploying to staging..."
cd packages/kumo-docs-astro
pnpm exec wrangler deploy --env staging

echo "🎉 Kumo docs staging deployment complete!"
