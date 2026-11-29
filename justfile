set windows-shell := ["cmd.exe", "/d", "/c"]

default:
    @vx just --list

install:
    vx npm ci --ignore-scripts

build:
    vx node node_modules/typescript/bin/tsc -p tsconfig.json

registry:
    vx node node_modules/shadcn/dist/index.js build registry.json --output dist/registry

pack: build
    vx npm pack --ignore-scripts

check: build registry
    vx npm pack --ignore-scripts --dry-run

audit:
    vx npm audit --omit=dev --audit-level=high
