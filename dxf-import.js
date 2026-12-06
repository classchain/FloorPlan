/* DXF boundary reader inspired by the Main-1 FloorPlan workflow.
   Supports closed LWPOLYLINE/POLYLINE (including bulge arcs) and CIRCLE.
   Coordinates remain in CAD units until interactive map placement. */
function parseDxfGeometry(source) {
  const lines = source.replace(/^\uFEFF/, '').trimEnd().split(/\r\n|\n|\r/);
  if (lines.length < 4 || lines.length % 2) throw new Error('ساختار فایل DXF معتبر نیست.');
  let section = '', entity = null, groups = [], polyline = null;
  const rings = [], paths = []; let vertexCount = 0;
  const TAU = Math.PI * 2;
  const add = (points, closed) => {
    if (points.length < (closed ? 3 : 2)) return;
    if (points.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return;
    if (!closed) { paths.push(points); return; }
    if (points.length > 2 && Math.hypot(points[0][0]-points.at(-1)[0], points[0][1]-points.at(-1)[1]) < 1e-9) points.pop();
    if (points.length >= 3) rings.push(points);
    if (rings.length > 1000) throw new Error('تعداد پلیگون‌های فایل بیش از حد مجاز است.');
  };
  const arcPoints = (cx, cy, radius, start, sweep, includeEnd=true) => {
    const n = Math.max(8, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
    const count = includeEnd ? n + 1 : n;
    return Array.from({length:count}, (_,i) => { const a=start+sweep*i/n; return [cx+radius*Math.cos(a), cy+radius*Math.sin(a)]; });
  };
  const expandBulges = (pts, bulges, closed) => {
    const out=[];
    for(let i=0;i<pts.length;i++){
      const p=pts[i], q=pts[(i+1)%pts.length]; out.push(p);
      const b=Number(bulges[i]||0); if(!b || (!closed && i===pts.length-1)) continue;
      const dx=q[0]-p[0], dy=q[1]-p[1], chord=Math.hypot(dx,dy);
      if(chord<1e-9) continue;
      const sweep=4*Math.atan(b), radius=chord*(1+b*b)/(4*Math.abs(b));
      const mid=[(p[0]+q[0])/2,(p[1]+q[1])/2], offset=chord*(1-b*b)/(4*b);
      const cx=mid[0]-dy/chord*offset, cy=mid[1]+dx/chord*offset;
      const start=Math.atan2(p[1]-cy,p[0]-cx), extra=arcPoints(cx,cy,radius,start,sweep,false).slice(1);
      out.push(...extra);
    }
    return out;
  };
  const flush = () => {
    const get = code => groups.find(g=>g[0]===code)?.[1];
    const num = code => get(code)==null ? NaN : Number(get(code));
    const flag = Number(get(70)||0);
    if(entity==='SECTION'){section=get(2)||'';return;}
    if(entity==='ENDSEC'){section='';polyline=null;return;}
    if(section!=='ENTITIES') return;
    if(entity==='LWPOLYLINE'){
      const pts=[], bulges=[];
      for(const [code,value] of groups){
        if(code===10){pts.push([Number(value),NaN]);bulges.push(0);}
        else if(code===20&&pts.length)pts[pts.length-1][1]=Number(value);
        else if(code===42&&pts.length)bulges[pts.length-1]=Number(value);
      }
      add(expandBulges(pts,bulges,!!(flag&1)),!!(flag&1));
    } else if(entity==='POLYLINE'){
      polyline={points:[],bulges:[],closed:!!(flag&1),unsupported:!!(flag& (8|16|64))};
    } else if(entity==='VERTEX'&&polyline){polyline.points.push([num(10),num(20)]);polyline.bulges.push(Number(get(42)||0));}
    else if(entity==='SEQEND'&&polyline){if(!polyline.unsupported)add(expandBulges(polyline.points,polyline.bulges,polyline.closed),polyline.closed);polyline=null;}
    else if(entity==='LINE') add([[num(10),num(20)],[num(11),num(21)]],false);
    else if(entity==='ARC'){
      const start=num(50)*TAU/360,sweep=((num(51)-num(50))%360+360)%360*TAU/360;
      if(num(40)>0 && sweep>0)add(arcPoints(num(10),num(20),num(40),start,sweep),false);
    } else if(entity==='CIRCLE'){
      const x=num(10),y=num(20),r=num(40); if(r>0&&Number.isFinite(x+y+r))add(arcPoints(x,y,r,0,TAU,false),true);
    }
    if(entity==='LWPOLYLINE'||entity==='POLYLINE'||entity==='VERTEX'){
      vertexCount += groups.filter(g=>g[0]===10).length;
      if(vertexCount>150000) throw new Error('فایل DXF بیش از حد بزرگ است.');
    }
  };
  for(let i=0;i+1<lines.length;i+=2){
    const code=Number(lines[i].trim()), value=lines[i+1].trim();
    if(!Number.isFinite(code)) continue;
    if(code===0){flush();entity=value;groups=[];} else groups.push([code,value]);
  }
  flush();
  if(!rings.length) throw new Error('هیچ پلیگون بسته‌ای در فایل پیدا نشد. در CAD مرز را به‌صورت Closed Polyline ببندید.');
  return {rings,paths};
}
function parseDxfBoundaries(source){return parseDxfGeometry(source).rings;}
function suggestedFootprint(rings){
  let best=-1,largest=0;
  rings.forEach((ring,i)=>{
    const [x,y]=ring[0]; let twiceArea=0;
    for(let j=1;j+1<ring.length;j++){
      const a=ring[j],b=ring[j+1]; twiceArea+=(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x);
    }
    if(Math.abs(twiceArea)>largest){largest=Math.abs(twiceArea);best=i;}
  });
  return best;
}
