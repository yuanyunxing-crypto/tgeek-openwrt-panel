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
return M
