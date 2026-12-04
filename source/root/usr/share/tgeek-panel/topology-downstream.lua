-- Brand-independent, evidence-based downstream hierarchy. No IP/name rules.
-- An AP identity and a wireless station association are separate observations.
local M={}
local function list(v)return type(v)=='table'and v or {}end
local function mac(v)return type(v)=='string'and v:lower():match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$')and v:lower()or nil end
function M.merge(out)
 local map,byMAC={},{}
 for _,n in ipairs(out.nodes)do map[n.id]=n;local m=mac(n.info.mac or n.info.chassis_id);if m then byMAC[m]=byMAC[m]or {};byMAC[m][#byMAC[m]+1]=n end end
 local function capable(n)
  local caps=list(n.info.forwarding_capabilities)
  return n.kind=='wifi'and(n.info.ap_source or n.link=='lldp'and caps.wlan==true)or n.link=='lldp'and(caps.bridge==true or caps.wlan==true)
 end
 local function port(n)
  if map[n.info.switch_port]then return n.info.switch_port end
  if map[n.parent]and map[n.parent].kind=='switch_port'then return n.parent end
  -- Local FDB is useful only when it uniquely supplies one real interface.
  if n.info.local_port and map['if:'..n.info.local_port]then return 'if:'..n.info.local_port end
  if n.link=='lldp'and map[n.parent]and map[n.parent].device then return n.parent end
 end
 local drops={}
 -- A management endpoint is merged only by one exact MAC AND a compatible
 -- observed port. Management subnet equality does not identify an AP.
 for _,n in ipairs(out.nodes)do if capable(n)then
  local peers=byMAC[mac(n.info.mac or n.info.chassis_id)]or {};local endpoint,count
  count=0;for _,c in ipairs(peers)do if c.kind=='client'and not c.info.pve_vm and not c.info.pve_ambiguous and not c.info.ap_association then endpoint=c;count=count+1 end end
  if count==1 and not drops[endpoint.id]then
   local a,b=port(n),port(endpoint)
   if a and b and a==b then
    local seen={};n.info.addresses=list(n.info.addresses)
    for _,v in ipairs(n.info.addresses)do seen[v]=true end
    for _,v in ipairs(list(endpoint.info.addresses))do if not seen[v]and #n.info.addresses<16 then n.info.addresses[#n.info.addresses+1]=v;seen[v]=true end end
    if map[a].kind=='switch_port'then n.info.switch_port=a else n.info.local_port=map[a].device end
    n.info.management_endpoint_merged=true;drops[endpoint.id]=n.id
   end
  end
 end end
 local anchors={}
 for _,n in ipairs(out.nodes)do if capable(n)then local p=port(n);if p then
  local group=map[n.parent];if group and group.kind=='group'and group.parent==p and not n.info.backhaul then n.parent=p;n.link='learned'end
  anchors[p]=anchors[p]or {};anchors[p][#anchors[p]+1]=n
 end end end
 local linked=0
 for _,n in ipairs(out.nodes)do if n.kind=='client'and not drops[n.id]and not n.info.ap_association and not n.info.pve_vm and not n.info.pve_ambiguous and n.link~='wireless'and n.link=='learned'then
  local p=port(n);local candidates=p and anchors[p]or {}
  if #candidates==1 then
   local parent=candidates[1];local safe=true;local cursor=parent;local seen={}
   while cursor and not seen[cursor.id]do if cursor.id==n.id then safe=false;break end;seen[cursor.id]=true;cursor=map[cursor.parent]end
   if safe and parent.id~=n.id and mac(n.info.mac)~=mac(parent.info.mac or parent.info.chassis_id)then
    n.parent=parent.id;n.link='learned';n.info.forwarding_parent=parent.id;n.info.downstream_port=p;n.info.shared_downstream_id=nil;n.info.attachment_pending=nil;n.info.display_switch=nil
    n.info.connection_medium='unresolved';n.evidence='当前唯一端口 FDB 下游与该端口唯一 LLDP/AP 转发设备对应；表示端口下游路径，未证明终端直连或 Wi-Fi 关联'
    linked=linked+1
   end
  elseif #candidates>1 then n.info.forwarding_candidates=#candidates end
 end end
 local kept={}
 for _,n in ipairs(out.nodes)do if not drops[n.id]then if drops[n.parent]then n.parent=drops[n.parent]end;kept[#kept+1]=n end end
 out.nodes=kept
 -- Remove only empty automatic groups; actual switch/AP/port nodes remain.
 for _=1,32 do
  local parents={};for _,n in ipairs(out.nodes)do parents[n.parent or '']=true end
  local nextNodes={};for _,n in ipairs(out.nodes)do if n.kind~='group'or parents[n.id]then nextNodes[#nextNodes+1]=n end end
  if #nextNodes==#out.nodes then break end;out.nodes=nextNodes
 end
 out.capabilities.downstream_roles=true;linked=0;for _,n in ipairs(out.nodes)do if n.info.forwarding_parent then linked=linked+1 end end;out.counts.forwarding_clients=linked
 return out
end
return M
