#!/usr/bin/env bash
set -euo pipefail
[[ $RELEASE_TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
for file in install.sh install.ps1; do
  [[ $(grep -c '^# __AETHER_MEET_RELEASE_PIN__$' "$file") == 1 ]]
done
sed -i "s|^# __AETHER_MEET_RELEASE_PIN__\$|AETHER_MEET_VERSION=\"\${AETHER_MEET_VERSION:-$RELEASE_TAG}\"|" install.sh
sed -i "s|^# __AETHER_MEET_RELEASE_PIN__\$|if (-not \$env:AETHER_MEET_VERSION) { \$env:AETHER_MEET_VERSION = '$RELEASE_TAG' }|" install.ps1
bash -n install.sh
cp install.sh install-aether-meet.sh
chmod +x install.sh install-aether-meet.sh install.ps1
