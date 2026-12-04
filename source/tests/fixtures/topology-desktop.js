// Synthetic version of the reported shape: LAN switch/VLANs, 16 clients,
// one WAN, Docker bridge/host/none and a proxy interface. No live credentials.
const nodes=[{id:'router',kind:'router'},
 {id:'lan',kind:'port',parent:'router',device:'ethL',logical:['lan'],info:{role:'access'}},
 {id:'wan',kind:'port',parent:'router',device:'pppW',logical:['wan','wan6'],info:{role:'uplink'}},
 {id:'sw',kind:'switch',parent:'lan'},{id:'group',kind:'group',parent:'lan'},
 {id:'proxy',kind:'tunnel',parent:'router'}];
for(let i=0;i<3;i++)nodes.push({id:'v'+i,kind:'switch_vlan',parent:'sw'},{id:'d'+i,kind:'docker_network',parent:'router',info:{driver:i===0?'bridge':i===1?'host':'null'}});
nodes.push({id:'cups',kind:'container',parent:'d0'});
for(let i=0;i<16;i++)nodes.push({id:'c'+i,kind:'client',parent:'group'});
module.exports={nodes};
