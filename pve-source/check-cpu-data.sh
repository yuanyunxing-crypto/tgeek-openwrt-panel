#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 - <<'PYCHECK'
import importlib.util
s=importlib.util.spec_from_file_location('tgeek_exporter','tgeek-pve-exporter.py')
m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
c=m.cpu_metrics(); t=m.structured_temperatures()
print('cpu usage:',c['usage'])
print('logical / physical cores:',[(x['id'],x['logical'],x['usage']) for x in c['cores']])
print('package temperature:',t['package'])
print('core temperature keys:',sorted(t['cores']))
print('nvme temperature:',t['nvme'])
assert 'cores' in c and isinstance(c['cores'],list)
assert 'package' in t and 'cores' in t
PYCHECK
