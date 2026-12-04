# Panel 1.7.1 + Egress 0.1.1 verification

- Main panel: all 16 Node test scripts pass, including strict ID/start egress matching, no IP-only/OAF joins, nullable nested records, stale expiry and existing inner/outer refresh scroll checks.
- Egress view: null records and existing scroll/filter/poll tests pass.
- Model: 54 assertions; real normalizer with fixture snapshots and a harmless fake ip command pass.
- All four IPK/APK payloads compared against source; root ownership and credential-signature scan pass.
- Actual apk-tools v3 fresh isolated install passes. Upgrade command from prepared 1.7.0/0.1.0 state passes and retains user-modified config. Synthetic dependencies, scripts disabled. Preparing the old Panel package in a user namespace produced ownership mapping warnings; this setup stage is not claimed as a clean device install.
- Not performed: OpenWrt 24/25 device install, ARM64 execution, real browser rendering or real network egress observations.
