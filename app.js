'use strict';
const map=L.map('map',{doubleClickZoom:false}).setView([32.4,53.7],5);const osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,attribution:'© OpenStreetMap contributors'});const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'});osm.addTo(map);L.control.layers({'نقشه OSM':osm,'تصویر ماهواره‌ای':satellite}).addTo(map);
const landGroup=L.featureGroup().addTo(map),spaceGroup=L.featureGroup().addTo(map);let lands=[],spaces=[],selected=null,snapOn=true,mode=null,drawTarget=null,placingDxf=null,placingCsv=null,spaceHasLand=null,spaceLandIds=[],spaceSelectionMode=false;const status=document.getElementById('status'),say=s=>status.textContent=s;
map.pm.setGlobalOptions({snappable:true,snapDistance:15,allowSelfIntersection:false});map.pm.addControls({position:'topleft',drawMarker:false,drawCircle:false,drawCircleMarker:false,drawRectangle:false,drawPolyline:false,drawPolygon:false,drawText:false,editMode:false,dragMode:false,rotateMode:false,removalMode:false});
const dlg=document.getElementById('dialog'),content=document.getElementById('dialogContent');function show(html){content.innerHTML=html;dlg.classList.remove('hidden')}function close(){dlg.classList.add('hidden')}document.getElementById('closeDialog').onclick=close;
function methodDialog(kind,includeExisting=true){mode=kind;const label=kind==='land'?'زمین':'فضا';show(`<h3>ثبت ${label} جدید</h3><p>روش ورود هندسه را انتخاب کنید:</p><div class="choice" data-method="draw"><b>1. ترسیم روی نقشه</b><p class="hint">ترسیم دستی با ابزار Snap و ویرایش vertex</p></div><div class="choice" data-method="dxf"><b>2. ورود فایل DXF</b><p class="hint">فایل CAD با ابعاد واقعی؛ سپس تعیین موقعیت تقریبی روی نقشه</p></div><div class="choice" data-method="csv"><b>3. ورود CSV</b><p class="hint">مختصات جغرافیایی طول و عرض جغرافیایی</p></div>${kind==='space'&&includeExisting?'<div class="choice" data-method="existing"><b>4. انتخاب از زمین‌های موجود</b><p class="hint">ثبت فضا با انتخاب یک یا چند زمین ثبت‌شده</p></div>':''}`);content.querySelectorAll('[data-method]').forEach(el=>el.onclick=()=>{const m=el.dataset.method;close();if(m==='existing'){startSpaceLandSelection();return;}if(m==='draw'){drawTarget=kind;map.pm.enableDraw('Polygon',{snappable:snapOn,finishOn:'dblclick'});say(`ترسیم ${label} فعال؛ دوبار کلیک یا Esc برای پایان.`);}if(m==='dxf'){show('<h3>تنظیم ورود DXF</h3><p>واحد ترسیم فایل CAD را مشخص کنید؛ فایل پس از خواندن به‌صورت پیش‌نمایش متصل به نشانگر نمایش داده می‌شود.</p><label>واحد فایل <select id="dxfUnitSelect"><option value="1">متر</option><option value="0.01">سانتی‌متر</option><option value="0.001">میلی‌متر</option></select></label><p><button id="chooseDxfFile">انتخاب فایل DXF</button></p>');document.getElementById('chooseDxfFile').onclick=()=>{dxfUnit=Number(document.getElementById('dxfUnitSelect').value);close();document.getElementById('dxfFile').click();};}if(m==='csv')document.getElementById('csvFile').click();});}
function addLayer(layer,kind,record){const group=kind==='land'?landGroup:spaceGroup;layer.addTo(group);layer._kind=kind;layer._record=record;layer.on('click',e=>{if(kind==='land'&&spaceSelectionMode){handleSpaceLandClick(record,e);return;}select(layer);});layer.on('dblclick',e=>{if(kind==='land'&&spaceSelectionMode){L.DomEvent.stop(e);handleSpaceLandDoubleClick(record);}});if(layer.pm)layer.pm.enable({snappable:snapOn});select(layer);}
function select(layer){if(selected&&selected.setStyle)selected.setStyle({color:selected._kind==='land'?'#2875b9':'#159b72',weight:2});selected=layer;if(layer?.setStyle)layer.setStyle({color:'#ff8b22',weight:3});}
map.on('pm:create',e=>{const layer=e.layer;const kind=drawTarget||mode||'land';drawTarget=null;mode=null;let record;if(kind==='land'){record={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer};lands.push(record);addLayer(layer,'land',record);refreshLists();say('زمین ثبت شد.');}else{let validation={ok:true,landIds:[]};if(spaceHasLand===true){validation=validateSpaceAgainstAllLands(layer);if(!validation.ok){map.removeLayer(layer);say(validation.reason);methodDialog('space');return;}}record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,hasLand:spaceHasLand===true,landIds:spaceHasLand===true?validation.landIds:[]};spaces.push(record);addLayer(layer,'space',record);refreshLists();resetSpaceWorkflow();say('هندسه فضا ثبت شد.');}});
function refreshLists(){const ll=document.getElementById('landList'),sl=document.getElementById('spaceList');ll.innerHTML=lands.length?lands.map(l=>`<div class="list-item" data-land="${l.id}">${l.name}</div>`).join(''):'هنوز زمینی ثبت نشده است.';sl.innerHTML=spaces.length?spaces.map(s=>`<div class="list-item" data-space="${s.id}">${s.name}${s.landIds?.length?` <small>(${s.landIds.join(', ')})</small>`:''}</div>`).join(''):'هنوز فضایی ثبت نشده است.';ll.querySelectorAll('[data-land]').forEach(el=>el.onclick=()=>focusRecord(lands.find(x=>x.id===el.dataset.land)));sl.querySelectorAll('[data-space]').forEach(el=>el.onclick=()=>focusRecord(spaces.find(x=>x.id===el.dataset.space)));}
function focusRecord(r){if(r?.layer){select(r.layer);map.fitBounds(r.layer.getBounds(),{padding:[40,40]});}}
function spaceDialog(){show('<h3>ثبت فضای جدید</h3><p>آیا این فضا دارای زمین است؟ منظور از زمین، محدوده قانونی و سندی است؛ نه محدوده عملیاتی مدرسه.</p><div class="row"><button id="spaceHasLandYes">بله، دارای زمین است</button><button id="spaceHasLandNo">خیر، زمین ندارد</button></div>');document.getElementById('spaceHasLandYes').onclick=()=>{close();spaceHasLand=true;spaceLandIds=[];methodDialog('space');};document.getElementById('spaceHasLandNo').onclick=()=>{close();spaceHasLand=null;spaceLandIds=[];resetSpaceWorkflow();say('ثبت فضا متوقف شد.');};}
function startSpaceLandSelection(){spaceSelectionMode=true;spaceLandIds=[];const bar=document.querySelector('.map-toolbar');['finishSpaceSelection','partialSpaceGeometry','cancelSpaceSelection'].forEach(id=>document.getElementById(id)?.remove());const finish=document.createElement('button');finish.id='finishSpaceSelection';finish.textContent='ثبت فضا با زمین‌های انتخاب‌شده';const partial=document.createElement('button');partial.id='partialSpaceGeometry';partial.textContent='ترسیم محدوده بخشی از زمین‌ها';const cancel=document.createElement('button');cancel.id='cancelSpaceSelection';cancel.textContent='لغو';bar.append(finish,partial,cancel);finish.onclick=()=>{const chosen=lands.filter(l=>spaceLandIds.includes(l.id));if(!chosen.length){say('ابتدا حداقل یک زمین را انتخاب کنید.');return;}createSpaceFromLands(chosen);resetSpaceWorkflow();};partial.onclick=()=>{if(!spaceLandIds.length){say('ابتدا زمین یا زمین‌های مربوط را انتخاب کنید.');return;}spaceSelectionMode=false;removeSpaceSelectionControls();methodDialog('space',false);};cancel.onclick=()=>{resetSpaceWorkflow();say('انتخاب زمین برای ثبت فضا لغو شد.');};say('برای یک زمین روی پلیگون دوبار کلیک کنید؛ برای انتخاب چند زمین، با نگه‌داشتن Ctrl روی هر زمین کلیک کنید. سپس ثبت فضا یا ترسیم محدوده جزئی را بزنید.');}
function handleSpaceLandClick(record,e){if(!spaceSelectionMode)return;if(e.originalEvent?.ctrlKey){const i=spaceLandIds.indexOf(record.id);if(i>=0)spaceLandIds.splice(i,1);else spaceLandIds.push(record.id);}else spaceLandIds=[record.id];updateSpaceLandSelectionStyles();say('زمین‌های انتخاب‌شده: '+spaceLandIds.join('، '));}
function handleSpaceLandDoubleClick(record){if(!spaceSelectionMode)return;if(!spaceLandIds.length)spaceLandIds=[record.id];else if(!spaceLandIds.includes(record.id))spaceLandIds=[record.id];updateSpaceLandSelectionStyles();createSpaceFromLands(lands.filter(l=>spaceLandIds.includes(l.id)));resetSpaceWorkflow();}
function updateSpaceLandSelectionStyles(){lands.forEach(l=>{if(l.layer?.setStyle)l.layer.setStyle({color:spaceLandIds.includes(l.id)?'#00a58a':'#2875b9',weight:spaceLandIds.includes(l.id)?4:2});});}
function removeSpaceSelectionControls(){['finishSpaceSelection','partialSpaceGeometry','cancelSpaceSelection'].forEach(id=>document.getElementById(id)?.remove());}
function resetSpaceWorkflow(){spaceSelectionMode=false;spaceHasLand=null;spaceLandIds=[];removeSpaceSelectionControls();lands.forEach(l=>{if(l.layer?.setStyle)l.layer.setStyle({color:'#2875b9',weight:2});});}
function createSpaceFromLands(chosen){if(!chosen.length)return;const occupied=chosen.filter(l=>spaces.some(s=>(s.landIds||[]).includes(l.id)));if(occupied.length){say('برای این زمین قبلاً فضا ثبت شده است: '+occupied.map(l=>l.name).join('، ')+'؛ برای تغییر، فضای قبلی را ویرایش کنید.');resetSpaceWorkflow();return;}const layers=chosen.map(l=>L.polygon(polygonLatLngs(l.layer),{color:'#159b72',weight:2}));const layer=L.featureGroup(layers);const record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,hasLand:true,landIds:chosen.map(x=>x.id)};spaces.push(record);spaceGroup.addLayer(layer);layers.forEach(part=>part.on('click',()=>select(layer)));refreshLists();map.fitBounds(layer.getBounds(),{padding:[30,30]});say(`فضا با ارتباط به ${chosen.length} زمین ثبت شد.`);}
function validateSpaceAgainstAllLands(layer){if(!lands.length)return {ok:false,landIds:[],reason:'هیچ زمینی ثبت نشده است.'};if(!window.turf)return {ok:false,landIds:[],reason:'ابزار بررسی هندسه بارگذاری نشده است.'};try{const geometry=turf.feature(layer.toGeoJSON().geometry);const landFeatures=lands.map(l=>({id:l.id,feature:l.layer.toGeoJSON()}));const union=turf.union(turf.featureCollection(landFeatures.map(x=>x.feature)));if(!union||!turf.booleanWithin(geometry,union))return {ok:false,landIds:[],reason:'تمام محدوده فضا باید داخل محدوده یک یا چند زمین ثبت‌شده قرار بگیرد.'};const involved=[];for(const item of landFeatures){const intersection=turf.intersect(turf.featureCollection([geometry,item.feature]));if(intersection&&turf.area(intersection)>0.001)involved.push(item.id);}if(!involved.length)return {ok:false,landIds:[],reason:'زمین مرتبط با این فضا شناسایی نشد.'};const occupied=involved.filter(id=>spaces.some(s=>(s.landIds||[]).includes(id)));if(occupied.length)return {ok:false,landIds:involved,reason:'برای زمین(های) '+occupied.join('، ')+' قبلاً فضا ثبت شده است؛ برای تغییر، فضای قبلی را ویرایش کنید.'};return {ok:true,landIds:involved,reason:''};}catch(err){console.error('Space/land validation failed',err);return {ok:false,landIds:[],reason:'بررسی ارتباط هندسه فضا با زمین‌ها ناموفق بود؛ ثبت انجام نشد.'};}}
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
  for(const rec of lands.filter(l=>mode!=='space'||spaceHasLand!==true||!spaceLandIds.length||spaceLandIds.includes(l.id))){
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
map.on('click',e=>{if(placingDxf){dxfPreviewAt(e.latlng);const pts=dxfPreviewPoints.slice();if(preview){map.removeLayer(preview);preview=null;}placingDxf=null;dxfPreviewPoints=[];const l=L.polygon(pts);let validation={ok:true,landIds:[]};if(mode==='space'&&spaceHasLand===true){validation=validateSpaceAgainstAllLands(l);if(!validation.ok){say(validation.reason);methodDialog('space');return;}}const r={id:(mode==='land'?'L':'S')+(mode==='land'?lands.length+1:spaces.length+1),name:(mode==='land'?'زمین ':'فضا ')+(mode==='land'?lands.length+1:spaces.length+1),layer:l,hasLand:mode==='space'&&spaceHasLand===true,landIds:mode==='space'&&spaceHasLand===true?validation.landIds:[]};if(mode==='land'){lands.push(r);addLayer(l,'land',r);}else{spaces.push(r);addLayer(l,'space',r);resetSpaceWorkflow();}mode=null;dxfRings=[];refreshLists();say(snapOn?'پلیگون DXF جانمایی و در صورت نزدیکی به زمین موجود Snap شد.':'پلیگون DXF ثبت شد؛ اکنون می‌توانید آن را ویرایش کنید.');}if(placingCsv){const l=L.polygon(placingCsv);if(mode==='land'){const r={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer:l};lands.push(r);addLayer(l,'land',r);}else{let validation={ok:true,landIds:[]};if(spaceHasLand===true){validation=validateSpaceAgainstAllLands(l);if(!validation.ok){placingCsv=null;say(validation.reason);methodDialog('space');return;}}const r={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer:l,hasLand:spaceHasLand===true,landIds:spaceHasLand===true?validation.landIds:[]};spaces.push(r);addLayer(l,'space',r);resetSpaceWorkflow();}placingCsv=null;mode=null;refreshLists();say('CSV ثبت شد.');}});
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
document.getElementById('export').onclick=()=>{const fc={type:'FeatureCollection',features:[]};lands.forEach(l=>fc.features.push({type:'Feature',properties:{recordType:'land',id:l.id,name:l.name},geometry:l.layer.toGeoJSON().geometry}));spaces.forEach(s=>{if(typeof s.layer.eachLayer==='function'){s.layer.eachLayer(l=>fc.features.push({...l.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,hasLand:s.hasLand!==false,landIds:s.landIds||[]}}));}else{fc.features.push({...s.layer.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,hasLand:s.hasLand!==false,landIds:s.landIds||[]}});}});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(fc,null,2)],{type:'application/geo+json'}));a.download='floorplan-data.geojson';a.click();say('خروجی GeoJSON آماده شد.');};
