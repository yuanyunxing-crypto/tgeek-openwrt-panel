# Panel 1.9.6 verification

Baseline: `342abbf4d77f965d27b8e7e8268319eb3949b9e9` (published 1.9.5). All 96 published source files were hash-checked before creating this isolated change. Earlier 1.9.5 layout/operator checks remain documented in [the prior release](../../TGEEK-Panel-1.9.5-Install.md).

- `high-bridge-ports.lua` replays the reported numeric OID shape and bridge ports 5004/5008/5009/5011 with fictional MACs and management addresses. The unchanged 1.9.5 parser fails the first eight-MAC assertion. The fixed parser preserves all eight dynamic MACs.
- Actual Lua graph merge/evidence enrichment places a uniquely observed switch and terminal under the learned bridge port. Missing bridgePort-to-ifIndex mappings stay explicitly unresolved; neither a similarly numbered interface nor low static VLAN bitmap indices become a fabricated front-panel port. A real mapping resolves the supplied ifIndex/name.
- The malformed six-octet Q-BRIDGE response has no FDB ID and cannot assign a VLAN. Valid ordinary FDB rows remain usable. A standard seven-index Q-FDB row joins a VLAN only through an explicit FDB ID-to-VID relation. FDB alone never classifies Wi-Fi or AP association.
- Boundary fixtures retain IDs 1, 2048, 2049 and 65535; reject 0, 65536, negative/fractional ports, static rows and malformed-only Q-FDB data. Existing switch fallback, model, evidence and virtual-network Lua fixtures are retained.
- Actual normalizer/worker/target-preparer fixtures use fake command output, checking partial/failed collection, private target preparation, injection rejection, credential-free argv and temporary-auth cleanup. No device queries are made by these tests.
- Full IPK/APK payload/ownership/0600 config checks and isolated APK upgrade from 1.9.5, modified-config retention and uninstall checks use simulated dependencies and disabled package scripts.
- Runtime diff is restricted to the bridge-port range/comment and plugin version; release scripts only change the displayed/package version. Dashboard, topology renderer, all other runtime files, three default configs and all address-library files are byte-identical to 1.9.5. Existing collection timeouts/bytes/process limits and graph count limits remain unchanged.

No deployment or real OpenWrt 24/25, x86/64/ARM64, switch/AP or user-browser validation is claimed. The user supplied read-only SNMP output; replaying its structure is a local regression, not a hardware retest. No network, proxy, switch or AP configuration changes are made. A missing optional target/credential cannot be repaired by silently guessing a community or scanning the network.

```sh
for t in high-bridge-ports.lua switch-fallback.lua topology.lua topology-evidence.lua topology-networks.lua; do lua "tests/$t" root/usr/share/tgeek-panel/ || exit 1; done
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
python3 tests/packages.py /path/to/apk /path/to/1.9.5.apk
```

Node/Python/dkjson are test tools, not new router dependencies. No frontend changes require a new UI baseline.
