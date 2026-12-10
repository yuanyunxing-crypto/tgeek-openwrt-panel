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
 local wirelessAt=math.max(tonumber(n.info.association_at)or 0,tonumber(n.info.medium_at)or 0)
 local wirelessFresh=wirelessAt>0 and wirelessAt<=now and now-wirelessAt<=(maxAge or 90)
 -- A fresh station association is stronger than a terminal MAC learned by
 -- the LAN bridge or switch behind its AP.
 if wirelessFresh and (n.info.connection_medium=='wireless' or n.link=='wireless') then
  if n.link=='wireless' and (parent.kind=='wifi' or parent.kind=='group' and (parent.info.medium_group or parent.info.medium_ap_pending)) then return 'wireless' end
  return nil,'wireless'
 end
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
     if last.info.confirmed_terminal_port_id then n.info.last_attachment_terminal_port_id=last.info.confirmed_terminal_port_id end
     n.info.attachment_pending=nil
     if medium=='wireless' and type(out.ap_sources)=='table' then
      for _,source in ipairs(out.ap_sources)do if source.state=='unavailable' then
       n.info.wireless_source_state='unavailable';n.info.wireless_source_reason=source.reason
       n.info.wireless_last_confirmed_at=at
       n.evidence='无线链路上次确认于 '..(os.date and os.date('%Y/%m/%d %H:%M:%S',at)or tostring(at))..'；本轮 AP/AC 源不可用，保留最后确认的 AP/Mesh 路径；FDB 不覆盖无线接入'
       break
      end end
     end
    end
   end
  end
 end
 -- Early replacement cleanup is restricted to explicitly configured terminal
 -- ports, complete samples, current FDB evidence for the replacement MAC, and
 -- two consecutive observations. Shared/infrastructure ports never opt in.
 if out.partial~=true and previous.partial~=true then
  local currentByMac={};for mac,n in pairs(devices)do currentByMac[mac]=n end
  for _,last in ipairs(list(previous.nodes))do
   if type(last)=='table'and last.kind=='client'and type(last.info)=='table'and last.info.mac
     and last.info.confirmed_terminal_port==true and type(last.info.confirmed_terminal_port_id)=='string' then
    local oldNode=currentByMac[last.info.mac];local oldInfo=oldNode and oldNode.info or {}
    if oldNode then
     for _,key in ipairs({'terminal_replacement_candidate','terminal_replacement_samples','terminal_replacement_at','terminal_replacement_evidence','terminal_replaced_by','confirmed_terminal_port','confirmed_terminal_port_id'})do
      if oldInfo[key]==nil and last.info[key]~=nil then oldInfo[key]=last.info[key]end
     end
    end
    if oldNode and not oldInfo.static_binding and not oldInfo.is_static then
     local function currentFdb(at)return type(at)=='number'and at<=out.sampled_at and out.sampled_at-at<=90 end
     local oldFdb=currentFdb(oldInfo.switch_fdb_at)or currentFdb(oldInfo.local_fdb_at)or currentFdb(oldInfo.web_fdb_at)
     local oldActive=oldNode.state=='recent'or oldNode.state=='associated'or oldNode.state=='associated_unverified'
       or oldInfo.ap_association and currentFdb(oldInfo.association_at)
       or oldInfo.connection_medium=='wireless' and currentFdb(oldInfo.medium_at)
       or tonumber(oldInfo.rx_rate)and oldInfo.rx_rate>0 or tonumber(oldInfo.tx_rate)and oldInfo.tx_rate>0
     local candidate
     local portNode=current[last.info.confirmed_terminal_port_id];local terminalPortSafe=portNode and portNode.kind=='switch_port'and portNode.info.confirmed_terminal_port==true
     local currentMacs=0
     if terminalPortSafe then
      for _,item in ipairs(out.nodes)do
       if item.parent==portNode.id and item.kind~='client'then terminalPortSafe=false end
       if item.kind=='client'and item.info.switch_port==portNode.id and currentFdb(item.info.switch_fdb_at)then currentMacs=currentMacs+1 end
      end
      if currentMacs~=1 then terminalPortSafe=false end
     end
     local function previousFdb(at)return type(at)=='number'and at<=previous.sampled_at and previous.sampled_at-at<=90 end
     local oldAbsentPrevious=not previousFdb(last.info.switch_fdb_at)and not previousFdb(last.info.local_fdb_at)and not previousFdb(last.info.web_fdb_at)
     if not oldFdb and not oldActive and terminalPortSafe and oldAbsentPrevious then
      for mac,n in pairs(currentByMac)do
       if mac~=last.info.mac and n.info.confirmed_terminal_port==true
         and n.info.switch_port==last.info.confirmed_terminal_port_id
         and type(n.info.switch_fdb_at)=='number'and n.info.switch_fdb_at<=out.sampled_at and out.sampled_at-n.info.switch_fdb_at<=90
         and n.info.connection_medium~='wireless' and not n.info.ap_association and not infra[mac]
         and n.state~='history_only'and n.state~='static_only'and n.state~='lease_only' then
        local prior=old[n.id]
        if prior and type(prior.info)=='table'and prior.info.confirmed_terminal_port==true
          and prior.info.connection_medium~='wireless'and not prior.info.ap_association and prior.link~='wireless'
          and prior.info.switch_port==last.info.confirmed_terminal_port_id
          and type(prior.info.switch_fdb_at)=='number'and prior.info.switch_fdb_at<=previous.sampled_at
          and previous.sampled_at-prior.info.switch_fdb_at<=90 then candidate=n;break end
       end
      end
     end
     if candidate then
      local previousCount=oldInfo.terminal_replacement_candidate==candidate.info.mac and tonumber(oldInfo.terminal_replacement_samples)or 0
      oldInfo.terminal_replacement_candidate=candidate.info.mac
      oldInfo.terminal_replacement_samples=previousCount+1
      oldInfo.terminal_replacement_at=out.sampled_at
      oldInfo.terminal_replacement_evidence='连续完整采样确认新 MAC 位于同一人工确认终端口；旧 MAC 无当前 FDB/AP/在线证据'
      if oldInfo.terminal_replacement_samples>=2 then oldInfo.terminal_replaced_by=candidate.info.mac end
     else
      oldInfo.terminal_replacement_candidate=nil;oldInfo.terminal_replacement_samples=nil;oldInfo.terminal_replaced_by=nil
     end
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
  elseif i.terminal_replaced_by and not i.static_binding and not i.is_static and not active then remove[n.id]=n.parent or 'router'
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
