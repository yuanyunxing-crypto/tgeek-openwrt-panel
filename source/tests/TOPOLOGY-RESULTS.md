# Panel 1.8.0 verification

Implemented against main 3b17c4ea32827a09e47090a970a3cbb8e45e3191 (Panel 1.7.2).

Automated checks (fixtures / isolated host, not router validation):

- Existing Node regression scripts plus topology UI mock tests: all pass. Hardware refresh leaves the persistent topology/application modules mounted; device filtering, both scroll axes, scrolling during collection, zoom, pause/hidden/collapsed gates and stale expiry covered.
- Lua 5.1 syntax and model fixtures: local bridges/VLAN carrier relationships, leases/expiry, invalid/null inputs, hostapd, LLDP chassis/port matching, bridge-port to ifIndex mapping, Q-BRIDGE FDB ID semantics, uplink exclusion, ambiguous independent switches, coherent deep branch and node limits pass.
- Actual normalizer with a test-only dkjson shim: missing optional sources, command failure/timeout, nulls, private target preparation, configuration injection rejection and credential exclusion pass. Actual shell worker tested with a fake CLI: snmpwalk fallback, seven fixed read-only subtrees, no credentials in argv, private config removed. No SNMP packets sent.
- APK v3 isolated root: install 1.7.2, upgrade to 1.8.0, modified configuration preserved during a real upgrade to a synthetic 1.8.1 fixture, then uninstall removes collector/UI and keeps modified configuration. Synthetic dependencies and --no-scripts used; no router services executed.
- IPK archive layout/conffiles, identical IPK/APK payload, root ownership, config mode 0600, fixed-command ACL, no extra menu and no retired Egress payload checked.

Not validated: actual SKS7300-8GPY4XGS / NOSRTM 1.0.1.5-B5 and RG-NBS3100-48GT4SFP-P-E MIB output, SNMP authentication/network exchange, real OpenWrt 24/25 installation, ARM64 device runtime, browser visual rendering. No claims of full physical topology or WAN attribution. Uploaded firmware was inspected for a version string, not modified/flashed or proved equivalent to another model's manual.

Reproduce pure checks from source/:

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
lua tests/topology.lua
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
# APK isolation test requires root or unshare -Ur, apk-tools v3, built packages
python3 tests/packages.py /path/to/apk /optional/path/to/1.7.2.apk
```

Installed runtime uses luci.jsonc, not dkjson; Node, Python and dkjson are only test tools.

## 1.8.1 fullscreen update

16 Node scripts pass, including fullscreen entry/exit, Escape, browser dialog fallback, delayed old close-event isolation, repeated entry, restored body overflow style and retained zoom/scroll during redraw. Isolated APK/IPK payload and upgrade tests repeated for 1.8.1. No real browser visual or router validation performed. Collector behavior unchanged.

Compact sibling layout: 18 clients wrap into at least 3 rows within a 1000px canvas, retain their original parent, have unique card positions and route wrapped connectors through a reserved side gutter. No grouping relationships are invented.

## 1.8.2 lane and inference update

16 Node scripts pass, including centered router/LAN/located-switch trunk, independent information lane without a fake router cable, virtual-interface toggle/search and wrapping/scroll/fullscreen regressions. Lua 5.1 fixtures cover strict management-neighbor plus unique router-MAC FDB inference, uplink exclusion, duplicate single-address target removal, multi-switch ambiguity and unreadable target state. Actual normalizer/worker simulations and isolated IPK/APK payload/upgrade/config retention checks pass. Removed unsupported optional Net-SNMP config token. No real-device or browser visual validation performed.

## 1.8.3 logical peers, VLAN and management update

16 Node scripts pass. Latest user direction supersedes the intermediate upstream-above-router design: LAN, WAN, Docker and tunnels are peer branches below router; a WAN child is the external-network marker. Docker networks/endpoints appear below Docker. Logical projection does not mutate the sampled topology; management-only attachment is dashed and not physical proof.

Lua 5.1 fixtures pass for main-route role detection with custom names/tunnel exclusion, Docker bridge/host/macvlan attachment, no Labels/Env leakage, same chassis with VLAN1/2, Q-BRIDGE bitmap and PVID, FDB-ID/VLAN-ID distinction, IPv4 management ifIndex mapped to logical SVI. Actual normalizer/worker fixtures now cover nine subtrees. Isolated IPK/APK install/upgrade/payload/private-config checks pass. No actual Docker daemon, switch, router/ARM64 or browser visual validation performed.
