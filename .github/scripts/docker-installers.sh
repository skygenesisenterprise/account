#!/usr/bin/env bash
set -euo pipefail
[[ $RELEASE_TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
for file in install.sh install.ps1; do
  [[ $(grep -c '^# __ACCOUNT_RELEASE_PIN__$' "$file") == 1 ]]
done
sed -i "s|^# __ACCOUNT_RELEASE_PIN__\$|ACCOUNT_VERSION=\"\${ACCOUNT_VERSION:-$RELEASE_TAG}\"|" install.sh
sed -i "s|^# __ACCOUNT_RELEASE_PIN__\$|if (-not \$env:ACCOUNT_VERSION) { \$env:ACCOUNT_VERSION = '$RELEASE_TAG' }|" install.ps1
bash -n install.sh
cp install.sh install-account.sh
chmod +x install.sh install-account.sh install.ps1
