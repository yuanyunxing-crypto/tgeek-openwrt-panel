-- Passive host network attachment, current default-route candidates and Docker.
-- No per-connection WAN attribution or packet probes.
local M={}
local function obj(v)return type(v)=='table'and v or {}end
local function text(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,120)or ''end
local function dev(v)return type(v)=='string'and #v<=64 and v:match('^[%w_.:@%-]+$')and v or nil end
function M.merge(out,s)
 local map,defaults={},{ }
 for _,n in ipairs(out.nodes)do map[n.id]=n end
 local function add(n)if #out.nodes>=192 then out.partial=true;return nil end;if map[n.id]then return map[n.id]end;map[n.id]=n;out.nodes[#out.nodes+1]=n;return n end
 local function eligible(n)return n and n.kind~='tunnel'and n.kind~='virtual'and n.kind~='bridge'and n.kind~='wifi'and not ({wireguard=true,openvpn=true,gre=true,vxlan=true})[n.info.proto]end
 local function uplink(n,family,tableName,source)
  if not eligible(n)then return end
  n.info.role='uplink';n.info.role_evidence=source..'；仅表示当前上联接口，不是某条连接实际出口';n.info.default_families=n.info.default_families or {};n.info.default_tables=n.info.default_tables or {}
  local function unique(a,v)for _,x in ipairs(a)do if x==v then return end end;a[#a+1]=v end
  unique(n.info.default_families,family);unique(n.info.default_tables,tostring(tableName or 'main'));defaults[n.device]=true
 end
 for _,family in ipairs({'routes4','routes6'})do
  for _,r in ipairs(obj(s[family]))do r=obj(r);local d=dev(r.dev);local n=d and map['if:'..d]
   if (r.dst=='default'or r.dst=='0.0.0.0/0'or r.dst=='::/0')and not r.nh_id and not r.nexthops and (not r.type or r.type=='unicast')then uplink(n,family=='routes4'and 'IPv4'or 'IPv6',r.table,'内核默认路由（包括策略路由表）')end
  end
 end
 -- netifd retains interface routes when an ip implementation has no JSON support.
 for _,n in ipairs(out.nodes)do for _,r in ipairs(obj(n.info.if_routes))do uplink(n,r.family,r.table,'netifd 报告的接口默认路由')end end
 for _,n in ipairs(out.nodes)do if n.info.proto=='pppoe'and not n.info.role then n.info.role='uplink';n.info.role_evidence='netifd PPPoE 上联候选，当前未读到默认路由；不表示某条连接出口'end end
 -- DHCP/neighbor reachability alone is only a logical access hint for a target.
 for _,n in ipairs(out.nodes)do if n.kind=='switch'then
  local matches={}
  for _,d in ipairs(obj(n.info.management_interfaces))do local p=map['if:'..d];if p and not defaults[d]and p.kind~='tunnel'and p.kind~='virtual'then matches[#matches+1]=p.id end end
  if #matches==1 then n.info.management_access=matches[1]end
 end end
 local defaultList={};for d in pairs(defaults)do defaultList[#defaultList+1]=d end;table.sort(defaultList)
 local networks,containers=0,0
 for _,net in ipairs(obj(s.docker))do
  net=obj(net);local id=text(net.Id)
  if id:match('^[a-fA-F0-9]+$')and #id<=64 and networks<4 then
   local driver=text(net.Driver);local options=obj(net.Options);local parent,attachment
   if driver=='bridge'then
    local d=dev(options['com.docker.network.bridge.name']);if not d and net.Name=='bridge'then d='docker0'end
    if not d then d='br-'..id:sub(1,12)end
    if map['if:'..d]then parent='if:'..d end
    attachment='Docker bridge 接入宿主虚拟网桥；按目标、策略路由和代理决定出口，不能固定归属 LAN/WAN'
   elseif driver=='macvlan'or driver=='ipvlan'then
    local d=dev(options.parent);if d and map['if:'..d]then parent='if:'..d end
    attachment=driver..' 的明确 parent 接口关系；不代表每条连接出口'
   elseif driver=='host'then parent='router';attachment='共享宿主网络；内网/外网连接按宿主路由和策略分别选择出口'
   elseif driver=='null'then attachment='Docker none 网络，无外部网络接入'
   else attachment='Docker '..driver..'，未识别下层接口；不推测 LAN/WAN'end
   if parent and map[parent].info then map[parent].info.docker_carrier=true end
   local n=add({id='docker:'..id,parent=parent or 'router',kind='docker_network',label='Docker · '..(text(net.Name)~=''and text(net.Name)or id:sub(1,12)),state='sampled',link=parent and 'membership'or 'logical',evidence=attachment,info={driver=driver,attachment=parent and map[parent].label or '未提供',internal=net.Internal==true,default_candidates=defaultList,sources={'本机 Docker network inspect'}}})
   if n then networks=networks+1
    local ids={};for cid in pairs(obj(net.Containers))do if type(cid)=='string'and cid:match('^[a-fA-F0-9]+$')and #cid<=64 then ids[#ids+1]=cid end end;table.sort(ids)
    for _,cid in ipairs(ids)do
     if containers>=32 then out.partial=true;break end
     local c=obj(net.Containers[cid]);local addresses={}
     for _,a in ipairs({c.IPv4Address or '',c.IPv6Address or ''})do if type(a)=='string'and #a<=64 and a:match('^[%x:./]+$')and a~=''then addresses[#addresses+1]=a end end
     local child=add({id='docker:'..id..':container:'..cid,parent=n.id,kind='container',label=text(c.Name)~=''and text(c.Name)or cid:sub(1,12),state='sampled',link='membership',evidence='Docker 报告此网络的容器端点；非 WAN 出口观测',info={addresses=addresses,driver=driver,default_candidates=defaultList,sources={'本机 Docker 网络端点'}}})
     if child then containers=containers+1 end
    end
   end
  end
 end
 out.counts.docker_networks=networks;out.counts.docker_endpoints=containers;out.counts.nodes=#out.nodes
 out.capabilities.default_routes=s.routes4~=nil or s.routes6~=nil;out.capabilities.docker=networks>0
 out.warnings[#out.warnings+1]='逻辑接入图中的上联来自当前接口默认路由与内核各表默认路由；外部公网地址归属查询默认关闭，本地运营商地址库不依赖外网探测。同一交换机可承载多个 VLAN，不能据此认定为整台交换机的物理上下级。'
 out.warnings[#out.warnings+1]='Docker 自动显示 bridge/host/macvlan/ipvlan 接入关系；默认路由只是候选，访问 LAN 与公网的实际出口取决于目标和策略，不做全局二选一。'
 return out
end
return M
