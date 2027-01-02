// Integrate one step in world coordinates. No DOM, camera or save side effects.
// The renderer owns the frame clock and decides when a disturbance starts/ends.
function stepAtlasPhysics(nodes,edges,regions,st,dt,frozen){
    const acc=new Map(nodes.map(p=>[p.id,{x:0,y:0}]));
    const add=(p,fx,fy)=>{if(!frozen(p)){const f=acc.get(p.id);f.x+=fx;f.y+=fy}};
    const extent=p=>p.card&&p.bounds?{x:p.bounds.w/2,y:p.bounds.h/2}:{x:p.r*(p.glyphScale||1),y:p.r*(p.glyphScale||1)};
    const ext=new Map(nodes.map(p=>[p.id,extent(p)]));
    for(const p of nodes){
      const a=st.home.get(p.id),c=st.centers.get(st.at.get(p.id));
      // Local position memory, but do not tether an outlier to an arbitrarily
      // distant drop point. Clamp only the spring's anchor, never the vertex.
      if(a){
        let hx=a.x,hy=a.y;
        if(c){const dx=hx-c.x,dy=hy-c.y,d=Math.hypot(dx,dy);if(d>c.radius){hx=c.x+dx*c.radius/d;hy=c.y+dy*c.radius/d}}
        add(p,(hx-p.x)*.005,(hy-p.y)*.005);
      }
      if(c){const dx=c.x-p.x,dy=c.y-p.y,d=Math.hypot(dx,dy)||1;
        const f=Math.min(55,d*.0012+Math.max(0,d-c.radius)*.018);
        add(p,dx/d*f,dy/d*f);
      }
    }
    for(const {a,b} of edges){
      if(regions.length&&st.at.get(a.id)!==st.at.get(b.id))continue;
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len,A=ext.get(a.id),B=ext.get(b.id);
      const target=Math.max(a.ground||b.ground?90:126,(A.x+B.x)*Math.abs(ux)+(A.y+B.y)*Math.abs(uy)+60);
      const f=Math.max(-7,Math.min(48,(len-target)*.032));add(a,ux*f,uy*f);add(b,-ux*f,-uy*f);
    }
    // Uniform grid with an influence radius, not text rectangles.
    // At most the visible active range participates; fixed objects are obstacles.
    // Visit each pair only in the first cell shared by their two bounds.
    // This avoids building a per-frame Set of composite record IDs.
    const cells=new Map(),cell=270;
    for(const p of nodes){const A=ext.get(p.id),reach=Math.max(A.x,A.y)+135;
      A.left=Math.floor((p.x-reach)/cell);A.top=Math.floor((p.y-reach)/cell);
      for(let i=A.left;i<=Math.floor((p.x+reach)/cell);i++)
      for(let j=A.top;j<=Math.floor((p.y+reach)/cell);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,{x:i,y:j,bucket:[]});cells.get(k).bucket.push(p)}
    }
    let conflicts=0;
    for(const {x,y,bucket} of cells.values())for(let i=0;i<bucket.length;i++)for(let j=0;j<i;j++){
      const a=bucket[j],b=bucket[i],A=ext.get(a.id),B=ext.get(b.id);
      if(x!==Math.max(A.left,B.left)||y!==Math.max(A.top,B.top))continue;
      if(frozen(a)&&frozen(b))continue;
      let dx=b.x-a.x,dy=b.y-a.y;if(Math.hypot(dx,dy)<.01){dx=a.id<b.id?1:-1;dy=.4}
      const len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
      // General repulsion gives room below each glyph without treating its
      // label as a rigid body; contact uses circle/rectangle extents only.
      const distance=Math.max(0,len-((A.x+B.x)*Math.abs(ux)+(A.y+B.y)*Math.abs(uy)));
      let fx=ux*Math.max(0,(150-distance)*.018),fy=uy*Math.max(0,(150-distance)*.018);
      const ox=A.x+B.x+10-Math.abs(dx),oy=A.y+B.y+10-Math.abs(dy);
      if(ox>0&&oy>0){
        conflicts++;
        if(a.card||b.card){if(ox<oy)fx+=Math.sign(dx)*Math.min(18,ox*.25);else fy+=Math.sign(dy)*Math.min(18,oy*.25)}
        else{const overlap=Math.max(0,A.x+B.x+10-len);fx+=ux*overlap*.23;fy+=uy*overlap*.23}
      }
      add(a,-fx,-fy);add(b,fx,fy);
    }
    let speed=0,moved=0;const damp=Math.pow(.82,dt);
    for(const p of nodes){
      if(frozen(p)){p.vx=p.vy=0;continue}
      const f=acc.get(p.id);
      if(Math.hypot(f.x,f.y)<.038&&Math.hypot(p.vx||0,p.vy||0)<.16){p.vx=p.vy=0;continue}
      const ramp=Math.max(1,Math.hypot(f.x,f.y)/14);p.vx=((p.vx||0)+f.x/ramp*dt)*damp;p.vy=((p.vy||0)+f.y/ramp*dt)*damp;
      const cap=Math.max(1,Math.hypot(p.vx,p.vy)/48);p.vx/=cap;p.vy/=cap;
      p.x+=p.vx*dt;p.y+=p.vy*dt;const v=Math.hypot(p.vx,p.vy);speed=Math.max(speed,v);if(v>.1)moved++;
    }
    return {speed,moved,conflicts};
}
