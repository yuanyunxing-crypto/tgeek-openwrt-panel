local json=require 'luci.jsonc'
local model=dofile('/usr/share/tgeek-egress/model.lua')
local dir=arg[1]
if type(dir)~='string' then os.exit(2) end
local function read(name,limit)
 local status=io.open(dir..'/'..name..'.status','rb');if status then local code=status:read(16);status:close();if tonumber(code)~=0 then return nil,false end end
 local f=io.open(dir..'/'..name,'rb');if not f then return nil,false end
 local b=f:read((limit or 65536)+1) or '';f:close()
 if #b>(limit or 65536) then return nil,true end
 return b,false
end
local function parse(name,limit) local b=read(name,limit);return b and json.parse(b) or nil end
local function trim(v) return type(v)=='string' and v:match('^%s*(.-)%s*$') or '' end
local ct,ctTrunc=read('conntrack',524288)
-- Keep complete lines only on conntrack overflow; other truncated inputs are rejected.
if ctTrunc then
 local f=io.open(dir..'/conntrack','rb');if f then ct=(f:read(524288) or ''):match('^(.*)\n') or '';f:close() end
end
local s={at=os.time(),network=parse('network',262144),links=parse('links',131072),conntrack=ct,conntrack_truncated=ctTrunc,
 proxy=parse('proxy',1048576),proxy_status=trim(read('proxy_status')),nft=parse('nft',1048576),mwan_present=read('mwan')~=nil,mwan_mask=trim(read('mwan_mask')),
 forward4=trim(read('forward4'))=='1',forward6=trim(read('forward6'))=='1',remarks={},capabilities={}}
for _,f in ipairs({4,6}) do s['routes'..f]=read('routes'..f,131072);s['rules'..f]=read('rules'..f,65536);s['iptables'..f]=read('iptables'..f,262144) end
local ok,uci=pcall(require,'uci')
if ok then
 local cursor=uci.cursor()
 cursor:foreach('tgeek_egress','remark',function(r) if #s.remarks>=64 then return false end;s.remarks[#s.remarks+1]={interface=r.interface,label=r.label} end)
end
s.capabilities={network=s.network~=nil,link_json=s.links~=nil,conntrack=s.conntrack~=nil,route4=s.routes4~=nil and #s.routes4>0,route6=s.routes6~=nil and #s.routes6>0,proxy=s.proxy~=nil,uci=ok}
local count=0
local function lookup(q)
 -- Every shell word is validated before construction; no hostnames, zones or user labels enter commands.
 if not model.ip(q.src) or not model.ip(q.dst) or not model.port(q.sport) or not model.port(q.dport) or (q.proto~='tcp' and q.proto~='udp') then return nil end
 if q.family~=4 and q.family~=6 then return nil end
 if q.iif and not model.dev(q.iif) then return nil end
 if q.mark and (type(q.mark)~='number' or q.mark<0 or q.mark%1~=0 or q.mark>=4294967296) then return nil end
 count=count+1;if count>8 then return nil end
 local function quote(v) return "'"..tostring(v).."'" end
 local cmd='timeout 1 ip -'..q.family..' route get '..quote(q.dst)..' from '..quote(q.src)..' ipproto '..q.proto..' sport '..q.sport..' dport '..q.dport
 if q.iif then cmd=cmd..' iif '..quote(q.iif) end
 if q.mark then cmd=cmd..' mark '..string.format('%.0f',q.mark) end
 local ok,h=pcall(io.popen,cmd..' 2>/dev/null | head -c 4097','r');if not ok or not h then return nil end
 local output=h:read(4097) or '';h:close();if #output>4096 then return nil end
 -- Errors and route types such as unreachable/local must not become WAN egress.
 if output:match('^local%s') or output:match('^broadcast%s') or output:match('^unreachable%s') or output:match('^blackhole%s') or output:match('^prohibit%s') then return nil end
 local device=model.dev(output:match('%sdev%s+(%S+)'))
 if device then return {device=device,gateway=model.ip(output:match('%svia%s+(%S+)'))} end
end
local result=model.build(s,lookup)
local body=json.stringify(result)
-- Bound response while retaining explicitly marked partial data.
while #body>240000 and #result.connections>0 do table.remove(result.connections);result.collection.truncated=true;body=json.stringify(result) end
print(body)
