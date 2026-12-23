#!/usr/bin/env bash
# Run from the repository root BEFORE pushing to GitHub: checks that every file/folder the Dockerfiles need exists.
missing=0
for p in package.json tsconfig.json Dockerfile Dockerfile.dashboard prisma/schema.prisma \
         src/index.ts src/commands src/services src/events src/lib \
         dashboard/package.json dashboard/tsconfig.json dashboard/next.config.mjs dashboard/tailwind.config.ts dashboard/postcss.config.js \
         dashboard/src/app dashboard/src/lib dashboard/src/components dashboard/src/middleware.ts; do
  if [ -e "$p" ]; then echo "ok       $p"; else echo "MISSING  $p"; missing=1; fi
done
[ $missing -eq 0 ] && echo "Structure looks complete." || { echo "Some paths are missing - do not deploy yet."; exit 1; }
