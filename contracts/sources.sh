#!/bin/sh
# Prints a hash of the source of the built contracts, by folder or for the folders named, and of what was built. The build keeps it in
# sources.txt, and CI compares: a contract changed without a build would ship as it was.
set -eu
cd "$(dirname "$0")/.."
# A folder without a Cargo.toml is left over from an app that is gone.
[ $# -gt 0 ] || set -- engine stellar $(ls apps/*/contract/Cargo.toml apps/*/stellar/Cargo.toml | sed 's#/Cargo.toml$##') contracts/engine contracts/stellar
for dir; do
  # Files that git tracks, or would, without the tests. Sorted by byte on every system.
  files=$(git ls-files --cached --others --exclude-standard "$dir" |
    grep -Ev '/tests?/|^(engine|stellar)/apps$|/test\.rs$|/testapp/|/test_snapshots/' | LC_ALL=C sort)
  # Not one that was deleted, which git lists until the next commit.
  echo "$(for f in $files; do [ ! -e "$f" ] || { echo "$f"; cat "$f"; }; done | git hash-object --stdin) $dir"
done | LC_ALL=C sort -k2
