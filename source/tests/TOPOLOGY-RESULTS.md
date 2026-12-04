# Panel 1.9.3 desktop baseline and preview verification

Baseline: `0b5e579f0a222442484af397103fb3c6ba6c8705` (1.9.2). The user identifies the 1.8.3 monitor page as working and current mobile/fullscreen as working. The delivered change uses that explicit baseline rather than another desktop grid redesign.

- The emitted desktop dashboard stylesheet is compared with the 1.8.3 fixture at 901/1024/1440/1920/3440 CSS pixels. Active declaration maps match after normalizing explicit initial containment resets (`normal` / `none`); those resets also override stale module styles. Later `container-type:inline-size` additions must not apply on desktop; panel additions are mobile-only. The regression detects that the earlier stylesheet differs from the working desktop baseline.
- Mobile active declarations match 1.9.2 at 320/390/768/900 CSS pixels. The test expands grouped selectors and viewport-conditional rules; it is a CSS rule-selection check, not a native layout engine.
- The regular desktop topology uses the fullscreen layout at screen-size geometry and scales that drawing down to fit both preview dimensions. All 24 fixture clients remain present; graph evidence is immutable.
- Mobile layout results and fullscreen layout results compare exactly with the published 1.9.2 renderer fixture. The new fit branch is only entered for a non-fullscreen desktop preview. Existing scroll/pause/search/Esc/refresh tests remain applicable.
- 20 Node regression scripts cover hardware/PVE/network/application rendering, filters, inner/outer refresh scroll positions, desktop baseline, preview, phone and fullscreen. IPK/APK full payload, root ownership, 0600 config, isolated APK upgrade/config retention/uninstall are checked with synthetic dependencies and scripts disabled.

Collectors, optional SNMP/AP/ASN readers and configuration are unchanged. No router network, firewall, DNS, switch or AP changes. No claim of an actual user router/theme/browser visual test. The screenshot plus containment rules motivate the host-size fix; a real theme's computed layout has not been remotely inspected.

```sh
for t in tests/*.cjs; do node "$t" || exit 1; done
python3 tests/packages.py /path/to/apk /path/to/1.9.2.apk
```

Fixtures `desktop-1.8.3.css`, `mobile-1.9.2.css`, `panel-mobile-1.9.2.css`, and `topology-1.9.2.js` are golden references copied from the corresponding previously published source. Node/Python are test tools, not runtime dependencies.
