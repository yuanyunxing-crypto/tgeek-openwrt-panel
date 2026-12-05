package.preload['luci.jsonc']=function()return {}end
local cfg=dofile((arg[1]or 'root/usr/share/tgeek-panel/')..'switch-config.lua')
local legacy=assert(cfg.normalize({address='192.168.5.2',community='legacy-public'}))
assert(legacy.version=='2c' and legacy.community=='legacy-public')
local v={address='192.168.5.3',version='3',username='reader',password='test-auth-1',privacy_password='test-priv-1'}
assert(cfg.normalize(v).privacy_password=='test-priv-1')
v.password='bad\nline'
assert(not cfg.normalize(v))
v.password='too-short'
v.address='192.168.5.300'
assert(not cfg.normalize(v))
assert(not cfg.normalize({address='192.168.5.2',version='4',community='legacy-public'}))
