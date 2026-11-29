set windows-shell := ["cmd.exe", "/d", "/c"]

default:
    @vx just --list

install:
    vx npm ci --ignore-scripts

build:
    vx node node_modules/typescript/bin/tsc -p tsconfig.json

registry:
    vx node node_modules/shadcn/dist/index.js build registry.json --output dist/registry

demo:
    vx node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4178 --strictPort

pack: build
    vx npm pack --ignore-scripts

check: build registry
    vx node node_modules/typescript/bin/tsc -p tsconfig.demo.json
    vx npm pack --ignore-scripts --dry-run

audit:
    vx npm audit --omit=dev --audit-level=high
