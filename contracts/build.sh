#!/bin/sh
# Builds every contract, or those of some apps, keeps the results here, and regenerates the bindings.
# Usage: npm run contracts [-- <app>...]
# What a full build writes is in built.sh.
# Needs Rust, and the `stellar` and `thruput` command-line tools. For the same bytes: Rust 1.99.1, `stellar` 30.0.1, and a Mac with an Apple chip.
set -eu
# With it, cd prints the folder too.
unset CDPATH
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH"
# Why a tool that is there doesn't start.
stuck() {
  at=$(command -v "$1") || {
    case $1 in */*) at=$1 ;; *) at=$(IFS=:; for dir in $PATH; do [ ! -f "$dir/$1" ] || { echo "$dir/$1"; break; }; done) ;; esac
    [ ! -f "$at" ] || echo "$at doesn't start: it isn't allowed to run. chmod +x changes that"
    return 0
  }
  why=$("$1" --version 2>&1) || {
    why=${why:-it ended with $?}
    # The shell's words for that are that the tool itself isn't there.
    case $why in *"$1: not found" | *"$1: No such file or directory" | *"required file not found") why="its loader or a library is missing" ;; *"$1: Permission denied") why="it isn't allowed to run. chmod +x changes that" ;; esac
    echo "$at doesn't start: $why"
  }
}
# FLYBY_ENGINE is a folder with the engine to take before any other. Only its thruput: a stellar beside it may be an old one.
thruput=thruput
if [ -n "${FLYBY_ENGINE:-}" ]; then thruput=$(cd "$FLYBY_ENGINE" 2>/dev/null && pwd)/thruput || :; fi
version=0.49.1
"$thruput" --version 2>/dev/null | grep -qF " $version " || {
  why=$(stuck "$thruput")
  # `npm run contracts` has looked in more places, and said so already.
  [ -z "$why" ] || [ -n "${FLYBY_ENGINE_SAID:-}" ] || echo "$why" >&2
  if [ -n "${FLYBY_ENGINE:-}" ]; then
    [ -n "$why" ] || echo "FLYBY_ENGINE names $FLYBY_ENGINE, which has no thruput $version. Name another folder, or none." >&2
    exit 1
  fi
  echo "This needs version $version of the session engine: npm run setup" >&2
  exit 1
}

if [ $# -gt 0 ]; then
  for app; do [ -d "apps/$app/contract" ] || { echo "apps/$app has no contract" >&2; exit 1; }; done
  engine="" apps=$* stellar=""
else
  engine=""
  apps=$(cd apps && ls -d */contract | cut -d/ -f1)
  stellar=""
fi
for app in $apps; do
  if [ -d "apps/$app/stellar" ]; then stellar="$stellar $app"; fi
done

if [ -n "$stellar" ]; then
  major=$(stellar --version 2>/dev/null | sed -n '1s/^stellar \([0-9]*\).*/\1/p')
  [ "${major:-0}" -ge 30 ] || {
    why=$(stuck stellar)
    if [ -n "$why" ]; then
      printf '%s\nIf that is libdbus, on Ubuntu or Debian: sudo apt install libdbus-1-3\n' "$why" >&2
      exit 1
    fi
    echo "The stellar command-line tool has to be version 30 or newer, and this one is ${major:-missing}${major:+, at $(command -v stellar)}. This puts a new one into the folder where we look first, beside any other: curl -fsSL https://github.com/stellar/stellar-cli/raw/main/install.sh | sh -s -- --dir=\"$PWD/.tools/bin\"" >&2
    exit 1
  }
fi
mkdir -p contracts/engine contracts/stellar

# Where cargo builds: a folder in each of the two, unless CARGO_TARGET_DIR or a setting of cargo's names another.
target() {
  facts=$(cd "$1" && cargo metadata --no-deps --format-version 1) || return
  printf '%s\n' "$facts" | sed 's/.*"target_directory":"\([^"]*\)".*/\1/'
}
on_engine=$(target engine)
if [ -n "$stellar" ]; then on_stellar=$(target stellar); fi

if [ $# -gt 0 ]; then
  for name in $stellar; do (cd stellar && stellar contract build --package "flyby-$name"); done
elif [ -n "$stellar" ]; then
  (cd stellar && stellar contract build)
fi
for name in $engine; do
  (cd engine && "$thruput" build --package "flyby-$name" --bindings ts)
  cp "$on_engine/thruput/flyby_$name.rv32a" contracts/engine/
  cp "$on_engine/thruput/flyby_$name.ts" sdk/src/bindings/
done
for app in $apps; do
  # Half of the memory a contract gets holds Holdfast's dock, and most of it an arena of Outgrow's, so their stacks have less than the usual 30K.
  # Others say so in their Cargo.toml, which `npm run new` copies.
  stack=$(sed -n 's/^stack = "\(.*\)"$/--stack-size \1/p' "apps/$app/contract/Cargo.toml")
  case $app in holdfast | outgrow) stack="--stack-size 12K" ;; esac
  (cd engine && "$thruput" build --package "$app" --bindings ts $stack)
  cp "$on_engine/thruput/$app.rv32a" contracts/engine/
  cp "$on_engine/thruput/$app.ts" "apps/$app/src/"
done

# The Stellar generator writes a package; only its compiled module is kept.
tmp=contracts/tmp
trap 'rm -rf "$tmp"' EXIT
for name in $stellar; do
  cp "$on_stellar/wasm32v1-none/release/flyby_$name.wasm" contracts/stellar/
  npx --no-install stellar-js generate --overwrite --output-dir "$tmp" \
    --contract-name "$name" --wasm "contracts/stellar/flyby_$name.wasm" >/dev/null
  npx --no-install tsc --ignoreConfig --target es2024 --module nodenext --declaration \
    --skipLibCheck --outDir "apps/$name/src/bindings" "$tmp"/src/*.ts
done
npx --no-install flyby link

now=$(sh contracts/sources.sh)
if [ $# -gt 0 ]; then
  built=" apps/($(echo "$*" | tr " " "|"))/| contracts/"
  now=$(echo "$now" | grep -E "$built"; grep -vE "$built" contracts/sources.txt || true)
fi
echo "$now" | LC_ALL=C sort -k2 > contracts/sources.txt

if [ $# -gt 0 ]; then
  for app; do echo "Built $app. Next: npm run dev -w @flyby/$app"; done
else
  echo "Built. Next: npm run dev"
fi
