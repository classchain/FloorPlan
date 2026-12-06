// Run with node tests/placement.cjs (no dependencies).
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const events=()=>({on(k,f){this[k]=f},addEventListener(k,f){this[k]=f}});
const node=()=>Object.assign(events(),{style:{},setAttribute(){},append(){},remove(){}});
const elements={},document=Object.assign(events(),{createElementNS:node,getElementById:k=>elements[k]??=node()});
const point=(x,y)=>({x,y,add(q){return point(x+q.x,y+q.y)},subtract(q){return point(x-q.x,y-q.y)}});
const container=node(),map=Object.assign(events(),{getContainer:()=>container,getCenter:()=>({lat:1,lng:2}),hasLayer:()=>true,getZoom:()=>18,options:{crs:{scale:()=>1}},getPanes:()=>({overlayPane:node()}),latLngToLayerPoint:([x,y])=>{assert(Number.isFinite(x+y));return point(y,x)},latLngToContainerPoint:([x,y])=>point(y,x),containerPointToLatLng:q=>({lat:q.y,lng:q.x}),mouseEventToContainerPoint:e=>point(e.x,e.y)});
const window=events(),group={eachLayer(){}},floors=['G','1'].map(key=>({key,rings:[[[0,0],[0,2],[2,0]]]}));
const c=vm.createContext({map,window,document,satellite:{},landGroup:group,spaceGroup:group,L:{Util:{wrapNum:v=>v},DomUtil:{setPosition(){}}},say(){},refreshLists(){},buildings:[{id:'B',floors}]});
const load=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');vm.runInContext(load('dxf-import.js'),c);
const geo=c.parseDxfGeometry('0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n1\n21\n0\n0\nARC\n10\n0\n20\n0\n40\n1\n50\n0\n51\n90\n0\nCIRCLE\n10\n0\n20\n0\n40\n1\n0\nCIRCLE\n10\n0\n20\n0\n40\n2\n0\nENDSEC\n0\nEOF');assert.equal(geo.paths.length,2);assert.equal(c.suggestedFootprint(geo.rings),1);
const code=load('app.js');vm.runInContext(code.slice(code.indexOf('/* Floor-plan placement:')),c);
c.beginFloorPlanPlacement('B','G');c.commitFloorPlanPlacement();assert(!floors[0].planPlacement);
map.click({latlng:{lat:3,lng:4}});const down=(button,x,y)=>container.mousedown({altKey:true,button,x,y,preventDefault(){},stopImmediatePropagation(){}});
down(0,4,3);window.mousemove({altKey:true,x:8,y:5});window.mouseup();down(2,9,5);window.mousemove({altKey:true,x:8,y:6});window.mouseup();c.commitFloorPlanPlacement();
const p=floors[0].planPlacement;assert.equal(p.lon,8);assert.equal(p.lat,5);assert.equal(p.clockwise_deg,90);assert(floors[0].planPlacementConfirmed);assert(!floors[1].planPlacement);
c.beginFloorPlanPlacement('B','1');map.click({latlng:{lat:6,lng:7}});c.commitFloorPlanPlacement();assert(floors[1].planPlacementConfirmed);assert.equal(p,floors[0].planPlacement);
c.beginFloorPlanPlacement('B','G');map.click({latlng:{lat:9,lng:10}});c.cancelFloorPlanPlacement();assert.equal(p,floors[0].planPlacement);console.log('DXF, translation, rotation, independent confirmation and cancel: OK');
