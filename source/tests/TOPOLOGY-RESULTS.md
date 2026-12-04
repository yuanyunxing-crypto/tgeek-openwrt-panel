# Panel 1.9.7 verification

Baseline: published `0b340f6bfdcbc2963b0d38aedafbf3655ece0b7f` (1.9.6), with all 97 source files hash-verified before modification.

- The supplied 75-node output was replayed locally against the original renderer and accepted. This narrows the blank-page investigation to the terminal-to-page read path, but does not prove a specific router-side RPC cause. Private attachment contents are not included in source/packages/public docs.
- `multiwan-transport.cjs` uses synthetic 57-client data, custom device names and VLAN IDs. Logical and physical projections retain one carrier, separate VLAN/PPP/WAN branches and individual Internet nodes. Actual component tests cover cgi-io JSON reads, RPC fallback and pan retention. All 23 Node fixture files pass, including original desktop/mobile/fullscreen/Escape/filter/refresh checks. These are DOM/geometry simulations, not real browser validation.
- `pve-access.lua` executes actual Lua matching and graph construction for QEMU/LXC, multi-NIC guests, current host bridge attachment, configured-only inactive NICs, UUID-only all-PCI identification, duplicate endpoint removal, virtual vs physical guest NIC classification, stale/foreign/ambiguous metadata and unique-switch temporary aggregation. Real FDB/AP/PVE associations outrank subnet display placement. No fixed deployment addresses or wiring rules are encoded.
- `pve-exporter.py` runs actual Python parsing over synthetic config/sysfs: whitelisted fields exclude test secrets/boot arguments, current tap/fwpr/veth bridge attachment and VLAN tags are checked, optional commands and stale snapshots degrade. Existing exporter metric payload remains available when optional topology raises an exception. Shell installers pass syntax checks; systemd installation was not executed on a real PVE host.
- `pve-read.py` exercises the actual private OpenWrt reader with fake UCI/curl. Existing endpoint settings are reused; credential headers stay in a private temporary curl config rather than process argv; cleanup, disabled collection, endpoint injection rejection and raw metric-field exclusion pass. VM UUID stays backend-only.
- Existing actual Lua switch/model/evidence/network fixtures, normalizer/worker, optional AP/operator and WAN checker fixtures pass. The offline ISP library is unchanged and verified. IPK/APK complete payload, root ownership, 0600 defaults and isolated APK upgrade/config retention/uninstall are checked with simulated dependencies and package scripts disabled.

No real router, user firmware, PVE systemd/VM deployment, switch/AP, physical port or native browser validation is claimed. PCI passthrough is not assigned a fabricated host bridge; OVS/SDN/SR-IOV mappings are not universally supported. Same-subnet switch grouping is explicitly a display inference, not physical wiring or Wi-Fi proof. Caller credentials and user attachment data must not be committed.

Run the existing test suite, plus:

```sh
node tests/multiwan-transport.cjs
lua tests/pve-access.lua root/usr/share/tgeek-panel/
python3 tests/pve-exporter.py ../pve-source/tgeek-pve-network.py
python3 tests/pve-read.py /path/to/lua /path/to/dkjson.lua
```
