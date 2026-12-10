-- Display-only LAN aggregation. Actual port/AP/PVE evidence always wins.
local M={}
local function list(v)return type(v)=='table'and v or {}end
function M.merge(out,contains)
 local map={};for _,n in ipairs(out.nodes)do map[n.id]=n end
 for _,n in ipairs(out.nodes)do if n.kind=='client'and not n.info.switch_port and not n.info.ap_association and not n.info.pve_vm and not n.info.pve_ambiguous and n.link~='wireless'and n.link~='learned'then
  local access={}
  if map[n.info.subnet_access]then access[n.info.subnet_access]=true end
  for _,dev in ipairs(list(n.info.interfaces))do local p=map['if:'..dev];if p and p.info.role=='access'then access[p.id]=true end end
  local matches={}
  for _,sw in ipairs(out.nodes)do if sw.kind=='switch'and sw.state=='sampled'then
   local p=map[sw.info.management_access]or map[sw.parent]
   if p and p.info.role=='access'and access[p.id]then
    local same=false
    for _,prefix in ipairs(list(p.info.addresses))do
     local management=false;for _,a in ipairs(list(sw.info.addresses))do if contains(prefix,a)then management=true end end
     if management then for _,a in ipairs(list(n.info.addresses))do if contains(prefix,a)then same=true end end end
    end
    if same then matches[#matches+1]=sw end
   end
  end end
  if #matches==1 then
   n.parent=matches[1].id;n.link='subnet';n.info.display_switch=matches[1].id;n.info.attachment_pending=true
   n.evidence='同一 LAN 唯一已发现交换机的临时展示归集；接入端口及有线/无线方式待定位，后续真实 FDB/AP/PVE 数据优先'
  elseif #matches>1 then n.info.display_switch_candidates=#matches end
 end end
 return out
end
-- Reuse the preceding snapshot until fresh link evidence replaces a remembered path.
local function observedParent(n,map,now,maxAge)
 local parent=map[n.parent]
 if not parent or n.info.medium_conflict then return end
 local at=math.max(tonumber(n.info.association_at)or 0,tonumber(n.info.medium_at)or 0,
  tonumber(n.info.switch_fdb_at)or 0,tonumber(n.info.web_fdb_at)or 0,tonumber(n.info.local_fdb_at)or 0)
 local fresh=at>0 and at<=now and now-at<=(maxAge or 90)
 -- A mapped switch port is a confirmed last attachment path even when FDB
 -- alone cannot identify whether an AP or endpoint is downstream.
 local switchPort=map[n.info.switch_port]
 if fresh and switchPort and switchPort.kind=='switch_port' then return nil,'learned' end
 local localPort=type(n.info.local_port)=='string'and map['if:'..n.info.local_port]
 if fresh and n.link=='learned' and localPort then return nil,'learned' end
 if n.link=='wireless' and fresh and (parent.kind=='wifi' or parent.kind=='group' and (parent.info.medium_group or parent.info.medium_ap_pending)) then return 'wireless' end
 if n.link=='learned' and fresh and n.info.connection_medium=='wired' then return 'wired' end
 if n.info.switch_port and fresh and n.info.connection_medium=='wired' then return 'wired' end
end
function M.remember(out,previous)
 if type(previous)~='table' or type(previous.sampled_at)~='number' or previous.sampled_at>out.sampled_at then return out end
 local current,old,devices,infra={},{},{},{}
 local count=0
 for _,n in ipairs(out.nodes)do
  current[n.id]=n
  if n.kind=='client'then count=count+1;devices[n.info.mac or n.id]=n
  elseif n.info.mac then infra[n.info.mac]=true end
 end
 for _,n in ipairs(list(previous.nodes))do
  if type(n)=='table'and type(n.info)=='table'then old[n.id]=n end
 end
 local function restore(parent,child,slots)
  local missing,seen={}, {[child]=true}
  local id=parent
  while id do
   if seen[id]then return false end
   seen[id]=true
   local existing=current[id]
   if existing then id=existing.parent
   else
    local n=old[id]
    if not n or not ({wifi=true,group=true,switch=true,switch_port=true,network_device=true})[n.kind] or #missing>=slots then return false end
    missing[#missing+1]=n;id=n.parent
   end
  end
  for j=#missing,1,-1 do
   local n=missing[j]
   local clone={id=n.id,parent=n.parent,kind=n.kind,label=n.label,state='history_only',link='remembered',
    evidence='上次可定位时的上游节点',info={historic_branch=true,mac=n.info.mac,role=n.info.role}}
   out.nodes[#out.nodes+1]=clone;current[clone.id]=clone
  end
  for id in pairs(seen)do
   local n=current[id]
   if n and (n.kind=='group'or n.kind=='switch')then n.info.historic_branch=true end
  end
  return true
 end
 for _,last in ipairs(list(previous.nodes))do
  if type(last)=='table'and last.kind=='client'and type(last.info)=='table'and last.info.mac and not infra[last.info.mac]then
   local n=devices[last.info.mac]
   local oldMedium,oldLearned=observedParent(last,old,previous.sampled_at,2592000)
   local priorSources=last.info.last_attachment_sources or last.info.medium_sources
   local independent=false
   for _,source in ipairs(list(priorSources))do
    if type(source)=='string'and not source:find('ASUS 客户端表',1,true)then independent=true end
   end
   local savedAt,savedMedium=last.info.last_attachment_at,last.info.last_attachment_medium
   if priorSources and not independent then oldMedium=nil;oldLearned=nil;savedAt=nil;savedMedium=nil end
   local observedAt=math.max(tonumber(last.info.association_at)or 0,tonumber(last.info.medium_at)or 0,
    tonumber(last.info.switch_fdb_at)or 0,tonumber(last.info.web_fdb_at)or 0,tonumber(last.info.local_fdb_at)or 0)
   if observedAt<=0 or observedAt>previous.sampled_at or previous.sampled_at-observedAt>2592000 then observedAt=nil end
   local at=savedAt or ((oldMedium or oldLearned)and observedAt)
   local medium=savedMedium or oldMedium
   local newMedium,newLearned
   if n then newMedium,newLearned=observedParent(n,current,out.sampled_at)end
   -- A wireless client is also learned by the LAN bridge behind its AP.
   -- Require current, independent activity as well as wired port evidence
   -- before letting an AP report and a remaining FDB entry move that client.
   local confirmed=newMedium or newLearned
   if confirmed and medium=='wireless' and newMedium~='wireless'then
    local seen=n.info.medium_at
    confirmed=newMedium=='wired' and n.state=='recent' and type(seen)=='number'
     and seen>at and seen<=out.sampled_at and out.sampled_at-seen<=90
   end
   if type(at)=='number' and at<=out.sampled_at and not confirmed and (n or count<96)then
    local id=n and n.id or last.id
    local slots=192-#out.nodes-(n and 0 or 1)
    if slots>=0 and restore(last.parent,id,slots)then
     if not n then
      n={id=id,kind='client',label=last.label,state='history_only',info={mac=last.info.mac,addresses=list(last.info.addresses)}}
      out.nodes[#out.nodes+1]=n;devices[last.info.mac]=n;current[id]=n;count=count+1
     end
     n.parent=last.parent;n.link='remembered';n.evidence='上次接入依据：保留最后一次已确认的父节点和接入方式，直到发现新的近期有效证据'
     n.info.last_attachment_at=at;n.info.last_attachment_medium=medium
     n.info.last_attachment_sources=last.info.last_attachment_sources or last.info.medium_sources
     n.info.attachment_pending=nil
    end
   end
  end
 end
 return out
end

-- Finalize after all association sources, including sources that add clients.
function M.finalizeClients(out,contains)
 local map,remove={},{}
 for _,n in ipairs(out.nodes)do map[n.id]=n end
 local host=map.router
 local address=host.kind=='hypervisor'and host.info.management_address
 local prefix=address and address..(address:find(':',1,true)and '/128'or '/32')
 for _,n in ipairs(out.nodes)do if n.kind=='client'then
  local i=n.info
  local duplicate=false
  if prefix and (not host.info.management_mac or not i.mac or host.info.management_mac==i.mac)then
   for _,value in ipairs(list(i.addresses))do if contains(prefix,value)then duplicate=true;break end end
  end
  local active=n.state=='recent'or n.state=='associated'or n.state=='associated_unverified'or
   n.link~='remembered' and (type(i.medium_at)=='number'and i.medium_at<=out.sampled_at and out.sampled_at-i.medium_at<=90 or
   i.ap_association and type(i.association_at)=='number'and i.association_at<=out.sampled_at and out.sampled_at-i.association_at<=90)
  local lease=i.lease_until==0 or type(i.lease_until)=='number'and i.lease_until>out.sampled_at
  if duplicate then remove[n.id]='router'
  elseif not active then
   if n.link=='remembered' then
    if lease or i.static_binding then n.state='history_only'
    else remove[n.id]=n.parent or 'router' end
   elseif lease or i.static_binding then
    n.state=lease and 'lease_only'or 'static_only'
    local parent=map[n.parent]
    if parent and parent.kind=='group'then parent.info.lease_group=true end
   else remove[n.id]=n.parent or 'router' end
  end
 end end
 local kept={}
 local counts=out.counts
 counts.clients=0;counts.medium_wired=0;counts.medium_wireless=0;counts.medium_unknown=0;counts.forwarding_clients=0
 for _,n in ipairs(out.nodes)do if not remove[n.id]then
  local parent=n.parent;local seen={}
  while remove[parent]and not seen[parent]do seen[parent]=true;parent=remove[parent]end
  n.parent=(parent==n.id or seen[parent])and 'router'or parent
  kept[#kept+1]=n
  if n.kind=='client'then
   counts.clients=counts.clients+1
   local medium=n.info.connection_medium
   local key='medium_'..((medium=='wireless'or medium=='wired')and medium or 'unknown')
   counts[key]=counts[key]+1
   if n.info.forwarding_parent then counts.forwarding_clients=counts.forwarding_clients+1 end
  end
 end end
 -- Remove empty automatic groups left after inactive clients are dropped.
 local changed=true
 while changed do
  changed=false;local children={}
  for _,n in ipairs(kept)do if n.parent then children[n.parent]=true end end
  local compact={}
  for _,n in ipairs(kept)do
   local emptyHistory=n.info and n.info.historic_branch and n.state=='history_only' and not children[n.id]
   if n.kind=='group'and not children[n.id] or emptyHistory then changed=true
   else compact[#compact+1]=n end
  end
  kept=compact
 end
 out.nodes=kept;counts.nodes=#kept
 return out
end
return M
