const fs=require('fs'),assert=require('assert/strict'),p=require('path');
const root=p.join(__dirname,'../root');
const source=fs.readFileSync(root+'/www/luci-static/resources/view/tgeek/dashboard.js','utf8');
const menu=JSON.parse(fs.readFileSync(root+'/usr/share/luci/menu.d/tgeek-dashboard.json'));
assert.equal(menu['admin/tgeek'].order,1);
assert.deepEqual(menu['admin/tgeek'].depends.acl,['tgeek-panel']);
assert.equal(menu['admin/tgeek'].action.path,'tgeek/dashboard');
assert.ok(!fs.existsSync(root+'/www/luci-static/resources/view/status/include/15_tgeek_temperature.js'));
const acl=JSON.parse(fs.readFileSync(root+'/usr/share/rpcd/acl.d/tgeek-panel.json'));
assert.deepEqual(acl['tgeek-panel'].read.file['/usr/libexec/tgeek-panel-hardware'],['exec']);
assert.ok(!acl['tgeek-panel'].write);
let polls=[],requests=0,rendered=0;
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children,dataset:{},isConnected:true,replaceChildren(){},replaceWith(){}});
const page=new Function('view','fs','poll','panel','E','document','topology',source)(
 {extend:x=>x},{exec:async path=>{requests++;assert.equal(path,'/usr/libexec/tgeek-panel-hardware');return {code:0,stdout:JSON.stringify({cpu:'Test CPU',threads:4,cores:4,disks:[{model:'SSD Test',name:'sda',bytes:64000000000,bus:'SATA / ATA',kind:'固态'}]})};}},
 {add:(fn,n)=>polls.push([fn,n])},{load:async()=>({output:'test'}),updateHardware(){},renderExtras:()=>[],diskDetails:()=>E('div',{},[]),render:()=>{rendered++;return E('div',{},[]);}},E,{body:{classList:{add(){}}},hidden:false},{render:()=>E('section',{},[])});
(async()=>{
 const data=await page.load();assert.equal(requests,0);assert.deepEqual(data[1],{});
 const tree=page.render(data);assert.equal(tree.attrs.class,'tgeek-dashboard tgeek-layout-compact');assert.equal(rendered,1);assert.equal(polls[0][1],15);
 await Promise.resolve();await Promise.resolve();assert.equal(requests,1,'hardware discovery starts after dashboard construction');
 await polls[0][0]();assert.equal(rendered,1,'detached dashboard does not poll');
 assert.equal(page.handleSave,null);console.log('PASS: dedicated authenticated route, read-only inventory ACL, no old include, inventory and detached poll');
})();
