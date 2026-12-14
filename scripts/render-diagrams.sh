#!/usr/bin/env bash
# Render docs/sdd/diagrams/*.puml to SVG with the PlantUML Docker image (no local Java needed).
set -euo pipefail
cd "$(dirname "$0")/../docs/sdd/diagrams"
docker run --rm -v "$PWD":/data -w /data plantuml/plantuml:latest -tsvg ./*.puml
ls -1 ./*.svg
