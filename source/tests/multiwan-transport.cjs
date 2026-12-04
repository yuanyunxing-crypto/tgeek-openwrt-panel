const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const {normalizeNodes,layoutNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {normalizeNodes,layoutNodes};')();
const nodes=[{id:'router',kind:'router',info:{}},{id:'if:uplinkPCI',parent:'router',device:'uplinkPCI',kind:'port',info:{physical:true,carrier_role:true,role:'uplink'}},{id:'if:office',parent:'router',device:'office',logical:['inside'],kind:'port',info:{role:'access',physical_ports:['office']}}];
for(const vid of [13,17,23]){
 nodes.push({id:'if:tag'+vid,parent:'if:uplinkPCI',device:'tag'+vid,kind:'vlan',lower:'uplinkPCI',info:{vlan:vid,carrier_devices:['uplinkPCI'],physical_ports:['uplinkPCI']}});
 nodes.push({id:'if:dial'+vid,parent:'if:tag'+vid,device:'dial'+vid,kind:'port',logical:['line'+vid],info:{role:'uplink',transport_vlans:[vid],carrier_devices:['uplinkPCI'],physical_ports:['uplinkPCI'],internet_links:[{device:'dial'+vid,family:4,up:true,default_route:true}]}});
}
for(let i=0;i<57;i++)nodes.push({id:'c'+i,parent:'if:office',kind:'client',info:{addresses:['192.0.2.'+(i+2)]}});
const snapshot={status:'ok',sampled_at:Date.now()/1000,nodes};
for(const logical of [true,false]){const layout=layoutNodes(normalizeNodes(snapshot),'',false,new Map(),1380,false,logical);for(const vid of [13,17,23]){assert.equal(layout.map.get('if:tag'+vid).parent,'if:uplinkPCI');assert.equal(layout.map.get('if:dial'+vid).parent,'if:tag'+vid);assert.equal(layout.map.get('view:upstream:if:dial'+vid).parent,'if:dial'+vid);}assert.equal(layout.nodes.filter(n=>n.kind==='client').length,57);}
const prefix=fs.readFileSync(__dirname+'/topology.cjs','utf8').split('const snapshot=')[0];
const run=new Function('require','__dirname','snapshot','assert',prefix.replace("const fs=require('fs'),assert=require('assert/strict');","const fs=require('fs');")+`
 let direct=0,rpc=0,broken=false;
 const api={exec_direct:async(path,args,type)=>{direct++;assert.equal(type,'json');if(broken)throw Error('CGI unavailable');return snapshot;},exec:async()=>{rpc++;return {code:0,stdout:JSON.stringify(snapshot)};}};
 const component=new Function('baseclass','fs','poll','E','document',source)({extend:x=>x},api,{add(){}},E,document);
 return (async()=>{component.render();await component.startup;assert.equal(direct,1);assert.equal(rpc,0);assert(component.layout);broken=true;component.lastAttempt=0;await component.refresh();assert.equal(rpc,1);assert(component.layout);const top=120,left=80;component.viewport.scrollTop=top;component.viewport.scrollLeft=left;component.lastAttempt=0;await component.refresh();assert.equal(component.viewport.scrollTop,top);assert.equal(component.viewport.scrollLeft,left);})();`);
run(require,__dirname,snapshot,assert).then(()=>console.log('PASS: 57-client synthetic multi-VLAN/multi-WAN renders all branches in logical/physical views, CGI direct and RPC fallback, refresh pan preserved; no native browser claim')).catch(e=>{console.error(e);process.exitCode=1;});
