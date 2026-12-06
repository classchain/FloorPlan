'use strict';
const map=L.map('map',{doubleClickZoom:false}).setView([32.4,53.7],5);const osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,attribution:'© OpenStreetMap contributors'});const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'});osm.addTo(map);L.control.layers({'نقشه OSM':osm,'تصویر ماهواره‌ای':satellite}).addTo(map);
const landGroup=L.featureGroup().addTo(map),spaceGroup=L.featureGroup().addTo(map);let lands=[],spaces=[],selected=null,activeRecordKeys=new Set(),snapOn=true,mode=null,drawTarget=null,placingDxf=null,placingCsv=null,spaceHasLand=null,pendingSpaceType=null,placingNomadicPoint=false,spaceLandIds=[],spaceSelectionMode=false;const status=document.getElementById('status'),say=s=>status.textContent=s;
map.pm.setGlobalOptions({snappable:true,snapDistance:15,allowSelfIntersection:false});map.pm.addControls({position:'topleft',drawMarker:false,drawCircle:false,drawCircleMarker:false,drawRectangle:false,drawPolyline:false,drawPolygon:false,drawText:false,editMode:false,dragMode:false,rotateMode:false,removalMode:false});
const dlg=document.getElementById('dialog'),content=document.getElementById('dialogContent');function show(html){content.innerHTML=html;dlg.classList.remove('hidden')}function close(){dlg.classList.add('hidden')}document.getElementById('closeDialog').onclick=close;
function methodDialog(kind,includeExisting=true){mode=kind;const label=kind==='land'?'زمین':'فضا';show(`<h3>ثبت ${label} جدید</h3><p>روش ورود هندسه را انتخاب کنید:</p><div class="choice" data-method="draw"><b>1. ترسیم روی نقشه</b><p class="hint">ترسیم دستی با ابزار Snap و ویرایش vertex</p></div><div class="choice" data-method="dxf"><b>2. ورود فایل DXF</b><p class="hint">فایل CAD با ابعاد واقعی؛ سپس تعیین موقعیت تقریبی روی نقشه</p></div><div class="choice" data-method="csv"><b>3. ورود CSV</b><p class="hint">مختصات جغرافیایی طول و عرض جغرافیایی</p></div>${kind==='space'&&includeExisting?'<div class="choice" data-method="existing"><b>4. انتخاب از زمین‌های موجود</b><p class="hint">ثبت فضا با انتخاب یک یا چند زمین ثبت‌شده</p></div>':''}`);content.querySelectorAll('[data-method]').forEach(el=>el.onclick=()=>{const m=el.dataset.method;close();if(m==='existing'){startSpaceLandSelection();return;}if(m==='draw'){drawTarget=kind;map.pm.enableDraw('Polygon',{snappable:snapOn,finishOn:'dblclick'});say(`ترسیم ${label} فعال؛ دوبار کلیک یا Esc برای پایان.`);}if(m==='dxf'){show('<h3>تنظیم ورود DXF</h3><p>واحد ترسیم فایل CAD را مشخص کنید؛ فایل پس از خواندن به‌صورت پیش‌نمایش متصل به نشانگر نمایش داده می‌شود.</p><label>واحد فایل <select id="dxfUnitSelect"><option value="1">متر</option><option value="0.01">سانتی‌متر</option><option value="0.001">میلی‌متر</option></select></label><p><button id="chooseDxfFile">انتخاب فایل DXF</button></p>');document.getElementById('chooseDxfFile').onclick=()=>{dxfUnit=Number(document.getElementById('dxfUnitSelect').value);close();document.getElementById('dxfFile').click();};}if(m==='csv')document.getElementById('csvFile').click();});}
function addLayer(layer,kind,record){const group=kind==='land'?landGroup:spaceGroup;layer.addTo(group);layer._kind=kind;layer._record=record;layer.on('click',e=>{if(kind==='land'&&spaceSelectionMode){handleSpaceLandClick(record,e);return;}selectRecordsAtPoint(e.latlng,layer);});layer.on('dblclick',e=>{if(kind==='land'&&spaceSelectionMode){L.DomEvent.stop(e);handleSpaceLandDoubleClick(record);}});if(layer.pm){layer.pm.enable({snappable:snapOn});if(kind==='space')attachSpaceEditValidation(layer,record);else attachLandEditValidation(layer,record);}select(layer);}
function recordLayers(record){if(!record?.layer)return[];if(typeof record.layer.eachLayer==='function'){const out=[];record.layer.eachLayer(l=>out.push(l));return out;}return[record.layer];}
function highlightRecordRows(records){activeRecordKeys=new Set(records.map(r=>(r.id[0]==='L'?'land:':'space:')+r.id));document.querySelectorAll('.list-item').forEach(el=>el.classList.toggle('active',activeRecordKeys.has((el.dataset.land?'land:':'space:')+(el.dataset.land||el.dataset.space))));}
function recordContainsPoint(record,point){if(!window.turf)return false;const pt=turf.point([point.lng,point.lat]);return recordLayers(record).some(layer=>{try{return turf.booleanPointInPolygon(pt,layer.toGeoJSON());}catch(_){return false;}});}
function selectRecordsAtPoint(point,fallbackLayer){const hits=[...lands.filter(r=>recordContainsPoint(r,point)),...spaces.filter(r=>recordContainsPoint(r,point))];if(!hits.length&&fallbackLayer?._record)hits.push(fallbackLayer._record);highlightRecordRows(hits);select(fallbackLayer);if(hits.length>1)say('پلیگون‌های منطبق: '+hits.map(r=>r.name).join('، '));}
function select(layer){if(selected&&selected.setStyle)selected.setStyle({color:selected._kind==='land'?'#2875b9':'#159b72',weight:2});selected=layer;if(layer?.setStyle)layer.setStyle({color:'#ff8b22',weight:3});}
function cloneLatLngTree(value){if(Array.isArray(value))return value.map(cloneLatLngTree);if(value instanceof L.LatLng)return L.latLng(value.lat,value.lng,value.alt);return value;}
function attachLandEditValidation(layer,record){let lastValid=cloneLatLngTree(layer.getLatLngs());layer.on('pm:edit',()=>{const failures=spaces.filter(s=>s.hasLand===true).map(s=>({space:s,result:validateSpaceAgainstAllLands(s.layer,s.id)})).filter(x=>!x.result.ok);if(failures.length){layer.setLatLngs(cloneLatLngTree(lastValid));layer.redraw();say('ویرایش زمین پذیرفته نشد؛ فضای '+failures.map(x=>x.space.name+': '+x.result.reason).join('؛ ')+' از محدوده زمین خارج می‌شود.');return;}lastValid=cloneLatLngTree(layer.getLatLngs());say('ویرایش زمین معتبر است؛ تمام فضاهای دارای زمین همچنان پوشش دارند.');});}
function attachSpaceEditValidation(layer,record){let lastValid=cloneLatLngTree(layer.getLatLngs());layer.on('pm:edit',()=>{if(record.type!=='government'&&record.type!=null){lastValid=cloneLatLngTree(layer.getLatLngs());refreshLists();say('ویرایش هندسه فضا ثبت شد.');return;}const result=validateSpaceAgainstAllLands(record.layer,record.id);if(!result.ok){layer.setLatLngs(cloneLatLngTree(lastValid));layer.redraw();say('ویرایش ذخیره نشد: '+result.reason);return;}record.landIds=result.landIds;lastValid=cloneLatLngTree(layer.getLatLngs());refreshLists();say('ویرایش فضا معتبر است و ارتباط آن با زمین‌ها به‌روزرسانی شد.');});}
map.on('pm:create',e=>{const layer=e.layer;const kind=drawTarget||mode||'land';drawTarget=null;mode=null;let record;if(kind==='land'){record={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer};lands.push(record);addLayer(layer,'land',record);refreshLists();say('زمین ثبت شد.');}else{let validation={ok:true,landIds:[]};if(pendingSpaceType==='government'){validation=validateSpaceAgainstAllLands(layer);if(!validation.ok){map.removeLayer(layer);validationFailureDialog(validation.reason);return;}}record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,hasLand:pendingSpaceType==='government',type:pendingSpaceType,landIds:pendingSpaceType==='government'?validation.landIds:[]};spaces.push(record);addLayer(layer,'space',record);refreshLists();resetSpaceWorkflow();say('هندسه فضا ثبت شد.');}});
function refreshLists(){
  const ll=document.getElementById('landList'),sl=document.getElementById('spaceList');
  if(ll)ll.innerHTML=lands.length?lands.map(l=>'<div class="list-item tree-land'+(activeRecordKeys.has('land:'+l.id)?' active':'')+'" data-land="'+escapeBuildingText(l.id)+'"><span>'+escapeBuildingText(l.name)+'</span><button class="delete-record" data-delete-land="'+escapeBuildingText(l.id)+'" title="حذف زمین">×</button></div>').join(''):'<div class="empty-list">هنوز زمینی ثبت نشده است.</div>';
  if(sl)sl.innerHTML=spaces.length?spaces.map(s=>{
    const linkedBuildings=buildings.filter(b=>b.spaceId===s.id);
    const buildingsHtml=linkedBuildings.length?linkedBuildings.map(b=>{
      const floorStates=b.floors.map(f=>{const rooms=Array.isArray(f.rooms)?f.rooms:[];return f.planPlacementConfirmed===true&&rooms.length>0&&rooms.every(r=>r.usageConfirmed===true);});
      const buildingDone=floorStates.length>0&&floorStates.every(Boolean);
      const floorsHtml=b.floors.map(f=>{
        const rooms=Array.isArray(f.rooms)?f.rooms:[];
        const floorDone=f.planPlacementConfirmed===true&&rooms.length>0&&rooms.every(r=>r.usageConfirmed===true);
        const roomHtml=rooms.length?rooms.map(r=>'<div class="tree-row room-row '+(r.usageConfirmed===true?'is-confirmed':'is-pending')+'" data-room="'+escapeBuildingText(r.id||'')+'"><span>اتاق '+escapeBuildingText(r.label||r.name||r.id||'بدون شناسه')+'</span><small>'+(r.usageConfirmed===true?'تأیید کاربری':'در انتظار تأیید کاربری')+'</small></div>').join(''):'<div class="tree-placeholder">اتاقی ثبت نشده است</div>';
        return '<div class="tree-floor"><div class="tree-row floor-row '+(floorDone?'is-confirmed':'is-pending')+'" data-floor="'+escapeBuildingText(b.id+':'+f.key)+'"><span>'+escapeBuildingText(f.title)+'</span><small class="'+(f.planPlacementConfirmed?'placement-ok':'')+'">'+(f.planPlacementConfirmed?'تأیید جانمایی':'در انتظار جانمایی')+'</small></div><div class="tree-plan-row"><span class="plan-file-name" role="button" tabindex="0" data-plan-show="'+escapeBuildingText(b.id+':'+f.key)+'" title="باز کردن پلان و لیبل‌زنی این طبقه">'+escapeBuildingText(f.fileName||'پلان DXF')+'</span><button type="button" class="plan-place-button" data-plan-place="'+escapeBuildingText(b.id+':'+f.key)+'">'+(f.planPlacementConfirmed?'ویرایش جانمایی':'جانمایی اولیه پلان')+'</button></div><div class="tree-rooms">'+roomHtml+'</div></div>';
      }).join('');
      return '<div class="tree-building"><div class="list-item building-list-item tree-row '+(buildingDone?'is-confirmed':'is-pending')+'" data-building="'+escapeBuildingText(b.id)+'"><span><b>'+escapeBuildingText(b.name)+'</b><small>'+escapeBuildingText(b.id)+' · '+escapeBuildingText(buildingUsageLabel(b.building_usage))+'</small></span><button class="delete-record" data-delete-building="'+escapeBuildingText(b.id)+'" title="حذف ساختمان">×</button></div><div class="tree-floors">'+floorsHtml+'</div></div>';
    }).join(''):'<div class="tree-placeholder">ساختمانی برای این فضا ثبت نشده است</div>';
    return '<div class="tree-space"><div class="list-item tree-space-heading'+(activeRecordKeys.has('space:'+s.id)?' active':'')+'" data-space="'+escapeBuildingText(s.id)+'"><span><b>'+escapeBuildingText(s.name)+'</b><small>'+escapeBuildingText(s.id)+(s.landIds?.length?' · '+escapeBuildingText(s.landIds.join('، ')):'')+'</small></span><button class="delete-record" data-delete-space="'+escapeBuildingText(s.id)+'" title="حذف فضا">×</button></div><div class="tree-buildings">'+buildingsHtml+'</div></div>';
  }).join(''):'<div class="empty-list">هنوز فضایی ثبت نشده است.</div>';
  ll?.querySelectorAll('[data-land]').forEach(el=>el.onclick=e=>{if(e.target.closest('.delete-record'))return;focusRecord(lands.find(x=>x.id===el.dataset.land));});
  sl?.querySelectorAll('[data-space]').forEach(el=>el.onclick=e=>{if(e.target.closest('.delete-record'))return;focusRecord(spaces.find(x=>x.id===el.dataset.space));});
  ll?.querySelectorAll('[data-delete-land]').forEach(b=>b.onclick=e=>{e.stopPropagation();deleteRecord('land',b.dataset.deleteLand);});
  sl?.querySelectorAll('[data-delete-space]').forEach(b=>b.onclick=e=>{e.stopPropagation();deleteRecord('space',b.dataset.deleteSpace);});
  sl?.querySelectorAll('[data-delete-building]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();confirmBuildingDelete(btn.dataset.deleteBuilding);});
  sl?.querySelectorAll('[data-plan-show]').forEach(el=>{const showPlan=e=>{e.stopPropagation();const [buildingId,floorKey]=el.dataset.planShow.split(':');openFloorPlanEditor(buildingId,floorKey);};el.onclick=showPlan;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPlan(e);}};});
  sl?.querySelectorAll('[data-plan-place]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();const [buildingId,floorKey]=btn.dataset.planPlace.split(':');beginFloorPlanPlacement(buildingId,floorKey);});
}
function deleteRecord(kind,id){const record=kind==='land'?lands.find(x=>x.id===id):spaces.find(x=>x.id===id);if(!record)return;if(kind==='land'){const linked=spaces.filter(sp=>(sp.landIds||[]).includes(id));if(linked.length){say('این زمین به فضای '+linked.map(x=>x.name).join('، ')+' مرتبط است؛ ابتدا آن فضا را حذف کنید.');return;}}show(`<h3>تأیید حذف</h3><p>آیا از حذف ${kind==='land'?'زمین':'فضا'} «${record.name}» مطمئن هستید؟ این اقدام قابل بازگشت نیست.</p><div class="row"><button id="confirmDeleteRecord" style="background:#b33">حذف</button><button id="cancelDeleteRecord">لغو</button></div>`);document.getElementById('cancelDeleteRecord').onclick=close;document.getElementById('confirmDeleteRecord').onclick=()=>{close();if(record.layer){if(typeof record.layer.eachLayer==='function')record.layer.eachLayer(l=>map.removeLayer(l));map.removeLayer(record.layer);}if(kind==='land')lands=lands.filter(x=>x.id!==id);else spaces=spaces.filter(x=>x.id!==id);activeRecordKeys.delete(kind+':'+id);refreshLists();say(`${kind==='land'?'زمین':'فضا'} حذف شد.`);};}
function focusRecord(r){if(r?.layer){highlightRecordRows([r]);select(r.layer);if(r.layer.getBounds)map.fitBounds(r.layer.getBounds(),{padding:[40,40]});else if(r.layer.getLatLng)map.setView(r.layer.getLatLng(),Math.max(map.getZoom(),15));}}
function spaceDialog(){show('<h3>نوع فضای جدید</h3><p>نوع فضای آموزشی را مشخص کنید:</p><div class="choice" id="chooseGov"><b>این فضا دولتی دارای زمین است</b><p class="hint">ثبت با کنترل پوشش زمین</p></div><div class="choice" id="chooseNonprofit"><b>این فضا غیرانتفاعی است</b><p class="hint">ثبت هندسه بدون الزام به زمین</p></div><div class="choice" id="chooseNomadic"><b>این فضا عشایری است</b><p class="hint">ثبت موقعیت به‌صورت نقطه</p></div>');document.getElementById('chooseGov').onclick=()=>{close();pendingSpaceType='government';spaceHasLand=true;spaceLandIds=[];methodDialog('space');};document.getElementById('chooseNonprofit').onclick=()=>{close();pendingSpaceType='nonprofit';spaceHasLand=false;spaceLandIds=[];methodDialog('space',false);};document.getElementById('chooseNomadic').onclick=()=>{close();pendingSpaceType='nomadic';spaceHasLand=false;spaceLandIds=[];placingNomadicPoint=true;map.getContainer().style.cursor='crosshair';say('برای ثبت فضای عشایری، روی موقعیت آن در نقشه کلیک کنید؛ ثبت با یک نقطه انجام می‌شود. Esc برای لغو.');};}
function startSpaceLandSelection(){spaceSelectionMode=true;spaceLandIds=[];const bar=document.querySelector('#mapActions');['finishSpaceSelection','partialSpaceGeometry','cancelSpaceSelection'].forEach(id=>document.getElementById(id)?.remove());const finish=document.createElement('button');finish.id='finishSpaceSelection';finish.textContent='ثبت فضا با زمین‌های انتخاب‌شده';const partial=document.createElement('button');partial.id='partialSpaceGeometry';partial.textContent='ترسیم محدوده بخشی از زمین‌ها';const cancel=document.createElement('button');cancel.id='cancelSpaceSelection';cancel.textContent='لغو';bar.append(finish,partial,cancel);finish.onclick=()=>{const chosen=lands.filter(l=>spaceLandIds.includes(l.id));if(!chosen.length){say('ابتدا حداقل یک زمین را انتخاب کنید.');return;}createSpaceFromLands(chosen);resetSpaceWorkflow();};partial.onclick=()=>{if(!spaceLandIds.length){say('ابتدا زمین یا زمین‌های مربوط را انتخاب کنید.');return;}spaceSelectionMode=false;removeSpaceSelectionControls();methodDialog('space',false);};cancel.onclick=()=>{resetSpaceWorkflow();say('انتخاب زمین برای ثبت فضا لغو شد.');};say('برای یک زمین روی پلیگون دوبار کلیک کنید؛ برای انتخاب چند زمین، با نگه‌داشتن Ctrl روی هر زمین کلیک کنید. سپس ثبت فضا یا ترسیم محدوده جزئی را بزنید.');}
function handleSpaceLandClick(record,e){if(!spaceSelectionMode)return;if(e.originalEvent?.ctrlKey){const i=spaceLandIds.indexOf(record.id);if(i>=0)spaceLandIds.splice(i,1);else spaceLandIds.push(record.id);}else spaceLandIds=[record.id];updateSpaceLandSelectionStyles();say('زمین‌های انتخاب‌شده: '+spaceLandIds.join('، '));}
function handleSpaceLandDoubleClick(record){if(!spaceSelectionMode)return;if(!spaceLandIds.length)spaceLandIds=[record.id];else if(!spaceLandIds.includes(record.id))spaceLandIds=[record.id];updateSpaceLandSelectionStyles();createSpaceFromLands(lands.filter(l=>spaceLandIds.includes(l.id)));resetSpaceWorkflow();}
function updateSpaceLandSelectionStyles(){lands.forEach(l=>{if(l.layer?.setStyle)l.layer.setStyle({color:spaceLandIds.includes(l.id)?'#00a58a':'#2875b9',weight:spaceLandIds.includes(l.id)?4:2});});}
function removeSpaceSelectionControls(){['finishSpaceSelection','partialSpaceGeometry','cancelSpaceSelection'].forEach(id=>document.getElementById(id)?.remove());}
function resetSpaceWorkflow(){spaceSelectionMode=false;spaceHasLand=null;pendingSpaceType=null;placingNomadicPoint=false;spaceLandIds=[];removeSpaceSelectionControls();lands.forEach(l=>{if(l.layer?.setStyle)l.layer.setStyle({color:'#2875b9',weight:2});});}
function createSpaceFromLands(chosen){if(!chosen.length)return;const layers=chosen.map(l=>L.polygon(polygonLatLngs(l.layer),{color:'#159b72',weight:2}));const layer=L.featureGroup(layers);const record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,hasLand:true,type:'government',landIds:chosen.map(x=>x.id)};spaces.push(record);spaceGroup.addLayer(layer);layers.forEach(part=>{part._kind='space';part._record=record;part.on('click',e=>selectRecordsAtPoint(e.latlng,part));if(part.pm){part.pm.enable({snappable:snapOn});attachSpaceEditValidation(part,record);}});refreshLists();map.fitBounds(layer.getBounds(),{padding:[30,30]});say(`فضا ثبت شد و با ${chosen.length} زمین مرتبط شد. ثبت فضاهای دیگر در همین زمین نیز مجاز است.`);}
function validationFailureDialog(reason){show(`<h3>فضا ثبت نشد</h3><p class="validation-reason">${reason||'هندسه قابل قبول نیست.'}</p><p>هندسه ردشده به‌صورت ثبت‌شده حفظ نمی‌شود؛ برای اصلاح، روش ترسیم را دوباره انتخاب کنید.</p><button id="retrySpaceGeometry">انتخاب روش ترسیم مجدد</button>`);document.getElementById('retrySpaceGeometry').onclick=()=>{close();methodDialog('space');};say('ثبت فضا رد شد: '+reason);}
function validateSpaceAgainstAllLands(layer,excludeSpaceId=null){if(!lands.length)return {ok:false,landIds:[],reason:'هیچ زمینی ثبت نشده است.'};if(!window.turf)return {ok:false,landIds:[],reason:'ابزار بررسی هندسه بارگذاری نشده است.'};try{const spaceParts=[];if(typeof layer.eachLayer==='function')layer.eachLayer(part=>spaceParts.push(part.toGeoJSON()));else spaceParts.push(layer.toGeoJSON());const geometry=spaceParts.length===1?spaceParts[0]:turf.union(turf.featureCollection(spaceParts));if(!geometry)return {ok:false,landIds:[],reason:'هندسه فضای چندبخشی قابل بررسی نیست.'};const landFeatures=lands.map(l=>({id:l.id,feature:l.layer.toGeoJSON()}));const landUnion=landFeatures.length===1?landFeatures[0].feature:turf.union(turf.featureCollection(landFeatures.map(x=>x.feature)));if(!landUnion||!turf.booleanWithin(geometry,landUnion))return {ok:false,landIds:[],reason:'تمام محدوده فضا باید داخل محدوده یک یا چند زمین ثبت‌شده قرار بگیرد.'};const involved=[];for(const item of landFeatures){const intersection=turf.intersect(turf.featureCollection([geometry,item.feature]));if(intersection&&turf.area(intersection)>0.001)involved.push(item.id);}if(!involved.length)return {ok:false,landIds:[],reason:'زمین مرتبط با این فضا شناسایی نشد.'};return {ok:true,landIds:involved,reason:''};}catch(err){console.error('Space/land validation failed',err);return {ok:false,landIds:[],reason:'بررسی ارتباط هندسه فضا با زمین‌ها ناموفق بود؛ ثبت انجام نشد.'};}}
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
map.on('click',e=>{if(placingNomadicPoint){placingNomadicPoint=false;map.getContainer().style.cursor='';const layer=L.marker(e.latlng);const record={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer,type:'nomadic',hasLand:false,landIds:[]};spaces.push(record);layer._kind='space';layer._record=record;layer.on('click',ev=>selectRecordsAtPoint(ev.latlng,layer));refreshLists();pendingSpaceType=null;say('موقعیت فضای عشایری ثبت شد.');return;}if(placingDxf){dxfPreviewAt(e.latlng);const pts=dxfPreviewPoints.slice();if(preview){map.removeLayer(preview);preview=null;}placingDxf=null;dxfPreviewPoints=[];const l=L.polygon(pts);let validation={ok:true,landIds:[]};if(mode==='space'&&pendingSpaceType==='government'){validation=validateSpaceAgainstAllLands(l);if(!validation.ok){validationFailureDialog(validation.reason);return;}}const r={id:(mode==='land'?'L':'S')+(mode==='land'?lands.length+1:spaces.length+1),name:(mode==='land'?'زمین ':'فضا ')+(mode==='land'?lands.length+1:spaces.length+1),layer:l,hasLand:mode==='space'&&pendingSpaceType==='government',type:mode==='space'?pendingSpaceType:null,landIds:mode==='space'&&pendingSpaceType==='government'?validation.landIds:[]};if(mode==='land'){lands.push(r);addLayer(l,'land',r);}else{spaces.push(r);addLayer(l,'space',r);resetSpaceWorkflow();}mode=null;dxfRings=[];refreshLists();say(snapOn?'پلیگون DXF جانمایی و در صورت نزدیکی به زمین موجود Snap شد.':'پلیگون DXF ثبت شد؛ اکنون می‌توانید آن را ویرایش کنید.');}if(placingCsv){const l=L.polygon(placingCsv);if(mode==='land'){const r={id:'L'+(lands.length+1),name:`زمین ${lands.length+1}`,layer:l};lands.push(r);addLayer(l,'land',r);}else{let validation={ok:true,landIds:[]};if(pendingSpaceType==='government'){validation=validateSpaceAgainstAllLands(l);if(!validation.ok){placingCsv=null;validationFailureDialog(validation.reason);return;}}const r={id:'S'+(spaces.length+1),name:`فضا ${spaces.length+1}`,layer:l,hasLand:pendingSpaceType==='government',type:pendingSpaceType,landIds:pendingSpaceType==='government'?validation.landIds:[]};spaces.push(r);addLayer(l,'space',r);resetSpaceWorkflow();}placingCsv=null;mode=null;refreshLists();say('CSV ثبت شد.');}});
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
    if(selected?._kind==='space'&&selected._record){const record=selected._record;if(record.type!=='government'&&record.type!=null){say('جابجایی/چرخش فضا اعمال شد.');}else{const result=validateSpaceAgainstAllLands(record.layer,record.id);if(!result.ok){selected.setLatLngs(cloneLatLngTree(orig));selected.redraw();say('جابجایی/چرخش اعمال نشد: '+result.reason);}else{record.landIds=result.landIds;refreshLists();say('ویرایش هندسه فضا معتبر است.');}}}else if(selected?._kind==='land'){const failures=spaces.filter(s=>s.type==='government'||(s.type==null&&s.hasLand===true)).map(s=>({space:s,result:validateSpaceAgainstAllLands(s.layer,s.id)})).filter(x=>!x.result.ok);if(failures.length){selected.setLatLngs(cloneLatLngTree(orig));selected.redraw();say('جابجایی/چرخش زمین اعمال نشد؛ فضای '+failures.map(x=>x.space.name).join('، ')+' پوشش زمین معتبر ندارد.');}else say('جابجایی/چرخش زمین معتبر است؛ پوشش همه فضاها حفظ شد.');}if(wasEditing&&selected.pm)selected.pm.enable({snappable:snapOn});
  };
  map.on('mousemove',move);map.on('mouseup',end);
});
function transform(a,fn){if(!Array.isArray(a))return a;if(a.length&&a[0] instanceof L.LatLng)return a.map(fn);return a.map(x=>transform(x,fn));}
document.getElementById('snapToggle').onchange=e=>{snapOn=e.target.checked;map.pm.setGlobalOptions({snappable:snapOn});say(snapOn?'Snap فعال':'Snap خاموش');};document.getElementById('addLand').onclick=document.getElementById('addLandSide').onclick=()=>methodDialog('land');document.getElementById('addSpace').onclick=document.getElementById('addSpaceSide').onclick=spaceDialog;document.getElementById('draw').onclick=()=>methodDialog(mode||'land');document.getElementById('importDxf').onclick=()=>methodDialog(mode||'land');document.getElementById('importCsv').onclick=()=>methodDialog(mode||'land');
document.getElementById('dxfFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>8*1024*1024)throw Error('حداکثر حجم فایل DXF هشت مگابایت است.');dxfRings=parseDxfBoundaries(await f.text());activeDxfRing=0;if(![1,.01,.001].includes(dxfUnit))throw Error('واحد انتخاب‌شده معتبر نیست.');if(dxfRings.length>1){const choice=prompt(`در فایل ${dxfRings.length} پلیگون بسته پیدا شد. شماره پلیگون موردنظر را انتخاب کنید (از 1 تا ${dxfRings.length})`,'1');activeDxfRing=Number(choice)-1;if(!Number.isInteger(activeDxfRing)||activeDxfRing<0||activeDxfRing>=dxfRings.length)throw Error('شماره پلیگون معتبر نیست.');}placingDxf=true;placingCsv=null;map.getContainer().style.cursor='crosshair';say('پیش‌نمایش DXF به نشانگر متصل شد؛ روی محل تقریبی قرارگیری کلیک کنید. با Esc لغو می‌شود.');}catch(err){placingDxf=null;dxfRings=[];say('خطا در ورود DXF: '+err.message);}e.target.value='';};
document.getElementById('csvFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const rows=(await f.text()).trim().split(/\r?\n/).map(s=>s.split(/[;,\t]/).map(v=>v.trim()));const pts=rows.map(r=>[Number(r[0]),Number(r[1])]).filter(p=>p.every(Number.isFinite));if(pts.length<3)throw Error('حداقل 3 نقطه (lon,lat) لازم است.');placingCsv=pts.map(([lon,lat])=>[lat,lon]);say('CSV بارگذاری شد؛ برای ثبت روی نقشه کلیک کنید.');}catch(err){say(err.message);}e.target.value='';};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){map.pm.disableDraw();placingNomadicPoint=false;pendingSpaceType=null;placingDxf=null;placingCsv=null;dxfRings=[];dxfPreviewPoints=[];drawTarget=null;map.getContainer().style.cursor='';if(preview){map.removeLayer(preview);preview=null;}say('عملیات لغو شد.');}});
document.getElementById('export').onclick=()=>{const fc={type:'FeatureCollection',features:[]};lands.forEach(l=>fc.features.push({type:'Feature',properties:{recordType:'land',id:l.id,name:l.name},geometry:l.layer.toGeoJSON().geometry}));spaces.forEach(s=>{if(typeof s.layer.eachLayer==='function'){s.layer.eachLayer(l=>fc.features.push({...l.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,hasLand:s.hasLand===true,type:s.type||'government',landIds:s.landIds||[]}}));}else{fc.features.push({...s.layer.toGeoJSON(),properties:{recordType:'space',id:s.id,name:s.name,hasLand:s.hasLand!==false,landIds:s.landIds||[]}});}});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(fc,null,2)],{type:'application/geo+json'}));a.download='floorplan-data.geojson';a.click();say('خروجی GeoJSON آماده شد.');};


// Building registration: enter floor counts first, then assign one DXF file to each floor.
let buildings=[], buildingDraft=null;
function escapeBuildingText(value){return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
const buildingUsageGroups=new Map([
  ['آموزشی',['آموزشی']],
  ['کمک‌آموزشی',['آزمایشگاه','کارگاه','کتابخانه']],
  ['اجتماعات و فرهنگی',['سالن چندمنظوره','سالن اجتماعات','آمفی‌تئاتر','سینما','نمازخانه']],
  ['ورزش و تفریح',['سالن ورزشی','آلاچیق']],
  ['سکونت و اقامت',['خوابگاه','خانه سازمانی','سرایداری']],
  ['تغذیه و عرضهٔ کالا',['آشپزخانه','سلف‌سرویس','سلف‌سرویس و آشپزخانه','بوفه','تعاونی مصرف']],
  ['بهداشت و درمان',['کلینیک','سرویس بهداشتی','حمام','آبخوری مسقف']],
  ['اداری و نگهبانی',['اداری','ورودی و نگهبانی']],
  ['تأسیسات و پشتیبانی',['موتورخانه','اتاق برق','انبار','انباری کوچک','پارکینگ']]
]);
function buildingUsageLabel(usage){return usage||'کاربری تعیین نشده';}
function buildingUsageMenu(){
  const rows=Array.from(buildingUsageGroups,([group,items])=>{
    const leaves=items.length===1
      ? '<button type="button" class="building-usage-leaf" data-usage="'+escapeBuildingText(items[0])+'">'+escapeBuildingText(items[0])+'</button>'
      : '<div class="building-usage-branch" hidden>'+items.map(item=>'<button type="button" class="building-usage-leaf" data-usage="'+escapeBuildingText(item)+'">'+escapeBuildingText(item)+'</button>').join('')+'</div>';
    return '<div class="building-usage-row"><button type="button" class="building-usage-group" aria-expanded="false">'+escapeBuildingText(group)+(items.length>1?' <span aria-hidden="true">‹</span>':'')+'</button>'+leaves+'</div>';
  }).join('');
  return '<details id="buildingUsageMenu" class="building-usage-menu"><summary id="buildingUsageCaption">'+(buildingDraft.building_usage?'کاربری ساختمان: '+escapeBuildingText(buildingDraft.building_usage):'انتخاب کاربری ساختمان')+'</summary><div id="buildingUsageList" class="building-usage-list">'+rows+'</div></details><p class="hint">از منوی آبشاری، یک کاربری را انتخاب کنید. فقط همان کاربری برای ساختمان ذخیره می‌شود.</p>';
}
function makeBuildingFloors(basementCount,aboveGroundCount){
  const floors=[];
  for(let n=basementCount;n>=1;n--)floors.push({key:'B'+n,level:-n,title:'زیرزمین '+n});
  floors.push({key:'G',level:0,title:'همکف'});
  for(let n=1;n<aboveGroundCount;n++)floors.push({key:'F'+n,level:n,title:'طبقه '+n});
  return floors;
}
function startBuildingRegistration(){
  if(!spaces.length){show('<h3>ثبت ساختمان</h3><p>برای ثبت ساختمان ابتدا باید حداقل یک فضا ثبت شده باشد. هر ساختمان به دقیقاً یک فضا متصل می‌شود.</p><button id="buildingNoSpaceClose">متوجه شدم</button>');document.getElementById('buildingNoSpaceClose').onclick=close;return;}
  buildingDraft={name:'',spaceId:spaces[0].id,building_usage:null,aboveGroundCount:1,basementCount:0,files:[]};
  renderBuildingDetailsStep();
}
function renderBuildingDetailsStep(){
  const options=spaces.map(s=>'<option value="'+escapeBuildingText(s.id)+'" '+(s.id===buildingDraft.spaceId?'selected':'')+'>'+escapeBuildingText(s.name)+' ('+escapeBuildingText(s.id)+')</option>').join('');
  show('<h3>مشخصات اولیه ساختمان</h3><label>نام یا شناسه نمایشی ساختمان<input id="buildingNameInput" type="text" maxlength="100" placeholder="مثلاً ساختمان آموزشی شماره ۱" value="'+escapeBuildingText(buildingDraft.name)+'"></label><label>فضای متعلق به ساختمان<select id="buildingSpaceSelect">'+options+'</select></label><p class="hint">هر ساختمان فقط به یک فضا متصل می‌شود. یک فضا می‌تواند چند ساختمان داشته باشد.</p>'+buildingUsageMenu()+'<label>تعداد طبقات روی زمین (شامل همکف)<input id="aboveGroundCountInput" type="number" min="1" max="100" value="'+buildingDraft.aboveGroundCount+'"></label><label>تعداد طبقات زیرزمین<input id="basementCountInput" type="number" min="0" max="50" value="'+buildingDraft.basementCount+'"></label><p class="hint">برای مثال، ۳ طبقه روی زمین یعنی همکف، طبقه اول و طبقه دوم.</p><div class="row"><button id="buildingContinue">ادامه و تخصیص فایل‌ها</button><button id="buildingCancel" type="button">لغو</button></div>');
  const usageMenu=document.getElementById('buildingUsageMenu'),usageList=document.getElementById('buildingUsageList');
  function showUsageBranch(row){
    for(const item of usageList.children){const sub=item.querySelector('.building-usage-branch');if(sub){sub.hidden=item!==row;item.querySelector('.building-usage-group').setAttribute('aria-expanded',String(item===row));}}
  }
  function chooseBuildingUsage(value){
    buildingDraft.building_usage=value;
    document.getElementById('buildingUsageCaption').textContent='کاربری ساختمان: '+value;
    usageMenu.open=false;showUsageBranch(null);
  }
  for(const row of usageList.children){
    const groupButton=row.querySelector('.building-usage-group'),sub=row.querySelector('.building-usage-branch');
    if(sub){row.onpointerenter=e=>{if(e.pointerType!=='touch')showUsageBranch(row);};groupButton.onfocus=()=>showUsageBranch(row);groupButton.onclick=()=>showUsageBranch(row);}
    else groupButton.onclick=()=>chooseBuildingUsage(row.querySelector('[data-usage]').dataset.usage);
    row.querySelectorAll('[data-usage]').forEach(button=>button.onclick=()=>chooseBuildingUsage(button.dataset.usage));
  }
  usageMenu.ontoggle=()=>{if(!usageMenu.open)showUsageBranch(null);};
  usageMenu.onkeydown=e=>{if(e.key==='Escape'){usageMenu.open=false;document.getElementById('buildingUsageCaption').focus();}};
  document.getElementById('buildingContinue').onclick=()=>{
    const name=document.getElementById('buildingNameInput').value.trim(),spaceId=document.getElementById('buildingSpaceSelect').value;
    const above=Number(document.getElementById('aboveGroundCountInput').value),basement=Number(document.getElementById('basementCountInput').value);
    if(!name){say('برای ساختمان نام یا شناسه وارد کنید.');return;}
    if(!spaces.some(s=>s.id===spaceId)){say('فضای انتخاب‌شده معتبر نیست.');return;}
    if(!Number.isInteger(above)||above<1||above>100||!Number.isInteger(basement)||basement<0||basement>50){say('تعداد طبقات معتبر نیست؛ حداقل یک طبقه روی زمین (همکف) لازم است.');return;}
    buildingDraft={...buildingDraft,name,spaceId,building_usage:buildingDraft.building_usage,aboveGroundCount:above,basementCount:basement,files:[]};
    buildingDraft.floors=makeBuildingFloors(basement,above);renderBuildingFilesStep();
  };
  document.getElementById('buildingCancel').onclick=()=>{buildingDraft=null;close();};
}
function renderBuildingFilesStep(){
  const floorRows=buildingDraft.floors.map(f=>{
    const assigned=buildingDraft.files.find(x=>x.floorKey===f.key);
    return '<tr><td>'+escapeBuildingText(f.title)+' <small>('+(f.level>0?'+'+f.level:f.level)+')</small></td><td><input type="file" accept=".dxf,application/dxf" data-building-floor="'+f.key+'"><div class="floor-file-status" id="floorFileStatus-'+f.key+'">'+(assigned?'✓ '+escapeBuildingText(assigned.fileName)+' — '+assigned.polygonCount+' پلیگون شناسایی شد':'فایلی انتخاب نشده است.')+'</div></td></tr>';
  }).join('');
  show('<h3>تخصیص فایل DXF به طبقات</h3><p>ساختمان: <b>'+escapeBuildingText(buildingDraft.name)+'</b></p><p class="hint">روش معمول: برای هر طبقه فایل مستقل انتخاب کنید. اگر فایل‌ها آماده‌اند، می‌توانید چند فایل را یکجا انتخاب کنید؛ برنامه آن‌ها را به ترتیب فهرست طبقات تخصیص می‌دهد و نتیجه را در همین جدول نشان می‌دهد.</p><label>واحد مختصات فایل‌های DXF <select id="buildingDxfUnit"><option value="1">متر</option><option value="0.01">سانتی‌متر</option><option value="0.001">میلی‌متر</option></select></label><label>انتخاب یکجای فایل‌ها <input id="buildingBatchDxfInput" type="file" accept=".dxf,application/dxf" multiple></label><div class="building-floor-table"><table><thead><tr><th>طبقه</th><th>فایل DXF</th></tr></thead><tbody>'+floorRows+'</tbody></table></div><p class="hint">حداکثر حجم هر فایل ۸ مگابایت است. فایل‌ها در حافظه موقت مرورگر نگهداری می‌شوند و با بارگذاری مجدد صفحه از بین می‌روند.</p><p id="buildingFileSummary" class="hint"></p><div class="row"><button id="buildingSave" disabled>ثبت ساختمان</button><button id="buildingBack" type="button">بازگشت</button><button id="buildingCancel" type="button">لغو</button></div>');
  async function validateAndAssign(file,floorKey){
    const statusEl=document.getElementById('floorFileStatus-'+floorKey);
    if(!file){buildingDraft.files=buildingDraft.files.filter(x=>x.floorKey!==floorKey);if(statusEl)statusEl.textContent='فایلی انتخاب نشده است.';updateBuildingFileSummary();return false;}
    if(!/\.dxf$/i.test(file.name)){if(statusEl)statusEl.textContent='فقط فایل با پسوند DXF مجاز است.';say('فایل '+file.name+' پسوند DXF ندارد.');return false;}
    if(file.size>8*1024*1024){if(statusEl)statusEl.textContent='حداکثر حجم مجاز هر فایل ۸ مگابایت است.';say('حجم فایل '+file.name+' بیش از ۸ مگابایت است.');return false;}
    const signature=file.name+'|'+file.size+'|'+file.lastModified;
    if(buildingDraft.files.some(x=>x.signature===signature&&x.floorKey!==floorKey)){if(statusEl)statusEl.textContent='این فایل قبلاً به طبقه دیگری تخصیص یافته است.';say('فایل تکراری به دو طبقه تخصیص داده نمی‌شود.');return false;}
    if(statusEl)statusEl.textContent='در حال بررسی فایل…';
    try{
      const {rings,paths}=parseDxfGeometry(await file.text());
      const footprint=suggestedFootprint(rings);
      if(footprint<0)throw new Error('زیربنای بسته با مساحت مثبت پیدا نشد.');
      buildingDraft.files=buildingDraft.files.filter(x=>x.floorKey!==floorKey);
      buildingDraft.files.push({floorKey,file,fileName:file.name,fileSize:file.size,lastModified:file.lastModified,signature,polygonCount:rings.length,rings,paths,footprint,unit:Number(document.getElementById("buildingDxfUnit").value)});
      if(statusEl)statusEl.textContent='✓ '+file.name+' — '+rings.length+' پلیگون بسته شناسایی شد';
      updateBuildingFileSummary();return true;
    }catch(err){buildingDraft.files=buildingDraft.files.filter(x=>x.floorKey!==floorKey);if(statusEl)statusEl.textContent='خطا در بررسی: '+err.message;updateBuildingFileSummary();return false;}
  }
  content.querySelectorAll('[data-building-floor]').forEach(input=>input.onchange=async()=>{
    const file=input.files&&input.files[0];
    await validateAndAssign(file,input.dataset.buildingFloor);
    input.value='';
  });
  document.getElementById('buildingBatchDxfInput').onchange=async e=>{
    const files=Array.from(e.target.files||[]);
    const emptyFloors=buildingDraft.floors.filter(f=>!buildingDraft.files.some(x=>x.floorKey===f.key));
    if(files.length>emptyFloors.length){say('تعداد فایل‌ها از تعداد طبقات بدون فایل بیشتر است؛ فایل‌های اضافه نادیده گرفته می‌شوند.');}
    for(let i=0;i<Math.min(files.length,emptyFloors.length);i++)await validateAndAssign(files[i],emptyFloors[i].key);
    e.target.value='';
    updateBuildingFileSummary();
  };
  document.getElementById('buildingSave').onclick=saveBuildingRegistration;
  document.getElementById('buildingBack').onclick=()=>renderBuildingDetailsStep();
  document.getElementById('buildingCancel').onclick=()=>{buildingDraft=null;close();};
  updateBuildingFileSummary();
}
function updateBuildingFileSummary(){
  if(!buildingDraft)return;
  const count=buildingDraft.files.length,total=buildingDraft.floors.length;
  const summary=document.getElementById('buildingFileSummary'),save=document.getElementById('buildingSave');
  if(summary)summary.textContent='فایل‌های معتبر تخصیص‌یافته: '+count+' از '+total;
  if(save)save.disabled=count!==total||buildingDraft.floors.some(f=>!buildingDraft.files.some(x=>x.floorKey===f.key));
}
function saveBuildingRegistration(){
  if(!buildingDraft||buildingDraft.files.length!==buildingDraft.floors.length||buildingDraft.floors.some(f=>!buildingDraft.files.some(x=>x.floorKey===f.key))){say('برای تمام طبقات باید دقیقاً یک فایل DXF معتبر انتخاب شود.');return;}
  const record={id:'B'+(buildings.length+1),name:buildingDraft.name,spaceId:buildingDraft.spaceId,building_usage:buildingDraft.building_usage,aboveGroundCount:buildingDraft.aboveGroundCount,basementCount:buildingDraft.basementCount,floors:buildingDraft.floors.map(f=>({...f,...buildingDraft.files.find(x=>x.floorKey===f.key),planPlacementConfirmed:false,rooms:[]}))};
  buildings.push(record);buildingDraft=null;close();refreshBuildingList();say('اطلاعات ساختمان و تطبیق فایل‌های طبقات ثبت شد. هندسه‌ها هنوز وارد نقشه نشده‌اند.');
}
function confirmBuildingDelete(id){
  const b=buildings.find(x=>x.id===id);if(!b)return;
  show('<h3>حذف ساختمان</h3><p>اطلاعات ساختمان «'+escapeBuildingText(b.name)+'» و ارجاع فایل‌های آن حذف شود؟</p><div class="row"><button id="confirmBuildingDelete">حذف</button><button id="cancelBuildingDelete">انصراف</button></div>');
  document.getElementById('cancelBuildingDelete').onclick=close;
  document.getElementById('confirmBuildingDelete').onclick=()=>{b.floors.forEach(f=>removePlanLayer(f));if(activePlanPlacement?.buildingId===b.id)cancelFloorPlanPlacement();b.floors.forEach(f=>removePlanLayer(f));buildings=buildings.filter(x=>x.id!==b.id);close();refreshLists();say('اطلاعات ساختمان حذف شد.');};
}
function refreshBuildingList(){refreshLists();}
document.getElementById('addBuilding').onclick=document.getElementById('addBuildingSide').onclick=startBuildingRegistration;

/* Floor-plan placement: one independent pose per floor. */
const EARTH_CIRCUMFERENCE=40075016.68557849, RAD=Math.PI/180;
let activePlanPlacement=null;
const planLayers=new Map();
function findFloor(buildingId,floorKey){const b=buildings.find(x=>x.id===buildingId);return b?{building:b,floor:b.floors.find(f=>f.key===floorKey)}:null;}
function floorCadCenter(f){
 const rings=Array.isArray(f.rings)?f.rings:[];let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const ring of rings)for(const point of ring){if(!Array.isArray(point)||point.length<2)continue;const x=Number(point[0]),y=Number(point[1]);if(!Number.isFinite(x)||!Number.isFinite(y))continue;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
 if(!Number.isFinite(minX))throw new Error('هندسه DXF معتبر نیست یا پلیگون بسته ندارد.');
 return [(minX+maxX)/2,(minY+maxY)/2];
}
function mapWorld(g,z=0){const n=256*2**z;return [(g.lon+180)/360*n,(1-Math.asinh(Math.tan(g.lat*RAD))/Math.PI)/2*n];}
function mapInverse(x,y,n){return [((x/n*360)%360+360)%360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/n)))/RAD];}
function cadOffsetPixels(pt,g,z){
 const angle=g.clockwise_deg*RAD,x=pt[0]-g.cad_center[0],y=pt[1]-g.cad_center[1];
 const k=g.meters_per_unit*256*2**z/(EARTH_CIRCUMFERENCE*Math.cos(g.lat*RAD));
 return [k*(x*Math.cos(angle)+y*Math.sin(angle)),k*(x*Math.sin(angle)-y*Math.cos(angle))];
}
function cadToGeographic(pt,g){
 const w=mapWorld(g,0),d=cadOffsetPixels(pt,g,0),ll=mapInverse(w[0]+d[0],w[1]+d[1],256);
 return {lat:ll[1],lon:ll[0]};
}
function makePlanGeometry(f){
 const center=f.planPlacement?.cad_center||floorCadCenter(f);
 return [...f.rings,...(f.paths||[])].map(ring=>ring.map(([x,y])=>[x-center[0],center[1]-y]));
}
function makePlanSvg(f,ghost=false){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),g=document.createElementNS(ns,'g');
 svg.setAttribute('class','floor-plan-overlay'+(ghost?' floor-plan-ghost':''));
 svg.setAttribute('aria-hidden','true');svg.setAttribute('width','1');svg.setAttribute('height','1');svg.style.cssText='position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none';
 const geometry=makePlanGeometry(f);
 const defs=document.createElementNS(ns,'defs'), pattern=document.createElementNS(ns,'pattern'), hatch=document.createElementNS(ns,'path');
 pattern.id='footprint-hatch';pattern.setAttribute('width','8');pattern.setAttribute('height','8');pattern.setAttribute('patternUnits','userSpaceOnUse');
 hatch.setAttribute('d','M0 8L8 0');hatch.setAttribute('stroke','#ffcf4a');pattern.append(hatch);defs.append(pattern);svg.append(defs);
 geometry.forEach((points,index)=>{
  const closed=index<f.rings.length;
  const poly=document.createElementNS(ns,closed?'polygon':'polyline');
  poly.setAttribute('points',points.map(p=>p[0]+','+p[1]).join(' '));
  poly.setAttribute('fill',!closed?'none':index===f.footprint?'url(#footprint-hatch)':ghost?'#9b59b633':'#2878b522');
  poly.setAttribute('stroke',ghost?'#8e44ad':'#1769aa');
  poly.setAttribute('stroke-width',index===f.footprint?'2.5':'1.5');
  poly.setAttribute('vector-effect','non-scaling-stroke');
  g.append(poly);
 });
 if(!ghost){
  const [cx,cy]=f.planPlacement.cad_center;
  for(const room of f.rooms||[]){
   const a=room.captionCAD;if(!a||!room.label)continue;
   const t=document.createElementNS(ns,'text');t.setAttribute('text-anchor','middle');t.setAttribute('direction','rtl');t.setAttribute('font-size',a.size);t.style.cssText='fill:#102928;stroke:white;paint-order:stroke;stroke-width:.16em';
   for(const [i,line] of [room.label,room.area_m2.toLocaleString('fa-IR',{maximumFractionDigits:2})+' مترمربع'].entries()){
    const span=document.createElementNS(ns,'tspan');span.setAttribute('x',a.x-cx);span.setAttribute('y',cy-a.y+(i?1:-.2)*a.size);span.textContent=line;t.append(span);
   }g.append(t);
  }
 }
 svg.append(g);map.getPanes().overlayPane.append(svg);return {svg,group:g};
}
function drawPlanLayer(f,ghost=false){
 if(!f.planPlacement)return null;
 const item=makePlanSvg(f,ghost);
 positionPlanLayer(item,f.planPlacement);
 item.group.setAttribute('opacity',ghost?'.72':'1');
 return item;
}
function positionPlanLayer(item,p){
 const z=map.getZoom();
 const k=p.meters_per_unit*map.options.crs.scale(z)/(EARTH_CIRCUMFERENCE*Math.cos(p.lat*RAD));
 const origin=map.latLngToLayerPoint([p.lat,p.lon]),[dx,dy]=cadOffsetPixels(p.cad_center,p,z);
 L.DomUtil.setPosition(item.svg,origin);
 item.group.setAttribute('transform','translate('+dx+' '+dy+') rotate('+p.clockwise_deg+') scale('+k+')');
}
let visiblePlanFloor=null;
function removePlanLayer(f){const layer=planLayers.get(f);if(layer){layer.remove();planLayers.delete(f);}}
function hideAllFloorPlans(){for(const [f,item] of planLayers){item.remove();planLayers.delete(f);}visiblePlanFloor=null;}
function showFloorPlan(buildingId,floorKey){
 const found=findFloor(buildingId,floorKey);if(!found||!found.floor.rings?.length){say('هندسه DXF این طبقه در دسترس نیست.');return;}
 if(activePlanPlacement)cancelFloorPlanPlacement();
 hideAllFloorPlans();const f=found.floor;visiblePlanFloor=f;
 if(!f.planPlacement)f.planPlacement={lat:map.getCenter().lat,lon:map.getCenter().lng,cad_center:floorCadCenter(f),meters_per_unit:Number(f.unit)||1,clockwise_deg:0,provisional:true};
 if(!map.hasLayer(satellite)){satellite.addTo(map);if(map.hasLayer(osm))map.removeLayer(osm);}
 const item=drawPlanLayer(f,false);if(item)planLayers.set(f,{...item,remove:()=>item.svg.remove()});
 say('پلان '+f.title+' نمایش داده شد؛ سایر پلان‌های ساختمان پنهان هستند.');
}
function openFloorPlanEditor(buildingId,floorKey){
 const found=findFloor(buildingId,floorKey);if(!found?.floor)return;
 if(activePlanPlacement)cancelFloorPlanPlacement();
 if(found.floor.planPlacementConfirmed)showFloorPlan(buildingId,floorKey);
 const category=Array.from(buildingUsageGroups).find(([,types])=>types.includes(found.building.building_usage))?.[0];
 openFloorLabels(found.building,found.floor,()=>{refreshLists();renderFloorPlan(found.floor);},category);
}
function renderFloorPlan(f){
 if(visiblePlanFloor!==f){removePlanLayer(f);return;}
 removePlanLayer(f);if(!f?.planPlacement)return;
 const item=drawPlanLayer(f,false);if(!item)return;
 planLayers.set(f,{...item,remove:()=>item.svg.remove()});
}
function redrawAllFloorPlans(){
 for(const [f,item] of planLayers){item.remove();planLayers.delete(f);}
 if(visiblePlanFloor?.planPlacement){const item=drawPlanLayer(visiblePlanFloor,false);if(item)planLayers.set(visiblePlanFloor,{...item,remove:()=>item.svg.remove()});}
}
function updateAllPlanOverlays(){
 for(const [f,item] of planLayers){
  const p=f.planPlacement,z=map.getZoom(),k=p.meters_per_unit*map.options.crs.scale(z)/(EARTH_CIRCUMFERENCE*Math.cos(p.lat*RAD));
  const origin=map.latLngToLayerPoint([p.lat,p.lon]),[dx,dy]=cadOffsetPixels(p.cad_center,p,z);
  L.DomUtil.setPosition(item.svg,origin);item.group.setAttribute('transform','translate('+dx+' '+dy+') rotate('+p.clockwise_deg+') scale('+k+')');
 }
 if(activePlanPlacement?.ghost){const p=activePlanPlacement.ghostPose;if(p)drawActiveGhost(p);}
}
map.on('zoom viewreset moveend',updateAllPlanOverlays);
function lockLandSpaceEditing(){
 const locked=[];
 [landGroup,spaceGroup].forEach(group=>group.eachLayer(layer=>{
  const layers=typeof layer.eachLayer==='function'?(()=>{const a=[];layer.eachLayer(x=>a.push(x));return a;})():[layer];
  layers.forEach(item=>{if(!item.pm)return;const wasEnabled=typeof item.pm.enabled==='function'&&item.pm.enabled();if(wasEnabled)item.pm.disable();locked.push({layer:item,wasEnabled});});
 }));
 if(map.pm){map.pm.disableGlobalEditMode?.();map.pm.disableGlobalDragMode?.();map.pm.disableGlobalRotateMode?.();}
 return locked;
}
function restoreLandSpaceEditing(locked){(locked||[]).forEach(x=>{if(x.wasEnabled&&x.layer.pm&&!x.layer.pm.enabled())x.layer.pm.enable({snappable:snapOn});});}
function beginFloorPlanPlacement(buildingId,floorKey){
 const found=findFloor(buildingId,floorKey);if(!found||!Array.isArray(found.floor.rings)||!found.floor.rings.length){say('هندسه DXF این طبقه در دسترس نیست؛ فایل را دوباره تخصیص دهید.');return;}
 if(activePlanPlacement)cancelFloorPlanPlacement();
 const f=found.floor,prior=f.planPlacement;
 if(!map.hasLayer(satellite)){satellite.addTo(map);if(map.hasLayer(osm))map.removeLayer(osm);}
 hideAllFloorPlans();visiblePlanFloor=f;
 activePlanPlacement={building:found.building,buildingId,floorKey,floor:f,rotation:prior?.clockwise_deg||0,pose:prior?{...prior}:{lat:map.getCenter().lat,lon:map.getCenter().lng,cad_center:floorCadCenter(f),meters_per_unit:Number(f.unit)||1,clockwise_deg:0},ghost:null,ghostPose:null,positioned:false,lastPointer:null,lockedLayers:lockLandSpaceEditing()};
 const controls=document.getElementById('planPlacementControls');if(controls)controls.hidden=false;map.getContainer().style.cursor='crosshair';
 document.getElementById('confirmPlanPlacement').disabled=true;
 drawActiveGhost(activePlanPlacement.pose);
 say('پلان '+f.title+' به نشانگر متصل است؛ حرکت ماوس محل تقریبی را تعیین می‌کند. کلیک، محل تقریبی را ثابت می‌کند. زیربنای پیشنهادی با هاشور مشخص است.');
}
function drawActiveGhost(pose){
 const p=activePlanPlacement;if(!p)return;
 if(p.ghost)positionPlanLayer(p.ghost,pose);
 else p.ghost=drawPlanLayer({...p.floor,planPlacement:pose},true);
 p.ghostPose=pose;
}
function updateFloorPlanGhost(latlng){
 const p=activePlanPlacement;if(!p)return;
 const pose={...p.pose,lat:latlng.lat,lon:L.Util.wrapNum(latlng.lng,[-180,180],true),clockwise_deg:p.rotation};
 drawActiveGhost(pose);
}
function cancelFloorPlanPlacement(){
 if(!activePlanPlacement)return;
 activePlanPlacement.ghost?.svg.remove();restoreLandSpaceEditing(activePlanPlacement.lockedLayers);activePlanPlacement=null;
 const controls=document.getElementById('planPlacementControls');if(controls)controls.hidden=true;
 map.getContainer().style.cursor='';
 if(visiblePlanFloor?.planPlacement)renderFloorPlan(visiblePlanFloor);
 say('جانمایی لغو شد؛ تغییرات ذخیره نشد.');
}
function commitFloorPlanPlacement(){
 const p=activePlanPlacement;if(!p?.positioned||!p.ghostPose)return;
 p.ghost?.svg.remove();
 const placement={...p.ghostPose,cad_center:floorCadCenter(p.floor),meters_per_unit:Number(p.floor.unit)||1,clockwise_deg:p.rotation,provisional:false};
 p.floor.planPlacement=placement;p.floor.planPlacementConfirmed=true;
 hideAllFloorPlans();visiblePlanFloor=p.floor;renderFloorPlan(p.floor);
 restoreLandSpaceEditing(p.lockedLayers);activePlanPlacement=null;const controls=document.getElementById('planPlacementControls');if(controls)controls.hidden=true;
 map.getContainer().style.cursor='';refreshLists();
 say('جانمایی این طبقه تأیید شد؛ طبقات دیگر تغییر نکردند.');
}
map.on('mousemove',e=>{
 const p=activePlanPlacement;if(!p)return;
 if(!p.positioned)updateFloorPlanGhost(e.latlng);
});
map.on('click',e=>{
 const p=activePlanPlacement;if(!p||p.positioned)return;
 updateFloorPlanGhost(e.latlng);p.positioned=true;
 document.getElementById('confirmPlanPlacement').disabled=false;
 say('برای جابه‌جایی Alt+کشیدن چپ و برای چرخش Alt+کشیدن راست. پس از بررسی، جانمایی را تأیید کنید.');
});
const placementGestureContainer=map.getContainer();
placementGestureContainer.addEventListener('mousedown',e=>{
 const p=activePlanPlacement;
 if(!p?.positioned||!e.altKey||![0,2].includes(e.button))return;
 e.preventDefault();e.stopImmediatePropagation();
 p.drag={button:e.button,start:map.mouseEventToContainerPoint(e),pose:{...p.ghostPose}};
},{capture:true});
window.addEventListener('mousemove',e=>{
 const p=activePlanPlacement,d=p?.drag;if(!d||!e.altKey)return;
 const now=map.mouseEventToContainerPoint(e),c=map.latLngToContainerPoint([d.pose.lat,d.pose.lon]);
 if(d.button===0){
  const ll=map.containerPointToLatLng(c.add(now.subtract(d.start)));
  drawActiveGhost({...d.pose,lat:ll.lat,lon:ll.lng});
 }else{
  const angle=q=>Math.atan2(q.y-c.y,q.x-c.x)/RAD;
  p.rotation=(d.pose.clockwise_deg+angle(now)-angle(d.start)+720)%360;
  drawActiveGhost({...d.pose,clockwise_deg:p.rotation});
 }
},{capture:true});
for(const event of ['mouseup','blur'])window.addEventListener(event,()=>{if(activePlanPlacement)activePlanPlacement.drag=null;});
placementGestureContainer.addEventListener('contextmenu',e=>{if(activePlanPlacement?.positioned&&e.altKey){e.preventDefault();e.stopImmediatePropagation();}},true);
document.getElementById('confirmPlanPlacement').addEventListener('click',commitFloorPlanPlacement);
document.getElementById('cancelPlanPlacement')?.addEventListener('click',cancelFloorPlanPlacement);
document.addEventListener('keydown',e=>{if(activePlanPlacement&&e.key==='Escape'){e.preventDefault();cancelFloorPlanPlacement();}});
