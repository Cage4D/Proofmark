#!/usr/bin/env bash
# Publish a contract to the Stellar Registry under an unverified/ name.
# Usage: scripts/publish-registry.sh <name> <contract-id>
set -euo pipefail
name="${1:?usage: publish-registry.sh <name> <contract-id>}"
contract="${2:?usage: publish-registry.sh <name> <contract-id>}"
echo "Publishing unverified/$name -> $contract"
stellar-registry-cli publish --name "unverified/$name" --contract "$contract"
