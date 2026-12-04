# Panel 1.9.4 verification

Baseline: `2d2bed0fa45181c255fb4c9b568ed8a593ba44b3` (1.9.3). Dashboard/panel styles remain byte-identical. Topology layout algorithms, phone/fullscreen geometry, scroll positions and filters retain existing regression coverage.

- 21 Node regression scripts include actual component rendering with DOM doubles: passive status is not online; interface and observed public IPs are separate; expiry, WAN signatures, shared downstream grouping, external-text safety, opt-in, throttling, visibility/pause/closed gates and both scroll axes. Refresh keeps the selected projected Internet node.
- `internet-check.py` executes the actual Lua checker with fake curl and a deterministic clock, without network requests. Single/multi WAN, private/NAT IP, bound device/family, source mismatch, IPv6 PPP using a router-assigned global source, TLS/unsupported failure, fallback, cache timestamps, address change, four-path budget and fair retries after expiry, tunnel/invalid-device exclusion, redaction and temp cleanup are checked.
- `switch-fallback.lua` executes actual decoding/merging: missing bridge/ifIndex retains a distinct bridge port; no-VLAN dynamic MAC joins; static VLAN alone never labels client VID; Q-FDB ID 500 maps explicitly to VID 1; real ifIndex 202 wins over bridge port 7. Multiple MACs on local/remote known interfaces yield anonymous shared L2 inference, never a fabricated vendor/model.
- Existing topology/evidence/network Lua fixtures, actual normalizer and optional AP/operator tests pass. Timed-out SNMP walks retain valid rows with partial-data flags; empty failed walks remain unavailable. The worker uses nine fixed read-only subtrees and only retries the missing exact bridge mapping column. Credentials are absent from argv and public snapshots.
- IPK/APK full payload, root ownership, 0600 configuration, isolated APK upgrade from 1.9.3, config retention and uninstall are checked with scripts disabled and synthetic dependencies. These are package checks, not real router installations.

No actual OpenWrt 24/25, x86/64/ARM64, SKS7300/RG-NBS3100, AP or Internet-line field validation. No native user-theme/browser visual validation. Do not infer those from mocks.

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
for t in topology.lua topology-evidence.lua topology-networks.lua switch-fallback.lua; do lua "tests/$t" root/usr/share/tgeek-panel/ || exit 1; done
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
python3 tests/topology-optional.py /path/to/lua /path/to/dkjson.lua
python3 tests/internet-check.py /path/to/lua /path/to/dkjson.lua
python3 tests/packages.py /path/to/apk /path/to/1.9.3.apk
```

Previously published CSS/renderer fixtures remain golden references for the approved layout. Node/Python and dkjson are test tools, not runtime dependencies.
