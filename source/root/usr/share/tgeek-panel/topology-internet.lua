-- WAN inventory and dated HTTPS check results. No connection attribution.
local M={}
local function list(v)return type(v)=='table'and v or {}end
local function clean(v)return type(v)=='string'and #v<=128 and not v:find('[%z\1-\31\127]')and v or nil end
local function device(v)return clean(v)and #v<=64 and v:match('^[%w_.:@%-]+$')and v or nil end
local function keys(t)local a={};for k in pairs(t)do a[#a+1]=k end;table.sort(a);return a end
local function ip(v)
 if not clean(v)or #v>45 then return nil end
 if v:find(':',1,true)then return v:match('^[%x:]+$')and v or nil end
 local a,b,c,d=v:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
 return a and tonumber(a)<256 and tonumber(b)<256 and tonumber(c)<256 and tonumber(d)<256 and v or nil
end
local tunnels={wireguard=true,openvpn=true,tun=true,tap=true,gre=true,gretap=true,ipip=true,sit=true,vxlan=true,vti=true,vti6=true,ip6gre=true}
function M.inventory(network,routes4,routes6,links)
 local all,kinds,host6={},{},{}
 for _,l in ipairs(list(links))do if type(l)=='table'and device(l.ifname)then kinds[l.ifname]=list(l.linkinfo).info_kind end end
 local function record(d,f)
  local key=d..'/'..f
  if not all[key]then all[key]={device=d,family=f,_names={},_addresses={},_delegated={},_routes={},_up=false,_down=false,default_route=false}end
  return all[key]
 end
 local function route(r,f,source,fallback)
  if type(r)~='table'then return end
  local d=device(r.dev)or fallback
  if not d or tunnels[kinds[d]]or r.nh_id or r.nexthops or r.type and r.type~='unicast'then return end
  local default=r.dst=='default'or r.dst=='0.0.0.0/0'or r.dst=='::/0'or tonumber(r.mask)==0 and(r.target=='0.0.0.0'or r.target=='::')
  if default then local x=record(d,f);x.default_route=true;x._routes[source..':'..tostring(clean(r.table)or tonumber(r.table)or 'main')..':'..(ip(r.gateway)or ip(r.nexthop)or '')..':'..tostring(tonumber(r.metric)or '')]=true end
 end
 local blocked={}
 for _,v in ipairs(list(list(network).interface))do if type(v)=='table'then
  if v.up==true then
   for _,a in ipairs(list(v['ipv6-address']))do if type(a)=='table'and ip(a.address)and a.address:find(':',1,true)then host6[a.address]=true end end
   for _,prefix in ipairs(list(v['ipv6-prefix-assignment']))do local a=type(prefix)=='table'and list(prefix['local-address']);if a and ip(a.address)and a.address:find(':',1,true)then host6[a.address]=true end end
  end
  local d=device(v.l3_device)or device(v.device)
  if d and(tunnels[v.proto]or tunnels[kinds[d]])then blocked[d]=true
  elseif d then
   for _,f in ipairs({4,6})do
    local field=f==4 and 'ipv4-address'or 'ipv6-address';local addresses={}
    for _,a in ipairs(list(v[field]))do if type(a)=='table'and ip(a.address)and (f==6)==(a.address:find(':',1,true)~=nil)and #addresses<16 then
     local mask=tonumber(a.mask);addresses[#addresses+1]=a.address..(mask and mask%1==0 and mask>=0 and mask<=(f==4 and 32 or 128)and '/'..mask or '')
    end end
    local delegated={}
    if f==6 then for _,prefix in ipairs(list(v['ipv6-prefix']))do if type(prefix)=='table'and ip(prefix.address)and prefix.address:find(':',1,true)then
     local mask=tonumber(prefix.mask);if mask and mask>=1 and mask<=128 and mask%1==0 and #delegated<16 then delegated[#delegated+1]=prefix.address..'/'..mask end
    end end end
    local relevant=#addresses>0 or #delegated>0 or f==6 and v.proto=='dhcpv6'or f==4 and v.proto=='pppoe'
    for _,r in ipairs(list(v.route))do if type(r)=='table'and tonumber(r.mask)==0 and r.target==(f==4 and '0.0.0.0'or '::')then relevant=true;route(r,f,'netifd',d)end end
    if relevant then local x=record(d,f);if v.proto=='pppoe'then x._candidate=true end;if clean(v.interface)then x._names[v.interface]=true end
     for _,a in ipairs(addresses)do x._addresses[a]=true end
     for _,prefix in ipairs(delegated)do x._delegated[prefix]=true end
     if v.up==true then x._up=true elseif v.up==false then x._down=true end
    end
   end
  end
 end end
 for _,r in ipairs(list(routes4))do route(r,4,'kernel')end
 for _,r in ipairs(list(routes6))do route(r,6,'kernel')end
 local out={}
 for _,key in ipairs(keys(all))do local x=all[key]
  -- Addresses on a LAN alone are not an Internet uplink.
  if not blocked[x.device]and(x.default_route or x._candidate)then
   x.logical=keys(x._names);x.addresses=keys(x._addresses);x.delegated_prefixes=keys(x._delegated);x.routes=keys(x._routes)
   x.source_addresses={};for _,a in ipairs(x.addresses)do x.source_addresses[#x.source_addresses+1]=a:match('^([^/]+)')end
   -- IPv6 PPP uplinks may only have link-local addresses. Linux can select
   -- a global address assigned elsewhere on this router for the bound request.
   if x.family==6 then for _,a in ipairs(keys(host6))do if #x.source_addresses<64 then x.source_addresses[#x.source_addresses+1]=a end end end
   if x._up then x.up=true elseif x._down then x.up=false end
   x.signature=key..'|'..table.concat(x.logical,',')..'|'..table.concat(x.addresses,',')..'|'..table.concat(x.routes,',')..'|'..tostring(x.up)..'|'..table.concat(x.source_addresses,',')..'|'..table.concat(x.delegated_prefixes,',')
   x.status=x.up==false and 'link_down'or not x.default_route and 'no_route'or 'not_checked'
   x._names=nil;x._addresses=nil;x._delegated=nil;x._routes=nil;x._up=nil;x._down=nil;x._candidate=nil
   if #out<64 then out[#out+1]=x end
  end
 end
 return out
end
local statuses={online=true,failed=true,unavailable=true,no_address=true,pending=true,stale=true}
function M.combine(current,checks,now)
 local out={};for k,v in pairs(current)do out[k]=v end
 if current.up==false or not current.default_route then return out end
 for _,c in ipairs(list(list(checks).interfaces))do if type(c)=='table'and c.signature==current.signature and c.status=='pending'and not c.checked_at and type(checks.sampled_at)=='number'and now>=checks.sampled_at and now-checks.sampled_at<=120 then out.status='pending';out.reason=clean(c.reason);break
 elseif type(c)=='table'and c.signature==current.signature and statuses[c.status]and type(c.checked_at)=='number'and now>=c.checked_at then
  out.status=now-c.checked_at>120 and 'stale'or c.status;out.checked_at=c.checked_at
  for _,key in ipairs({'reason','source','owner','owner_source','owner_basis'})do out[key]=clean(c[key])end
  for _,key in ipairs({'public_ip','local_ip','owner_address'})do out[key]=ip(c[key])end
  for _,key in ipairs({'asn','owner_at'})do out[key]=type(c[key])=='number'and c[key]or nil end
  break
 end end
 return out
end
function M.enrich(out,network,routes4,routes6,links,checks)
 local rows=M.inventory(network,routes4,routes6,links)
 local ok,operators=pcall(dofile,'/usr/share/tgeek-panel/topology-operator.lua')
 if ok and type(operators)=='table'and type(operators.enrich)=='function'then
  local enriched=pcall(operators.enrich,rows,out.sampled_at);out.capabilities.local_operator=enriched and operators.available or false
 else out.capabilities.local_operator=false end
 local by={};for _,r in ipairs(rows)do by[r.device]=by[r.device]or {};by[r.device][#by[r.device]+1]=M.combine(r,checks,out.sampled_at)end
 for _,n in ipairs(out.nodes)do if n.info.role=='uplink'and by[n.device]then n.info.internet_links=by[n.device]end end
 out.capabilities.internet_inventory=true
 return out
end
M.ip=ip
return M
