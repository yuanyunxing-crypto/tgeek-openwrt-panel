-- Strip unrelated metadata and bound the RPC response. This is not a generic reader.
local json = require 'luci.jsonc'
local interfaces={}
local net=io.open(arg[2] or '', 'rb')
if net then
    local text=net:read(131073); net:close()
    local value=text and #text<=131072 and json.parse(text) or nil
    if type(value)=='table' and type(value.interface)=='table' then
        for _, i in ipairs(value.interface) do
            if #interfaces>=32 then break end
            if type(i)=='table' then
                interfaces[#interfaces+1]={name=i.interface,device=i.l3_device or i.device,up=i.up==true,proto=i.proto}
            end
        end
    end
end
local function fail(s) print(json.stringify({status=s or 'no_sample',interfaces=interfaces})); os.exit(0) end
local f = io.open(arg[1] or '', 'rb')
if not f then fail(arg[3] or 'no_sample') end
local raw = f:read(4194305); f:close()
if not raw or #raw > 4194304 then fail('sample_too_large') end
local data = json.parse(raw)
if type(data) ~= 'table' or type(data.connections) ~= 'table' then fail('bad_schema') end
local function text(v)
    if type(v) ~= 'string' then return '' end
    -- Avoid invalid UTF-8 truncation; retain short labels, replace oversized labels.
    if #v > 240 then return '[label too long]' end
    return v:gsub('[%z\1-\31\127]', ' ')
end
local function bytes(v)
    if type(v) == 'number' and v >= 0 and v < 9007199254740992 then return v end
    return nil
end
local items = {}
for _, c in ipairs(data.connections) do
    if type(c) == 'table' and type(c.metadata) == 'table' and type(c.id) == 'string' then
        local m = c.metadata
        local chains = {}
        if type(c.chains) == 'table' then
            for i=1,math.min(8,#c.chains) do chains[#chains+1]=text(c.chains[i]) end
        end
        items[#items+1]={id=text(c.id), start=text(c.start), ip=text(m.sourceIP),
            host=text(m.host), target=text(m.destinationIP), port=text(m.destinationPort),
            protocol=text(m.network), rule=text(c.rule), payload=text(c.rulePayload),
            chains=chains, up=bytes(c.upload), down=bytes(c.download)}
    end
end
table.sort(items, function(a,b) return (a.up or 0)+(a.down or 0) > (b.up or 0)+(b.down or 0) end)
local full=#data.connections
while #items > 128 do table.remove(items) end
local uptime=io.open('/proc/uptime','r')
local at=uptime and tonumber(uptime:read('*n')) or nil
if uptime then uptime:close() end
local result={status='ok', at=at, total=full, partial=full>#items, connections=items,interfaces=interfaces}
local body=json.stringify(result)
-- If labels are long, retain a smaller explicit subset, never truncate JSON.
while #body > 24000 and #items > 0 do table.remove(items); result.partial=true; body=json.stringify(result) end
print(body)

