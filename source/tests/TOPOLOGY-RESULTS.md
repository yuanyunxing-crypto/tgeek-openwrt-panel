# Panel 1.9.0 verification

Baseline: main commit `4b2c5be136cfc3dd6c0f78d22d8e16d5f83fc899` (Panel 1.8.3). Only TGEEK-owned files changed. The retired Egress extension remains retired; no additional menu or native LuCI/theme/network/AP/switch changes.

Automated host checks, with simulated router/device inputs:

- 17 Node scripts: existing hardware/PVE/network/OAF/Mihomo/MosDNS rendering, current-rate selection, persistent module mounting, device filters, two-layer scroll preservation, scrolling while requests are pending, hidden/pause/collapse gates, stale expiry.
- Topology DOM doubles: null/cycle handling, text-only external data, query ancestors, peer LAN/WAN/Docker/tunnel branches, source immutability, physical PPP/bridge-to-NIC ownership without self-parent cycles, one chassis with separate VLAN roles, explicit trunk VLAN disambiguation, management IP, AP association stronger than FDB downstream, hidden unlocated/idle ports, geometry at 320/480/768/1280/1920 widths.
- Fullscreen DOM doubles: modal/fallback, Esc, focus/body overflow restoration, repeated entry and delayed close isolation, refresh/scroll retention, ResizeObserver callback refitting width and height, manual zoom preserving graph coordinate space on resize. CSS viewport/container sizing inspected; no browser layout engine was available.
- Lua 5.1 syntax and pure fixtures: local bridge/VLAN/PPPoE, non-main default routes, sysfs-backed NIC resolution, virtual NIC qualification, IPv4/IPv6 prefix fallback, private/CGNAT/invalid-IP exclusion, device hints, VLAN FDB-ID/VID and bridgePort/ifIndex distinction, ambiguous VID suppression, shared-switch dual attachments, LLDP hierarchy and FDB ambiguity/limits.
- Actual normalizer with a test-only dkjson shim: missing/failing optional reads, nulls, Docker raw secret stripping, target validation and bounded worker reads. Actual shell SNMP worker tested with a fake CLI: nine fixed subtrees, snmpwalk fallback, credential-free argv, private auth config removed. No SNMP packets sent.
- Actual optional Lua collectors tested with fake curl: external lookup off by default, only public addresses queried, 24h ownership cache, fixed Linksys/ASUS read actions, 60s authentication cache, stale AP association exclusion, raw secret/token redaction, configuration/URL/header injection rejection and temp cleanup. No vendor/RIPEstat requests or real credentials used in these tests.
- IPK archive format, conffiles, full payload equality with APK and source, root ownership, 0600 for switches.json/access-points.json/topology.json. Real apk-tools v3 isolated install from 1.8.3 → 1.9.0, synthetic 1.9.1 upgrade preserves modified three configs, then uninstall removes collector/UI and retains modified config. Dependencies synthetic and package scripts disabled; no router services executed.

Not validated: actual OpenWrt 24/25 or ARM64 installs, SKS7300-8GPY4XGS / RG-NBS3100-48GT4SFP-P-E MIB responses, Docker daemon communication, Linksys 5300 / ASUS 3.0.0.6.102 firmware-specific APIs, real browser visual rendering. No claim of complete physical cabling, manufacturer/model accuracy from hostnames, or per-connection WAN egress.

ASUS/Linksys are optional experimental capability attempts. Missing authentication/API fields/current unique association causes downgrade, not guessed Wi-Fi/Mesh links. An ASN holder is an address ownership reference, not the contracted broadband operator or actual connection exit.

Reproduce from source/:

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
lua tests/topology.lua
lua tests/topology-networks.lua
lua tests/topology-evidence.lua
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
python3 tests/topology-optional.py /path/to/lua /path/to/dkjson.lua
# Build packages; isolated package test needs root or unshare -Ur and apk-tools v3
python3 tests/packages.py /path/to/apk /path/to/1.8.3.apk
```

Runtime uses luci.jsonc and LuCI JS; Node/Python/dkjson are test-only. No credentials included in source or release fixtures.
