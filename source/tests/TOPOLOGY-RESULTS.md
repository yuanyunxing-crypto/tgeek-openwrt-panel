# Panel 1.9.5 verification

Baseline: `1d89e1b4ac01c3f0773c603bf16d69cf0a52ff98` (1.9.4).

- 22 Node regressions include the reported topology shape (synthetic 16-client LAN, 3 VLANs, WAN, Docker and proxy): at a 1380×660 frame, old preview width fill is about 55%; new packing is about 98%, with five terminal columns instead of three and larger nodes. The actual frame determines packing, independent of unrelated fullscreen/browser dimensions. Height does not cap normal-desktop zoom; excess content remains scrollable.
- Desktop pixel surfaces leave normal flow. The actual component with DOM doubles preserves parent styles, viewport width and scroll through loading/zoom/refresh; fullscreen/mobile retain the previous surface flow. This is structural simulation, not proof of a particular live theme's computed sizing. Actual user-browser visual/width stability is still pending.
- Mobile/fullscreen geometry is compared exactly with the earlier published renderer fixture. Dashboard and panel source files/styles remain byte-identical to 1.9.4; no outer-page width redesign. Existing filters, PVE, OAF, hardware, refresh/pause/visibility/fullscreen/Esc tests remain.
- Internet UI tests distinguish green WAN attachment from unperformed/failed/expired HTTPS checks. Default local WAN operator remains visible without a probe and takes precedence over an observed proxy/NAT request address holder. Interface/no-route/down states stay distinct.
- `operator-db.py` verifies all six bundled data blobs and 6918 CIDRs against metadata hashes, then executes real Lua lookup and WAN enrichment without command/network access. Independent Python ipaddress checks cover IPv4/IPv6; `183.128.180.229` matches China Telecom at `183.128.0.0/11`. Private/unknown addresses, cached timestamps, multi-provider overlaps, missing metadata downgrade, PPP without a default route and link-local WAN IPv6 with an explicit delegated prefix are covered. Database data is pinned to upstream commit `8edc5ebca9343574bcd754c3ada2ee0ecfd72f0b` with MIT attribution.
- Actual WAN checker with fake HTTPS, SNMP normalizer/worker, optional AP/operator and Lua switch/evidence/network fixtures retain 1.9.4 coverage. No switch data is fabricated.
- IPK/APK complete payload/root ownership/0600 config and isolated APK upgrade from 1.9.4/config retention/uninstall checks use synthetic dependencies and scripts disabled, not real router installations.

No actual OpenWrt 24/25, x86/64/ARM64, switch/AP, Internet-line or native user-theme/browser field validation. An address-library match is a BGP classification reference, not a broadband contract or connectivity observation. The local snapshot is not automatically downloaded or updated by the router.

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
for t in topology.lua topology-evidence.lua topology-networks.lua switch-fallback.lua; do lua "tests/$t" root/usr/share/tgeek-panel/ || exit 1; done
python3 tests/operator-db.py /path/to/lua /path/to/dkjson.lua
python3 tests/internet-check.py /path/to/lua /path/to/dkjson.lua
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
python3 tests/topology-optional.py /path/to/lua /path/to/dkjson.lua
python3 tests/packages.py /path/to/apk /path/to/1.9.4.apk
```

Node, Python and dkjson are test tools, not router runtime dependencies.
