# 0.1.0 validation record

Executed on the development host; no router configuration was changed.

- Pure model: 54 assertions on Lua 5.1 and Lua 5.3, pass.
- Real normalizer with fixture snapshots/fake route command and test-only JSON adapter: pass.
- Frontend mocked DOM scroll/filter/staleness/poll gates: pass.
- IPK/APK payload equivalence (except own APK conffile metadata), file collision check, read-only ACL audit: pass.
- Root ownership audit of APK metadata and both IPK tar layers: pass.
- Actual apk-tools v3 isolated install/upgrade with synthetic dependency package, scripts disabled: pass; user-modified config retained.
- Existing Panel 1.7.0 inner/outer refresh scroll and device selection regression checks: pass.

Not performed: OpenWrt 24/25 device installation, ARM64 execution, real network/interface capture correlation, browser rendering. No packet-level egress observer is included; no connection receives an `observed` status.
