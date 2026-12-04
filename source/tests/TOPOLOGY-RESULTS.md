# Panel 1.9.2 desktop-only rollback verification

Baseline: `11f2cbd9f2a15f8331f6515ea01fd31ec62b9c05` (1.9.1).

Only runtime behavior changed: restore the dashboard's 1440 CSS-pixel centered maximum width and remove the wide-container four-column hardware / single-row analytics override. The topology renderer, fullscreen and mobile implementation, application module and collectors remain byte-for-byte identical to 1.9.1. Version/package metadata changed separately.

18 Node regressions cover the desktop cap/original columns, six topology viewport sizes, graph evidence immutability, device filtering, refresh and two-axis scroll retention, fullscreen/Esc and manual zoom. Geometry and DOM doubles are simulations, not native-browser rendering. IPK/APK complete payload/root ownership/private-config checks and isolated APK upgrade/config retention/uninstall are run with synthetic dependencies and scripts disabled.

Real user theme/browser, OpenWrt 24/25, ARM64 and network-device runtime are not asserted. The previous local preview was rejected by browser security policy; this task does not attempt that blocked action again. The optional browser fixture is a developer fixture with synthetic records, not a claim of visual validation.

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
# Build packages first. Run as root or unshare -Ur with apk-tools v3.
python3 tests/packages.py /path/to/apk /path/to/1.9.1.apk
```

Collectors are unchanged; their model, normalizer and fake CLI/API checks remain available from the preceding release. Node/Python/dkjson are test-only; runtime remains LuCI JS, Lua/luci.jsonc and the existing shell helpers.
