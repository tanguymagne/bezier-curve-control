#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

# esbuild does not check types: tsc does it, without writing any file
tsc --noEmit --target ES2022 --module ES2022 src/scripts/*.ts
npx esbuild src/scripts/main.ts --bundle --outfile=src/bundle.js --format=iife

echo "✅ Success on Build"
