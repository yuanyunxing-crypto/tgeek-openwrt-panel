-- TGEEK egress model: pure transformations, no commands, no writes, no credentials.
local M={}
local function text(v,n) if type(v)~='string' then return '' end if #v>(n or 240) then return '[oversized]' end return (v:gsub('[%z\1-\31\127]',' ')) end
local function obj(v) return type(v)=='table' and v or {} end
local function array(v) return type(v)=='table' and v or {} end
local function num(v) local n=tonumber(v); if n and n>=0 and n%1==0 and n<4294967296 then return n end end
local function dev(v) return type(v)=='string' and #v<=64 and v:match('^[%w_.:@%-]+$') and v or nil end
local function port(v) local n=tonumber(v); return n and n%1==0 and n>0 and n<65536 and n or nil end
local function ip(v)
 if type(v)~='string' or #v>45 then return nil end
 if v:find(':',1,true) then
  if not v:match('^[%x:]+$') or v:find(':::',1,true) then return nil end
  local left,right=v:match('^(.-)::(.-)$');local groups={}
  local function part(p) local g={};if p=='' then return g end;if p:sub(1,1)==':' or p:sub(-1)==':' then return nil end;for x in p:gmatch('[^:]+') do if #x>4 then return nil end;g[#g+1]=tonumber(x,16) end;return g end
  if left then
   if right:find('::',1,true) then return nil end
   local a,b=part(left),part(right);if not a or not b or #a+#b>=8 then return nil end
   for _,x in ipairs(a) do groups[#groups+1]=x end
   for _=1,8-#a-#b do groups[#groups+1]=0 end
   for _,x in ipairs(b) do groups[#groups+1]=x end
  else
   if v:sub(1,1)==':' or v:sub(-1)==':' then return nil end
   groups=part(v);if not groups or #groups~=8 then return nil end
  end
  local out={};for _,x in ipairs(groups) do out[#out+1]=string.format('%x',x) end;return table.concat(out,':')
 else
  local a,b,c,d=v:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
  if a and tonumber(a)<256 and tonumber(b)<256 and tonumber(c)<256 and tonumber(d)<256 then return table.concat({tonumber(a),tonumber(b),tonumber(c),tonumber(d)},'.') end
 end
end
M.ip=ip; M.dev=dev; M.port=port; M.text=text
function M.band(a,b) local n,p=0,1;a=num(a) or 0;b=num(b) or 0;for _=1,32 do if a%2>=1 and b%2>=1 then n=n+p end a=math.floor(a/2);b=math.floor(b/2);p=p*2 end return n end
local function family(v) return v and v:find(':',1,true) and 6 or 4 end
local function key(t) return table.concat({t.family or family(t.src),t.proto or '',t.src or '',t.sport or '',t.dst or '',t.dport or ''},'|') end
local function addressType(v)
 if family(v)==6 then if v=='0:0:0:0:0:0:0:1' or v=='0:0:0:0:0:0:0:0' or v:match('^f[cd]') or v:match('^fe[89ab]') then return '本地／私有接口地址' end
 else local a,b=v:match('^(%d+)%.(%d+)');a=tonumber(a);b=tonumber(b)
  if a==10 or a==127 or a==0 or a==192 and b==168 or a==172 and b>=16 and b<=31 or a==169 and b==254 or a==100 and b>=64 and b<=127 or a==198 and (b==18 or b==19) then return '本地／私有接口地址' end
 end
 return '接口地址（未验证公网出口）'
end
local function prefixMatch(x,y,prefix)
 if family(x)~=family(y) then return false end
 local a,b={},{};local bits=family(x)==6 and 16 or 8
 local pat=family(x)==6 and '[^:]+' or '[^.]+'
 for v in x:gmatch(pat) do a[#a+1]=tonumber(v,bits==16 and 16 or 10) end
 for v in y:gmatch(pat) do b[#b+1]=tonumber(v,bits==16 and 16 or 10) end
 if not prefix or prefix<1 or prefix>#a*bits or #a~=#b then return false end
 for i=1,#a do local n=math.min(bits,math.max(0,prefix-(i-1)*bits));if n>0 and math.floor(a[i]/2^(bits-n))~=math.floor(b[i]/2^(bits-n)) then return false end end
 return true
end

function M.routes(raw,f)
 local out={};local parent=nil
 local function add(line,multi)
  local d=dev(line:match('%sdev%s+(%S+)'));if d and parent and #out<256 then out[#out+1]={family=f,device=d,gateway=ip(line:match('%svia%s+(%S+)')),table=parent.table,metric=parent.metric,multipath=multi==true} end
 end
 for line in (type(raw)=='string' and raw or ''):gmatch('[^\r\n]+') do
  if line:match('^default%s') or line:match('^0%.0%.0%.0/0%s') or line:match('^::/0%s') then
   parent={table=text(line:match('%stable%s+(%S+)') or 'main'),metric=tonumber(line:match('%smetric%s+(%d+)'))}
   if line:find('nexthop',1,true) then for hop in line:gsub('nexthop','\nnexthop'):gmatch('[^\n]+') do add(' '..hop,true) end else add(line,false) end
  elseif line:match('^%s+nexthop%s') then add(line,true)
  else parent=nil end
 end
 return out
end
function M.rules(raw,f)
 local out={}
 for line in (type(raw)=='string' and raw or ''):gmatch('[^\r\n]+') do
  if #out>=256 then break end
  local value,mask=line:match('fwmark%s+([%w]+)%/([%w]+)');if not value then value=line:match('fwmark%s+([%w]+)') end
  out[#out+1]={family=f,priority=tonumber(line:match('^(%d+):')),mark=num(value),mask=num(mask) or (value and 4294967295 or nil),table=text(line:match('lookup%s+(%S+)') or ''),description=text(line)}
 end
 return out
end
function M.conntrack(raw)
 local out={}
 for line in (type(raw)=='string' and raw or ''):gmatch('[^\r\n]+') do
  if #out>=512 then break end
  local proto=line:match('%f[%a](tcp)%f[%A]') or line:match('%f[%a](udp)%f[%A]')
  if proto then
   local src,dst,sport,dport=line:match('src=(%S+)%s+dst=(%S+)%s+sport=(%d+)%s+dport=(%d+)')
   local rs,rd=line:match('src=%S+%s+dst=%S+%s+sport=%d+%s+dport=%d+.-src=(%S+)%s+dst=(%S+)')
   src=ip(src);dst=ip(dst)
   if src and dst and port(sport) and port(dport) then
    out[#out+1]={family=family(src),proto=proto,src=src,dst=dst,sport=port(sport),dport=port(dport),reply_src=ip(rs),reply_dst=ip(rd),ct_mark=num(line:match('mark=([%w]+)')) or 0,zone=num(line:match('zone=(%d+)')) or 0,established=line:find('ESTABLISHED',1,true)~=nil or line:find('[ASSURED]',1,true)~=nil}
   end
  end
 end
 return out
end
-- Only recognize explicit ct->packet-mark assignments. A config mask alone is never proof.
local function ct(v) return type(v)=='table' and type(v.ct)=='table' and v.ct.key=='mark' end
local function meta(v) return type(v)=='table' and type(v.meta)=='table' and v.meta.key=='mark' end
function M.restoreMasks(nft,ipt)
 local masks={}
 for _,entry in ipairs(array(obj(nft).nftables)) do
  for _,expr in ipairs(array(obj(obj(entry).rule).expr)) do
   expr=obj(expr)
   local m=expr.mangle
   if type(m)=='table' and meta(m.key) then
    if ct(m.value) then masks[4294967295]=true end
    local v=type(m.value)=='table' and m.value['&']
    if type(v)=='table' and ct(v[1]) and num(v[2]) then masks[num(v[2])]=true end
    local o=type(m.value)=='table' and m.value['|']
    if type(o)=='table' then
     local a,b=type(o[1])=='table' and o[1]['&'],type(o[2])=='table' and o[2]['&']
     if type(a)=='table' and type(b)=='table' and meta(a[1]) and ct(b[1]) and num(a[2]) and num(b[2]) and num(a[2])+num(b[2])==4294967295 then masks[num(b[2])]=true end
    end
   end
  end
 end
 for line in (ipt or ''):gmatch('[^\n]+') do
  if line:find('-j CONNMARK',1,true) and line:find('--restore-mark',1,true) then
   local nf=num(line:match('%-%-nfmask%s+(%S+)'));local cf=num(line:match('%-%-ctmask%s+(%S+)'))
   if nf and cf and nf==cf then masks[nf]=true end
   if not nf and not cf then masks[4294967295]=true end
  end
 end
 return masks
end
function M.build(s,lookup)
 s=s or {};local now=s.at or 0
 local out={version='0.1.0',sampled_at=now,status='ok',interfaces={},rules={},connections={},devices={},warnings={},capabilities=s.capabilities or {},limits={connections=128,conntrack=512,route_lookups=8},observed_supported=false,physical_topology=false}
 local function warn(v) out.warnings[#out.warnings+1]=v end
 local routes={};for _,f in ipairs({4,6}) do
  for _,r in ipairs(M.routes(s['routes'..f],f)) do routes[#routes+1]=r end
  for _,r in ipairs(M.rules(s['rules'..f],f)) do out.rules[#out.rules+1]=r end
 end
 out.default_routes=routes
 local links={};for _,l in ipairs(array(s.links)) do l=obj(l);local n=dev(l.ifname);if n then links[n]=l end end
 local remarks={};for _,r in ipairs(array(s.remarks)) do r=obj(r);if dev(r.interface) then remarks[r.interface]=text(r.label,96) end end
 local bydev,locals={},{ }
 local function add(name,device,proto,up,addresses)
  if #out.interfaces>=64 or not device then return end
  local link=links[device] or {};local kind=obj(link.linkinfo).info_kind or ''
  local tunnel=({wireguard=true,tun=true,tap=true,gre=true,gretap=true,ip6gre=true,sit=true,ipip=true,vxlan=true,vti=true})[kind] or ({wireguard=true,gre=true,['6in4']=true,['6rd']=true})[proto]
  local defs={};for _,r in ipairs(routes) do if r.device==device then defs[#defs+1]=r end end
  local role=tunnel and 'tunnel' or #defs>0 and (kind=='bridge' and 'upstream_next_hop' or 'egress_candidate') or 'internal_or_unknown'
  local linkUp=nil;if type(up)=='boolean' then linkUp=up end
  local i={name=text(name),device=device,proto=text(proto),up=linkUp,remark=remarks[name] or '',kind=text(kind),role=role,addresses={},defaults=defs,public_egress_ip=false}
  for _,a in ipairs(addresses or {}) do if #i.addresses>=16 then break end a=obj(a);local addr=ip(a.address);if addr then i.addresses[#i.addresses+1]={address=addr,prefix=tonumber(a.mask),family=family(addr),scope=addressType(addr)};locals[addr]=true end end
  out.interfaces[#out.interfaces+1]=i;bydev[device]=bydev[device] or {};bydev[device][#bydev[device]+1]=i
 end
 for _,i in ipairs(array(obj(s.network).interface)) do
  if type(i)=='table' then local a={};for _,f in ipairs({'ipv4-address','ipv6-address'}) do for _,x in ipairs(array(i[f])) do a[#a+1]=x end end
   for _,x in ipairs(array(i['ipv6-prefix-assignment'])) do x=obj(x);if type(x['local-address'])=='table' then a[#a+1]=x['local-address'] end end
   add(dev(i.interface) or '',dev(i.l3_device) or dev(i.device),i.proto,i.up,a)
  end
 end
 for _,r in ipairs(routes) do if not bydev[r.device] then add(r.device,r.device,'',nil,{}) end end
 if #out.interfaces==0 then warn('接口状态不可读；请检查 ubus/network.interface 能力。') end
 if not s.routes4 or not s.routes6 then warn('部分路由快照不可用、超限或采集超时；对应地址族降级。') end
 local masks={};for _,f in ipairs({4,6}) do masks[f]=M.restoreMasks(s.nft,s['iptables'..f]) end
 local mmx=num(s.mwan_mask)
 out.mwan={present=s.mwan_present==true,mask=mmx,restore4=mmx and (masks[4][mmx] or masks[4][4294967295]) or false,restore6=mmx and (masks[6][mmx] or masks[6][4294967295]) or false}
 out.mode={ipv4_forwarding=s.forward4==true,ipv6_forwarding=s.forward6==true,topology='unknown',note='转发开关与默认路由不能单独证明主路由、旁路由或 AP 模式；这里只展示本机可见路径。'}
 local cts=M.conntrack(s.conntrack);local index={};for _,c in ipairs(cts) do local k=key(c);index[k]=index[k] or {};index[k][#index[k]+1]=c end
 local sourceCount=0;local queries=0;local cache={};local deviceMap={}
 local queryBudget=type(s.proxy)=='table' and 4 or 8
 local proxyInputs={}
 for _,c in ipairs(array(obj(s.proxy).connections)) do local m=obj(c).metadata;if type(m)=='table' and ip(m.sourceIP) and port(m.sourcePort) then proxyInputs[ip(m.sourceIP)..'|'..port(m.sourcePort)..'|'..text(m.network)]=true end end
 local function ifaceNames(d) local names={};for _,i in ipairs(bydev[d] or {}) do names[#names+1]=i.name end;return names end
 local function infer(row,t,sourceLocal,ctentry)
  row.status='pending';row.evidence={};row.sampled_at=now
  if not t or not ip(t.src) or not ip(t.dst) or not port(t.sport) or not port(t.dport) then row.reason='缺少完整连接五元组，不能识别出口。';return end
  if t.zone and t.zone~=0 then row.reason='非默认 conntrack zone；缺少对应网络上下文。';return end
  if not s['rules'..t.family] or s['rules'..t.family]=='' then row.reason='策略路由规则不可读，无法排除未采集到的标记规则。';return end
  if sourceLocal then for _,r in ipairs(out.rules) do if r.family==t.family and r.description:find('uidrange',1,true) then row.reason='存在按进程 UID 分流的规则，缺少代理 socket 身份，不能重现该路由上下文。';return end end end
  for _,r in ipairs(out.rules) do if r.family==t.family and (r.description:find('l3mdev',1,true) or r.description:find('tos ',1,true)) then row.reason='存在 VRF／TOS 等额外路由上下文，本轮无法重建完整查询条件。';return end end
  local packetMark=nil
  if ctentry and (ctentry.ct_mark or 0)~=0 then
   row.ct_mark=ctentry.ct_mark
   if not (s.mwan_present and mmx and (masks[t.family][mmx] or masks[t.family][4294967295])) then row.reason='有连接标记，但未验证连接标记到数据包标记的转换，不能直接套用。';return end
   if M.band(ctentry.ct_mark,mmx)==0 then row.reason='连接标记不含可映射的 mwan3 位。';return end
   -- Other mark domains may alter an earlier route lookup. Do not invent missing bits.
   for _,r in ipairs(out.rules) do if r.family==t.family and r.mark and M.band(r.mask,mmx)~=r.mask then row.reason='存在其他标记域的路由规则，无法从 mwan3 连接标记重建完整数据包标记。';return end end
   packetMark=M.band(ctentry.ct_mark,mmx)
   row.evidence[#row.evidence+1]='检测到 mwan3 掩码及 ct→packet 标记恢复规则；仅据静态规则推算，未验证逐包命中。'
  else
   for _,r in ipairs(out.rules) do if r.family==t.family and r.mark then row.reason='存在标记策略路由，但缺少该连接可验证的数据包标记。';return end end
  end
  local ingress=nil
  if not sourceLocal then
   if s['forward'..t.family]~=true then row.reason='对应地址族未开启或无法读取 IP 转发状态；不把本机上联推断为客户端出口。';return end
   -- Require an exact unambiguous source subnet match; routing a LAN flow as local OUTPUT is wrong.
   local candidates={}
   for _,i in ipairs(out.interfaces) do
    for _,a in ipairs(i.addresses) do
     if a.family==t.family and prefixMatch(t.src,a.address,a.prefix) then candidates[i.device]=true end
    end
   end
   local n=0;for d in pairs(candidates) do ingress=d;n=n+1 end
   if n~=1 then row.reason='无法从 IPv4/IPv6 本地前缀唯一确定连接入口接口。';return end
  end
  local args={family=t.family,src=t.src,dst=t.dst,sport=t.sport,dport=t.dport,proto=t.proto,iif=ingress,mark=packetMark}
  local k=key(t)..'|'..(ingress or 'local')..'|'..(packetMark or '')
  local result=cache[k]
  if result==nil then
   if queries>=queryBudget or type(lookup)~='function' then row.reason='本轮路由查询预算已用完或工具不可用。';return end
   queries=queries+1;result=lookup(args) or false;cache[k]=result
  end
  if not result or not dev(result.device) then row.reason='内核路由查询失败、不支持完整参数或没有可用路径。';return end
  local choices=bydev[result.device] or {}
  row.status='inferred';row.exit_device=result.device;row.exit_interfaces=ifaceNames(result.device);row.gateway=ip(result.gateway);row.packet_mark=packetMark;row.exit_role=#choices==1 and choices[1].role or 'unknown'
  row.reason='当前内核路由推算，不代表该连接建立时或实际逐包出接口。'
  row.evidence[#row.evidence+1]='未重放防火墙处理；透明代理、NAT、socket 绑定接口或后续标记修改可能改变路径。'
  row.evidence[#row.evidence+1]=sourceLocal and '按本机发起连接查询（OUTPUT）' or '按源网段唯一匹配的入口接口查询（FORWARD）'
  row.evidence[#row.evidence+1]='使用协议、源/目标地址与端口'..(packetMark and '及推算数据包标记' or '；未将 ctmark 当作数据包 mark')
  if #choices~=1 then row.evidence[#row.evidence+1]='逻辑接口映射不唯一或未提供，保留实际网络设备名。' end
  if ctentry and ctentry.reply_dst and ctentry.reply_dst~=ctentry.src then row.evidence[#row.evidence+1]='conntrack 存在源地址转换；接口地址不等于已验证公网出口。' end
 end
 for _,c in ipairs(cts) do
  if #out.connections>=96 then break end
  -- Local sockets are collected as proxy outer candidates, not mislabeled LAN devices.
  if not locals[c.src] then
   sourceCount=sourceCount+1
   local row={id=key(c),source='conntrack',device=c.src,target=c.dst..':'..c.dport,protocol=c.proto,src_port=c.sport,dst_port=c.dport,family=c.family,established=c.established}
   if proxyInputs[c.src..'|'..c.sport..'|'..c.proto] then row.status='pending';row.sampled_at=now;row.evidence={};row.reason='与 Mihomo 入站业务连接匹配，不能当成普通直连流量判断外层出口。'
   elseif s.proxy_status and s.proxy_status~='' and s.proxy_status~='not_detected' and s.proxy_status~='disabled' and not s.proxy then row.status='pending';row.sampled_at=now;row.evidence={};row.reason='检测到代理但 API 不可读，无法排除透明代理截获。'
   else infer(row,c,false,c) end;out.connections[#out.connections+1]=row
  end
 end
 queryBudget=8
 local proxy=s.proxy
 out.proxy={status=text(s.proxy_status or 'not_detected'),total=0}
 if type(proxy)=='table' and type(proxy.connections)=='table' then
  out.proxy.status='available';out.proxy.total=#proxy.connections
  for _,c in ipairs(proxy.connections) do
   if #out.connections>=128 then break end
   local m=type(c)=='table' and type(c.metadata)=='table' and c.metadata
   if m and ip(m.sourceIP) then
    local chains={};for i,v in ipairs(array(c.chains)) do if i>8 then break end chains[#chains+1]=text(v) end
    local row={id='proxy:'..text(c.id),source='mihomo',device=ip(m.sourceIP),target=text(m.host)~='' and text(m.host) or text(m.destinationIP),protocol=text(m.network),chains=chains,started_at=text(c.start),family=family(ip(m.sourceIP)),src_port=port(m.sourcePort),dst_port=port(m.destinationPort)}
    local first=chains[1];local isDirect=#chains>0 and first=='DIRECT'
    local proto=(m.network=='tcp' or m.network=='udp') and m.network or nil
    -- Both DIRECT and proxy business connections are redialed locally. Only match
    -- candidate outer tuples, never reuse an inbound client source port.
    local endpoint=text(m.remoteDestination);local h,p=endpoint:match('^%[([%x:]+)%]:(%d+)$');if not h then h,p=endpoint:match('^([%d.]+):(%d+)$') end
    h=ip(h);p=port(p)
    if isDirect and not h then h=ip(m.destinationIP);p=port(m.destinationPort) end
    local matches={}
    if h and p then for _,t in ipairs(cts) do if locals[t.src] and t.dst==h and t.dport==p and (not isDirect or not proto or t.proto==proto) then matches[#matches+1]=t end end end
    if #matches==1 then
     local t=matches[1];infer(row,t,true,t)
     row.evidence[#row.evidence+1]=(isDirect and 'DIRECT 目标' or 'remoteDestination')..'与唯一的本机 conntrack 外层端点候选匹配；未验证 socket 归属／一对一业务关联。'
     row.outer_endpoint=h..':'..p
    else
     row.status='pending';row.evidence={};row.sampled_at=now;row.reason=#matches>1 and '代理／DIRECT 外层存在多条候选连接或复用，不能唯一关联。' or 'API 未提供可匹配的外层端点，或 conntrack 中无对应候选；不复用业务入站源端口。'
    end
    out.connections[#out.connections+1]=row
   end
  end
 end
 for _,r in ipairs(out.connections) do
  local d=deviceMap[r.device];if not d then d={address=r.device,exits={},pending=0,inferred=0,observed=0};deviceMap[r.device]=d;out.devices[#out.devices+1]=d end
  if r.status=='inferred' then d.inferred=d.inferred+1;d.exits[r.exit_device]=true else d.pending=d.pending+1 end
 end
 for _,d in ipairs(out.devices) do local exits={};for name in pairs(d.exits) do exits[#exits+1]=name end;table.sort(exits);d.exits=exits end
 table.sort(out.devices,function(a,b)return a.address<b.address end)
 out.collection={conntrack_records=#cts,route_queries=queries,client_candidate_records=sourceCount,truncated=s.conntrack_truncated==true or #cts>=512 or #out.connections>=128}
 warn('本版未安装包级出接口观测器，不产生“已观测”结果；接口地址、NAT 地址及路由计算均不冒充实际公网出口。')
 if not s.conntrack then warn('conntrack 快照不可读；可选安装 conntrack 工具增强，应用记录不替代连接五元组。') end
 if s.conntrack_truncated then warn('conntrack 快照超出采集上限，连接列表仅覆盖部分样本。') end
 return out
end
return M
