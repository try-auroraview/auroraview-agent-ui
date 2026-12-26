set windows-shell := ["cmd.exe", "/d", "/c"]

default:
    @vx just --list

install:
    vx npm ci --ignore-scripts

build:
    vx node node_modules/typescript/bin/tsc -p tsconfig.json

test: build
    vx node --test tests/*.test.mjs

registry:
    vx node node_modules/shadcn/dist/index.js build registry.json --output dist/registry

demo:
    vx node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4178 --strictPort

pack: build
    vx npm pack --ignore-scripts

pack-check: build
    vx node scripts/check-package.mjs

check: test registry
    vx node node_modules/typescript/bin/tsc -p tsconfig.demo.json
    vx node scripts/check-docs.mjs
    vx node scripts/check-boundaries.mjs
    vx npm pack --ignore-scripts --dry-run

audit:
    vx npm audit --omit=dev --audit-level=high

audit-media-preview:
    vx node scripts/media-preview-audit.mjs

ui-audit: build
    vx node scripts/ui-visual-audit.mjs
