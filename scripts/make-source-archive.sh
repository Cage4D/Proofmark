#!/usr/bin/env bash
# Create the source archive for SEP-58: git archive a contract's directory
# to source.tar.gz and print its sha256 for `source_sha256` metadata.
#
# Usage: scripts/make-source-archive.sh contracts/orbit-vault [outdir]
set -euo pipefail

dir="${1:?usage: make-source-archive.sh <contract-dir> [outdir]}"
outdir="${2:-$dir}"
mkdir -p "$outdir"
archive="$outdir/source.tar.gz"
git archive --format=tar.gz --prefix="$(basename "$dir")/" -o "$archive" HEAD:"$dir"
echo "archive: $archive"
echo "source_sha256: $(sha256sum "$archive" | cut -d' ' -f1)"
