'use strict';
const map=L.map('map',{doubleClickZoom:false}).setView([32.4,53.7],5);const osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,attribution:'© OpenStreetMap contributors'});const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'});osm.addTo(map);L.control.layers({'نقشه OSM':osm,'تصویر ماهواره‌ای':satellite}).addTo(map);
const landGroup=L.featureGroup().addTo(map),spaceGroup=L.featureGroup().addTo(map);let lands=[],spaces=[],selected=null,snapOn=true,mode=null,drawTarget=null,placingDxf=null,placingCsv=null;const status=document.getElementById('status'),say=s=>status.textContent=s;
map.pm.setGlobalOptions({snappable:true,snapDistance:15,allowSelfIntersection:false});map.pm.addControls({position:'topleft',drawMarker:false,drawCircle:false,drawCircleMarker:false,drawRectangle:false,drawPolyline:false,drawPolygon:false,drawText:false,editMode:false,dragMode:false,rotateMode:false,removalMode:false});
const dlg=document.getElementById('dialog'),content=document.getElementById('dialogContent');function show(html){content.innerHTML=html;dlg.classList.remove('hidden')}function close(){dlg.classList.add('hidden')}document.getElementById('closeDialog').onclick=close;
function methodDialog(kind){mode=kind;const label=kind==='land'?'زمین':'فضا';show(`<h3>ثبت ${label} جدید</h3><p>روش ورود هندسه را انتخاب کنید:</p><div class="choice" data-method="draw"><b>1. ترسیم روی نقشه</b><p class="hint">ترسیم دستی با ابزار Snap و ویرایش vertex</p></div><div class="choice" data-method="dxf"><b>2. ورود فایل DXF</b><p class="hint">فایل CAD با ابعاد واقعی؛ سپس تعیین موقعیت تقریبی روی نقشه</p></div><div class="choice" data-method="csv"><b>3. ورود CSV</b><p class="hint">مختصات جغرافیایی طول و عرض جغرافیایی</p></div>`);content.querySelectorAll('[data-method]').forEach(el=>el.onclick=()=>{const m=el.dataset.method;close();if(m==='draw'){drawTarget=kind;map.pm.enableDraw('Polygon',{snappable:snapOn,finishOn:'dblclick'});say(`ترسیم ${label} فعال؛ دوبار کلیک یا Esc برای پایان.`);}if(m==='dxf'){show('<h3>تنظیم ورود DXF</h3><p>واحد ترسیم فایل CAD را مشخص کنید؛ فایل پس از خواندن به‌صورت پیش‌نمایش متصل به نشانگر نمایش داده می‌شود.</p><label>واحد فایل <select id="dxfUnitSelect"><option value="1">متر</option><option value="0.01">سانتی‌متر</option><option value="0.001">میلی‌متر</option></select></label><p><button id="chooseDxfFile">انتخاب فایل DXF</button></p>');document.getElementById('chooseDxfFile').onclick=()=>{dxfUnit=Number(document.getElementById('dxfUnitSelect').value);close();document.getElementById('dxfFile').click();};}if(m==='csv')document.getElementById('csvFile').click();});}
function addLayer(layer,kind,record){const group=kind==='land'?landGroup:spaceGroup;layer.addTo(group);layer._kind=kind;layer._record=record;layer.on('click',()=>select(layer));layer.pm.enable({snappable:snapOn});select(layer);}
function select(layer){if(selected&&selected.setStyle)selected.setStyle({color:selected._kind==='land'?'#2875b9':'#159b72',weight:2});selected=layer;if(layer?.setStyle)layer.setStyle({color:'#ff8b22',weight:3});}
map.on('pm:create',e=>{const layer=e.layer;const kind=drawTarget||mode||'land';drawTarget=null;mode=null;let record;if(kind==='land'){record={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer};lands.push(record);addLayer(layer,'land',record);refreshLists();say('زمین ثبت شد.');}else{record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,landIds:[]};spaces.push(record);addLayer(layer,'space',record);refreshLists();say('هندسه فضا ثبت شد.');}});
function refreshLists(){const ll=document.getElementById('landList'),sl=document.getElementById('spaceList');ll.innerHTML=lands.length?lands.map(l=>`<div class="list-item" data-land="${l.id}">${l.name}</div>`).join(''):'هنوز زمینی ثبت نشده است.';sl.innerHTML=spaces.length?spaces.map(s=>`<div class="list-item" data-space="${s.id}">${s.name}${s.landIds?.length?` <small>(${s.landIds.join(', ')})</small>`:''}</div>`).join(''):'هنوز فضایی ثبت نشده است.';ll.querySelectorAll('[data-land]').forEach(el=>el.onclick=()=>focusRecord(lands.find(x=>x.id===el.dataset.land)));sl.querySelectorAll('[data-space]').forEach(el=>el.onclick=()=>focusRecord(spaces.find(x=>x.id===el.dataset.space)));}
function focusRecord(r){if(r?.layer){select(r.layer);map.fitBounds(r.layer.getBounds(),{padding:[40,40]});}}
function spaceDialog(){if(!lands.length){show('<h3>ثبت فضا</h3><p>هنوز زمینی ثبت نشده است. فضا می‌تواند بدون زمین نیز ثبت شود؛ برای هندسه مستقل از ترسیم یا DXF/CSV استفاده کنید.</p><div class="row"><button id="independent">ثبت فضای مستقل</button><button id="linkLand">انتخاب زمین</button></div>');document.getElementById('independent').onclick=()=>{close();methodDialog('space')};document.getElementById('linkLand').onclick=()=>{close();spaceLandDialog()};return;}spaceLandDialog();}
function spaceLandDialog(){show(`<h3>ثبت فضا</h3><p>یک یا چند زمین را انتخاب کنید. انتخاب چندگانه با Ctrl در لیست نیز قابل انجام است.</p><div class="selection-box">${lands.map(l=>`<label><input type="checkbox" value="${l.id}"> ${l.name}</label>`).join('')}</div><p class="hint">اگر فضا برابر یک زمین یا مجموعه زمین‌های کامل است، انتخاب کنید. اگر محدوده بخشی از زمین‌هاست، ترسیم یا DXF را انتخاب کنید.</p><div class="row"><button id="reuse">ثبت فضا بر اساس زمین(ها)</button><button id="partial">هندسه جزئی / دستی</button><button id="independentSpace">فضای مستقل</button></div>`);document.getElementById('reuse').onclick=()=>{const ids=[...content.querySelectorAll('input:checked')].map(x=>x.value);if(!ids.length){say('برای این روش حداقل یک زمین انتخاب کنید.');return;}close();const chosen=lands.filter(l=>ids.includes(l.id));createSpaceFromLands(chosen);};document.getElementById('partial').onclick=()=>{close();methodDialog('space')};document.getElementById('independentSpace').onclick=()=>{close();methodDialog('space')};}
function createSpaceFromLands(chosen){const group=L.featureGroup(),bounds=[];chosen.forEach(l=>{const copy=L.polygon(l.layer.getLatLngs(),{color:'#159b72',weight:2});group.addLayer(copy);bounds.push(l.layer.getBounds());});const merged=L.featureGroup(group.getLayers());const layer=L.featureGroup(chosen.map(l=>L.polygon(l.layer.getLatLngs(),{color:'#159b72',weight:2})));const record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer:layer,landIds:chosen.map(x=>x.id)};spaces.push(record);spaceGroup.addLayer(layer);layer.on('click',()=>select(layer));refreshLists();map.fitBounds(layer.getBounds(),{padding:[30,30]});say(`فضا با ارتباط به ${chosen.length} زمین ثبت شد (هندسه زمین‌ها به‌عنوان اجزای فضا).`);}
// DXF is parsed into closed CAD rings. The selected ring follows the pointer
// and is anchored by its centroid, matching the Main-1 import interaction.
let preview=null, dxfRings=[], dxfUnit=1, activeDxfRing=0;
function cadPointToLatLng(point, origin, unit){
  const zoom=map.getZoom(), center=map.project(origin,zoom);
  const metersPerPixel=(Math.cos(origin.lat*Math.PI/180)*2*Math.PI*6378137)/(256*Math.pow(2,zoom));
  return map.unproject(L.point(center.x+(point[0]*unit)/metersPerPixel,center.y-(point[1]*unit)/metersPerPixel),zoom);
}
function polygonLatLngs(layer){
  const raw=layer.getLatLngs();
  // DXF boundaries are simple outer rings; keep this helper tolerant of Leaflet's nesting.
  let ring=raw;while(Array.isArray(ring)&&ring.length&&Array.isArray(ring[0]))ring=ring[0];
  return Array.isArray(ring)?ring:[];
}
function nearestSnapOffset(points){
  if(!snapOn)return null;
  const candidates=[];
  for(const rec of lands){
    const ring=polygonLatLngs(rec.layer);if(ring.length<2)continue;
    const target=ring.map(ll=>map.latLngToLayerPoint(ll));
    // Vertex-to-vertex has priority over vertex-to-edge.
    for(let i=0;i<points.length;i++){
      const source=map.latLngToLayerPoint(points[i]);
      for(const q of target){const d=source.distanceTo(q);if(d<=15)candidates.push({dx:q.x-source.x,dy:q.y-source.y,d,priority:0});}
      for(let j=0;j<target.length;j++){
        const a=target[j],b=target[(j+1)%target.length],vx=b.x-a.x,vy=b.y-a.y,len2=vx*vx+vy*vy||1;
        const t=Math.max(0,Math.min(1,((source.x-a.x)*vx+(source.y-a.y)*vy)/len2));
        const q=L.point(a.x+t*vx,a.y+t*vy),d=source.distanceTo(q);
        if(d<=15)candidates.push({dx:q.x-source.x,dy:q.y-source.y,d,priority:1});
      }
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.d-b.d);
  return candidates[0]||null;
}
let dxfPreviewPoints=[];
function dxfPreviewAt(origin){
  if(!placingDxf||!dxfRings.length)return;
  const ring=dxfRings[activeDxfRing],cx=ring.reduce((a,p)=>a+p[0],0)/ring.length,cy=ring.reduce((a,p)=>a+p[1],0)/ring.length;
  let pts=ring.map(p=>cadPointToLatLng([p[0]-cx,p[1]-cy],origin,dxfUnit));
  const snap=nearestSnapOffset(pts);
  if(snap)pts=pts.map(ll=>map.layerPointToLatLng(map.latLngToLayerPoint(ll).add([snap.dx,snap.dy])));
  dxfPreviewPoints=pts;
  if(preview)preview.setLatLngs(pts);else preview=L.polygon(pts,{color:snap?'#00a58a':'#8e44ad',dashArray:'6 4',fillOpacity:.12,weight:2,interactive:false}).addTo(map);
  if(preview)preview.setStyle({color:snap?'#00a58a':'#8e44ad'});
}
map.on('mousemove',e=>{if(placingDxf)dxfPreviewAt(e.latlng);});
map.on('click',e=>{if(placingDxf){dxfPreviewAt(e.latlng);const pts=dxfPreviewPoints.slice();if(preview){map.removeLayer(preview);preview=null;}placingDxf=null;dxfPreviewPoints=[];const l=L.polygon(pts);const r={id:(mode==='land'?'L':'S')+(mode==='land'?lands.length+1:spaces.length+1),name:(mode==='land'?'زمین ':'فضا ')+(mode==='land'?lands.length+1:spaces.length+1),layer:l,landIds:[]};if(mode==='land'){lands.push(r);addLayer(l,'land',r);}else{spaces.push(r);addLayer(l,'space',r);}mode=null;dxfRings=[];refreshLists();say(snapOn?'پلیگون DXF جانمایی و در صورت نزدیکی به زمین موجود Snap شد.':'پلیگون DXF ثبت شد؛ اکنون می‌توانید آن را ویرایش کنید.');}if(placingCsv){const l=L.polygon(placingCsv);if(mode==='land'){const r={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer:l};lands.push(r);addLayer(l,'land',r);}else{const r={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer:l,landIds:[]};spaces.push(r);addLayer(l,'space',r);}placingCsv=null;mode=null;refreshLists();say('CSV ثبت شد.');}});
map.on('pm:remove',e=>{const rec=e.layer._record;if(rec){lands=lands.filter(x=>x!==rec);spaces=spaces.filter(x=>x!==rec);refreshLists();}});
function setGeometryAndRefreshHandles(layer,latlngs,wasEditing){
  if(wasEditing&&layer.pm)layer.pm.disable();
  layer.setLatLngs(latlngs);layer.redraw();
  if(wasEditing&&layer.pm)layer.pm.enable({snappable:snapOn});
}
map.on('mousedown',e=>{
  if(!selected||!selected.setLatLngs||!e.originalEvent.altKey||e.originalEvent.button!==0)return;
  L.DomEvent.stop(e);
  const start=map.latLngToLayerPoint(e.latlng),center=map.latLngToLayerPoint(selected.getBounds().getCenter()),orig=selected.getLatLngs();
  const angle=Math.atan2(start.y-center.y,start.x-center.x);let active=true;
  const wasEditing=!!(selected.pm&&selected.pm.enabled&&selected.pm.enabled());
  if(wasEditing)selected.pm.disable();
  map.dragging.disable();
  const move=ev=>{
    if(!active||!ev.latlng)return;
    const p=map.latLngToLayerPoint(ev.latlng);let updated;
    if(ev.originalEvent.shiftKey){
      const a=Math.atan2(p.y-center.y,p.x-center.x),d=a-angle;
      updated=transform(orig,ll=>{const q=map.latLngToLayerPoint(ll),dx=q.x-center.x,dy=q.y-center.y;return map.layerPointToLatLng(L.point(center.x+dx*Math.cos(d)-dy*Math.sin(d),center.y+dx*Math.sin(d)+dy*Math.cos(d)));});
    }else{
      const dx=p.x-start.x,dy=p.y-start.y;
      updated=transform(orig,ll=>map.layerPointToLatLng(map.latLngToLayerPoint(ll).add([dx,dy])));
    }
    selected.setLatLngs(updated);selected.redraw();
  };
  const end=()=>{
    if(!active)return;active=false;map.dragging.enable();map.off('mousemove',move);map.off('mouseup',end);
    // Rebuild Leaflet.pm vertex markers from the final geometry so handles cannot remain at old coordinates.
    if(wasEditing&&selected.pm)selected.pm.enable({snappable:snapOn});
  };
  map.on('mousemove',move);map.on('mouseup',end);
});
function transform(a,fn){if(!Array.isArray(a))return a;if(a.length&&a[0] instanceof L.LatLng)return a.map(fn);return a.map(x=>transform(x,fn));}
document.getElementById('snapToggle').onchange=e=>{snapOn=e.target.checked;map.pm.setGlobalOptions({snappable:snapOn});say(snapOn?'Snap فعال':'Snap خاموش');};document.getElementById('addLand').onclick=document.getElementById('addLandSide').onclick=()=>methodDialog('land');document.getElementById('addSpace').onclick=document.getElementById('addSpaceSide').onclick=spaceDialog;document.getElementById('draw').onclick=()=>methodDialog(mode||'land');document.getElementById('importDxf').onclick=()=>methodDialog(mode||'land');document.getElementById('importCsv').onclick=()=>methodDialog(mode||'land');
document.getElementById('dxfFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>8*1024*1024)throw Error('حداکثر حجم فایل DXF هشت مگابایت است.');dxfRings=parseDxfBoundaries(await f.text());activeDxfRing=0;if(![1,.01,.001].includes(dxfUnit))throw Error('واحد انتخاب‌شده معتبر نیست.');if(dxfRings.length>1){const choice=prompt(`در فایل ${dxfRings.length} پلیگون بسته پیدا شد. شماره پلیگون موردنظر را انتخاب کنید (از 1 تا ${dxfRings.length})`,'1');activeDxfRing=Number(choice)-1;if(!Number.isInteger(activeDxfRing)||activeDxfRing<0||activeDxfRing>=dxfRings.length)throw Error('شماره پلیگون معتبر نیست.');}placingDxf=true;placingCsv=null;map.getContainer().style.cursor='crosshair';say('پیش‌نمایش DXF به نشانگر متصل شد؛ روی محل تقریبی قرارگیری کلیک کنید. با Esc لغو می‌شود.');}catch(err){placingDxf=null;dxfRings=[];say('خطا در ورود DXF: '+err.message);}e.target.value='';};
document.getElementById('csvFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const rows=(await f.text()).trim().split(/\r?\n/).map(s=>s.split(/[;,\t]/).map(v=>v.trim()));const pts=rows.map(r=>[Number(r[0]),Number(r[1])]).filter(p=>p.every(Number.isFinite));if(pts.length<3)throw Error('حداقل 3 نقطه (lon,lat) لازم است.');placingCsv=pts.map(([lon,lat])=>[lat,lon]);say('CSV بارگذاری شد؛ برای ثبت روی نقشه کلیک کنید.');}catch(err){say(err.message);}e.target.value='';};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){map.pm.disableDraw();placingDxf=null;placingCsv=null;dxfRings=[];dxfPreviewPoints=[];drawTarget=null;map.getContainer().style.cursor='';if(preview){map.removeLayer(preview);preview=null;}say('عملیات لغو شد.');}});
document.getElementById('export').onclick=()=>{const fc={type:'FeatureCollection',features:[]};lands.forEach(l=>fc.features.push({type:'Feature',properties:{recordType:'land',id:l.id,name:l.name},geometry:l.layer.toGeoJSON().geometry}));spaces.forEach(s=>{if(s.layer.toGeoJSON)fc.features.push({...s.layer.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,landIds:s.landIds||[]}});else s.layer.eachLayer(l=>fc.features.push({...l.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,landIds:s.landIds||[]}}));});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(fc,null,2)],{type:'application/geo+json'}));a.download='floorplan-data.geojson';a.click();say('خروجی GeoJSON آماده شد.');};
