#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

tsc --target ES2022 --module ES2022 src/scripts/*.ts
npx esbuild src/scripts/main.js --bundle --outfile=src/bundle.js --format=iife
rm -r src/scripts/*.js

echo "✅ Success on Build"
