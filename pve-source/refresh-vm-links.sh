#!/bin/bash
# Run after adding/removing/changing a VM NIC or bridge. No network restart.
set -euo pipefail
[[ $(id -u) -eq 0 ]] || { echo 'Run as root'; exit 1; }
python3 /usr/local/libexec/tgeek-pve-exporter.py --snapshot-vm-links
# Exporter caches metrics at most 5 seconds; service reload is unnecessary.
