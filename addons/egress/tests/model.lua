local M=dofile(arg[1]..'/root/usr/share/tgeek-egress/model.lua')
local tests=0
local function eq(a,b,msg) assert(a==b,(msg or '')..' expected '..tostring(b)..' got '..tostring(a));tests=tests+1 end
local function contains(s,x) assert(type(s)=='string' and s:find(x,1,true),tostring(s)..' missing '..x);tests=tests+1 end
local function fixture()
 return {at=1800000000,network={interface={
  {interface='office',l3_device='br-office',proto='static',up=true,['ipv4-address']={{address='192.168.70.1',mask=24}},['ipv6-address']={{address='2001:db8:70::1',mask=64}}},
  {interface='fiber_a',l3_device='ppp-alpha',proto='pppoe',up=true,['ipv4-address']={{address='100.64.7.2',mask=32}},['ipv6-address']={{address='2001:db8:1::2',mask=64}}},
  {interface='uplink_b',l3_device='eth9.84',proto='dhcp',up=true,['ipv4-address']={{address='10.20.30.40',mask=24}}}
 }},links={{ifname='br-office',linkinfo={info_kind='bridge'}},{ifname='wg-hq',linkinfo={info_kind='wireguard'}}},
 routes4='default dev ppp-alpha metric 10\ndefault via 10.20.30.1 dev eth9.84 table 19 metric 20',routes6='default via fe80::1 dev ppp-alpha',
 rules4='0: from all lookup local\n32766: from all lookup main\n32767: from all lookup default',rules6='0: from all lookup local\n32766: from all lookup main',forward4=true,forward6=true,
 remarks={{interface='fiber_a',label='企业线路'}},conntrack='ipv4 2 tcp 6 100 ESTABLISHED src=192.168.70.8 dst=203.0.113.9 sport=55000 dport=443 src=203.0.113.9 dst=100.64.7.2 sport=443 dport=55000 [ASSURED] mark=0 use=1\n'}
end
local s=fixture();local q={};local out=M.build(s,function(args)q[#q+1]=args;return {device='ppp-alpha'}end)
eq(#out.interfaces,3);eq(out.interfaces[2].name,'fiber_a');eq(out.interfaces[2].remark,'企业线路');eq(out.interfaces[2].addresses[1].scope,'本地／私有接口地址');eq(out.interfaces[2].public_egress_ip,false)
eq(#out.default_routes,3);eq(out.default_routes[2].table,'19');eq(out.connections[1].status,'inferred');eq(q[1].iif,'br-office');eq(q[1].sport,55000);eq(q[1].mark,nil);eq(out.observed_supported,false)
-- IPv6 prefixes and canonical addresses.
s=fixture();s.conntrack='ipv6 10 udp 17 90 src=2001:db8:70::8 dst=2001:db8:ffff::9 sport=5000 dport=443 src=2001:db8:ffff::9 dst=2001:db8:70::8 sport=443 dport=5000 [ASSURED] mark=0'
out=M.build(s,function(a)eq(a.family,6);eq(a.iif,'br-office');return {device='ppp-alpha'}end);eq(out.connections[1].status,'inferred')
eq(M.ip('::1'),'0:0:0:0:0:0:0:1');eq(M.ip('1::2::3'),nil);eq(M.ip('1.2.3.4;reboot'),nil);eq(M.ip('999.2.3.4'),nil);eq(M.dev("eth0'$(id)"),nil)
-- ct mark is not packet mark. A configured mask alone must not be used.
s=fixture();s.conntrack=s.conntrack:gsub('mark=0','mark=4096');s.mwan_present=true;s.mwan_mask='0x7000';s.rules4=s.rules4..'\n2001: from all fwmark 0x1000/0x7000 lookup 19'
out=M.build(s,function()error('must not lookup unproven mark')end);eq(out.connections[1].status,'pending');contains(out.connections[1].reason,'不能直接套用')
-- Explicit restore supports only a labeled static inference.
s.iptables4='-A mwan3_hook -j CONNMARK --restore-mark --nfmask 0x7000 --ctmask 0x7000'
out=M.build(s,function(a)eq(a.mark,4096);return {device='eth9.84'}end);eq(out.connections[1].status,'inferred');eq(out.mwan.mask,28672)
-- Competing mark domain is not filled with invented zero bits.
s.rules4=s.rules4..'\n1024: from all fwmark 0x80/0xff lookup 80'
out=M.build(s,function()error('ambiguous marks')end);eq(out.connections[1].status,'pending');contains(out.connections[1].reason,'其他标记域')
-- nft ct->meta rule recognized. Mere ct mark assignment is not restore.
local nft={nftables={{rule={expr={{mangle={key={meta={key='mark'}},value={['&']={{ct={key='mark'}},28672}}}}}}}}}
eq(M.restoreMasks(nft)[28672],true);eq(M.restoreMasks({nftables={{rule={expr={{mangle={key={ct={key='mark'}},value=3}}}}}}})[28672],nil)
-- Proxy candidate path; inbound source port must never become the local socket port.
s=fixture();s.proxy_status='available';s.proxy={connections={{id='one',metadata={sourceIP='192.168.70.8',sourcePort='55000',destinationIP='198.18.0.9',destinationPort='443',network='tcp',remoteDestination='203.0.113.70:8443'},chains={'hk','auto'}}}}
s.conntrack=s.conntrack..'ipv4 2 tcp 6 100 ESTABLISHED src=100.64.7.2 dst=203.0.113.70 sport=40000 dport=8443 src=203.0.113.70 dst=100.64.7.2 sport=8443 dport=40000 [ASSURED] mark=0\n'
out=M.build(s,function(a)eq(a.iif,nil);eq(a.sport,40000);return {device='ppp-alpha'}end)
eq(out.connections[1].status,'pending');eq(out.connections[2].source,'mihomo');eq(out.connections[2].status,'inferred');contains(out.connections[2].evidence[#out.connections[2].evidence],'未验证 socket')
-- Duplicate outer tuples (multiplexing or zones) -> unknown, not a false association.
s.conntrack=s.conntrack..'ipv4 2 tcp 6 100 ESTABLISHED src=100.64.7.2 dst=203.0.113.70 sport=40001 dport=8443 src=203.0.113.70 dst=100.64.7.2 sport=8443 dport=40001 mark=0\n'
out=M.build(s);eq(out.connections[2].status,'pending');contains(out.connections[2].reason,'多条候选')
-- No API / dependency missing: retain pending instead of misclassifying transparent flows.
s=fixture();s.proxy_status='unavailable';out=M.build(s,function()error('no API')end);eq(out.connections[1].status,'pending')
s=fixture();s.conntrack=nil;s.network=nil;s.links=nil;s.routes4=nil;s.rules4=nil;out=M.build(s);eq(#out.connections,0);eq(out.capabilities.conntrack,nil)
-- No default does not mean AP; forwarding disabled never fabricates physical topology.
s=fixture();s.forward4=false;s.forward6=false;s.routes4='';s.routes6='';out=M.build(s,function()return nil end);eq(out.mode.topology,'unknown');eq(out.mode.ipv4_forwarding,false)
-- Tunnel candidate is distinguished from physical ISP uplink.
s=fixture();s.routes4='default dev wg-hq';out=M.build(s);eq(out.interfaces[4].role,'tunnel')
-- Per-sample budget and multiple exits for the same device.
s=fixture();s.conntrack='';for i=1,12 do s.conntrack=s.conntrack..'tcp 6 30 src=192.168.70.8 dst=203.0.113.'..i..' sport='..(40000+i)..' dport=443 src=203.0.113.'..i..' dst=100.64.7.2 sport=443 dport='..(40000+i)..' mark=0\n' end
local count=0;out=M.build(s,function(a)count=count+1;return {device=count%2==0 and 'eth9.84' or 'ppp-alpha'}end);eq(count,8);eq(#out.devices,1);eq(#out.devices[1].exits,2);eq(out.devices[1].pending,4)
-- Duplicate zone entries / overlapping ingress prefixes are never resolved arbitrarily.
s=fixture();s.conntrack=s.conntrack:gsub('mark=0','mark=0 zone=2');out=M.build(s);eq(out.connections[1].status,'pending');contains(out.connections[1].reason,'zone')
s=fixture();s.network.interface[#s.network.interface+1]={interface='overlap',l3_device='br-other',up=true,['ipv4-address']={{address='192.168.70.2',mask=24}}};out=M.build(s);eq(out.connections[1].status,'pending')
-- Inputs are untrusted; malformed entries are ignored safely.
out=M.build({network=true,links={true,'bad'},remarks={true},nft={nftables={true}},proxy={connections={true,'bad'}}});eq(#out.connections,0)
local multi=M.routes('default proto static metric 10\n  nexthop via 10.0.0.1 dev x1 weight 1\n  nexthop via 10.1.0.1 dev x2 weight 1',4);eq(#multi,2);eq(multi[2].device,'x2');eq(multi[1].multipath,true)
print('PASS '..tests..' egress model assertions: generic interfaces, IPv4/IPv6, NAT, no dependencies, proxy ambiguity, nft/iptables restores, mwan marks, budget and unsafe inputs')
