# Panel 1.9.1 viewport verification

Baseline: `c2a995f52919841766a3f25f4eda78a314ae4480` (1.9.0). This patch changes TGEEK's dashboard/topology frontend only; collector, network configuration and optional adapter behavior are unchanged.

The previous tests incorrectly retained the 1440px outer cap. The new regression removes that expectation and verifies the actual dashboard rule has no fixed maximum. At 1600px available content width, hardware cards flow into four columns and application chart cards into one row; narrower windows retain responsive stacking without replacing module nodes.

18 Node regression scripts pass. New viewport fixtures cover 360/1024/1440/1920/2560/3440 CSS-pixel widths, near-full horizontal occupation, readable width-first zoom without using height as a shrink constraint, natural vertical overflow, more than six columns on wide monitors, source graph immutability, distinct node positions, and a Docker network lacking its carrier retaining unrelated router branches. Existing fullscreen/Esc, resize/manual zoom, refresh scroll, device filtering and hardware/PVE/OAF/Mihomo/MosDNS regressions pass.

The fullscreen body now has an explicit flex wrapper and measured remaining height, avoiding reliance on the native details element's anonymous content box. The scrollable surface has explicit pixel width/height; zoom is allowed up to 400%, preserving its center and exposing overflow on both axes. Normal canvas height follows the window and shrinks for short content.

Browser visual validation was attempted but the browser security policy rejected local file URLs. No local-file workaround was used. Native CSS rendering, scrollbars and specific LuCI theme integration remain to be verified on the user's browser/router. The Node DOM double and geometry tests are not an actual browser visual pass.

An optional standalone fixture can be generated and opened manually in an ordinary local browser; it uses production rendering code with synthetic records and no network/RPC:

```sh
node tests/browser-fixture.js /tmp/tgeek-panel-fixture.html
```

The prior model/normalizer and fake CLI/API checks, Lua 5.1 syntax, isolated APK upgrade/config retention/uninstall and IPK/APK complete payload/ownership checks remain applicable and are rerun for this release. Runtime uses luci.jsonc; Node/Python/dkjson are only test tools. Actual OpenWrt 24/25, ARM64, switch/AP/Docker communication and complete physical cabling are not asserted.

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
lua tests/topology.lua
lua tests/topology-networks.lua
lua tests/topology-evidence.lua
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
python3 tests/topology-optional.py /path/to/lua /path/to/dkjson.lua
python3 tests/packages.py /path/to/apk /path/to/1.9.0.apk
```
