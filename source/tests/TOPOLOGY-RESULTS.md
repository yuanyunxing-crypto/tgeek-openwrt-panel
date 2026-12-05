# Panel 1.9.27 verification

OAF 6 regression, static-host topology fixtures, frontend tests and isolated APK upgrade from 1.9.26 passed. Hardware deployment remains untested.

# Panel 1.9.26 verification

Frontend regression, separate-process disk persistence with a test JSON adapter, and isolated APK upgrade from 1.9.25 passed. Live deployment remains untested.

# Panel 1.9.25 verification

Switch settings validation, frontend regressions and isolated APK upgrade from 1.9.24 passed. Switch hardware authentication remains untested.

# Panel 1.9.24 verification

Desktop preview/fullscreen coordinate parity for PVE and bare-metal fixtures, frontend regressions and isolated APK upgrade from 1.9.22 passed. Live deployment remains untested.

# Panel 1.9.22 verification

Frontend topology regression and isolated APK upgrade from 1.9.20 passed. Live deployment remains untested.

# Panel 1.9.18 verification

Frontend and Lua topology regression tests passed, including native-size cards, fullscreen packing, PVE management deduplication and DHCP lease-only handling. Isolated APK upgrade from 1.9.17 passed. Live deployment remains untested.

# Panel 1.9.16 verification

Frontend regression tests, including the wide LAN branch layout, and isolated APK upgrade from 1.9.15 passed. Live deployment remains untested.

# Panel 1.9.15 verification

Frontend regression tests, Lua PVE topology tests and isolated APK upgrade from 1.9.14 passed. Live deployment remains untested.

# Panel 1.9.14 verification

27 frontend tests, Lua PVE topology tests and isolated APK upgrade from 1.9.13 passed. Live deployment remains untested.

# Panel 1.9.13 verification

27 Node fixtures, Lua PVE address matching, camera set/reload/remove across RPC invocations, IPK payload validation and isolated APK upgrade from 1.9.11 passed. Router/PVE live deployment remains untested.

# Panel 1.9.11 verification

- 27 Node fixture files passed, including uneven branch packing across seven widths, existing scroll behavior, PVE observed/configured attachment separation, shared OpenWrt carriers and immutable input.
- Verified IPK payload against source and isolated APK upgrade from 1.9.10, configuration retention and uninstall. Package scripts were disabled and dependencies were simulated.
- Physical hardware and native browser UI were not exercised in this release.

# Panel 1.9.10 verification

Baseline: published main `c7374144a4a86cf0c18ab88b113cd715e06490a6` (1.9.9). This release repairs the LuCI module contract and isolates optional wireless settings from the initial dashboard dependency chain. Backend wireless/FDB/AP/PVE processing remains byte-identical except the reported panel version. No layout, CSS, fullscreen or mobile sizing change.

## Reproduce the reported error, then verify the repair

`luci-loader.cjs` reads upstream `luci.js` files supplied as arguments. It executes the actual Class implementation and require() method, including dependency parsing, factory evaluation, `Class.isSubclass()` validation, constructor instantiation and module caching. Only network/DOM/RPC dependencies are simulated. It does not replace the constructor validator with a permissive object stub.

Tested source branches (retrieved 2026-12-05):

- https://raw.githubusercontent.com/openwrt/luci/openwrt-24.10/modules/luci-base/htdocs/luci-static/resources/luci.js
- https://raw.githubusercontent.com/openwrt/luci/openwrt-25.12/modules/luci-base/htdocs/luci-static/resources/luci.js
- https://raw.githubusercontent.com/openwrt/luci/master/modules/luci-base/htdocs/luci-static/resources/luci.js

The negative control restores the old plain-object export and reproduces the exact `"tgeek.wireless" factory yields invalid constructor` failure on all three. The repaired module is a real subclass, can be instantiated and reused from the upstream cache, and opens its current settings modal via lazy loading. The actual dashboard/panel/overview/topology source dependency chain loads without requesting wireless settings. An invalid settings module is then injected: the button shows a local failure while the basic graph data and dashboard methods remain available. Duplicate clicks do not start competing loads.

Example (download upstream files outside this source tree, then supply their paths):

```sh
node tests/luci-loader.cjs /tmp/luci-24.js /tmp/luci-25.js /tmp/luci-master.js
```

## Other verification

- All 26 existing Node fixture files pass: desktop/mobile/fullscreen/Escape, both scroll layers, filtering, transport, multi-WAN/VLAN/PVE projection, medium labels and settings DOM/RPC behavior. The settings test now instantiates a constructor; the upstream loader test independently enforces the real contract.
- All nine Lua fixtures pass. The actual complete normalizer passes the 96-client/four-source budget, positive unlocated wireless identity, explicit wired identity, stale downgrade, optional source/timeout and fixed SNMP-worker checks.
- IPK/APK contain all 56 runtime files with identical source bytes, root ownership, 0600 configuration and preserved conffiles. Isolated APK installation/upgrade from the actual 1.9.9 package, configuration preservation and uninstall pass with simulated dependencies and scripts disabled.
- Shell, Lua and Python syntax checks pass. Main dashboard, panel, overview, backend collectors, credentials/ACL and FDB/AP/PVE modules were not changed to fix a frontend constructor failure.

No real router/VM/AP/AC, LuCI browser session, systemd runtime or ARM64 deployment was tested. These checks establish the reported loader contract failure and repair without claiming whole-device compatibility or newly validated wireless accuracy. Initial local management authentication is still required for external AP/AC association data. The 1.9.9 wireless collector tests and limitations remain documented in its versioned installation guide.
