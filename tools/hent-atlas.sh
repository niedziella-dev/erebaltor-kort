#!/bin/sh
# Henter den offentlige atlas-JSON til web/data/atlas.json (udviklingskopi).
curl -fL -o "$(dirname "$0")/../web/data/atlas.json" https://www.erebaltor.dk/voresverden/api/atlas_hent_offentlig.php
