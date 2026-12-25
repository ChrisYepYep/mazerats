/* The MAZE RATS logo, drawn: solid cream letters with a maze pressed into them
   and a slim teal route through each. Any <canvas data-logo="size"> is drawn;
   data-rows="2" stacks the words, data-route shows the teal route. */
(function () {
"use strict";
function RNG(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const GL={
M:['11000000011','11100000111','11110001111','11111011111','11011111011','11001110011','11000100011','11000000011','11000000011','11000000011'],
A:['000111000','000111000','001111100','001101100','011101110','011000110','111111111','111111111','110000011','110000011'],
Z:['111111111','111111111','000000111','000001110','000011100','000111000','001110000','011100000','111111111','111111111'],
E:['11111111','11111111','11000000','11000000','11111100','11111100','11000000','11000000','11111111','11111111'],
R:['111111100','111111110','110000011','110000011','111111110','111111100','110011100','110001110','110000111','110000011'],
T:['1111111111','1111111111','0000110000','0000110000','0000110000','0000110000','0000110000','0000110000','0000110000','0000110000'],
S:['01111110','11111111','11000000','11000000','11111110','01111111','00000011','00000011','11111111','01111110']};
/* rows: [[word, xCell, yCell]...]; bridges: extra cells. Returns block map (0 none, 1 floor, 2 wall), per-block letter index and route. */
function buildMaze(rows,seed,{bridges=[],from,to,gap=2}={}){const R=RNG(seed);const cells=new Map();let n=0;const letters=[];
 for(const[w,x0,y0]of rows){let x=x0;for(const ch of w){const G=GL[ch];G.forEach((r,j)=>[...r].forEach((b,i)=>{if(b=='1')cells.set((x+i)+','+(y0+j),n)}));letters.push({ch,x,y:y0,w:G[0].length});x+=G[0].length+gap;n++}}
 bridges.forEach(([x,y])=>{if(!cells.has(x+','+y))cells.set(x+','+y,-1)});
 const kk=(a,b)=>a<b?a+'|'+b:b+'|'+a,open=new Set(),seen=new Set(),nb=s=>{const[x,y]=s.split(',').map(Number);return[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>(x+a)+','+(y+b)).filter(p=>cells.has(p))};
 for(const s of cells.keys()){if(seen.has(s))continue;seen.add(s);const st=[s];while(st.length){const c=st[st.length-1];const o=nb(c).filter(p=>!seen.has(p));if(!o.length){st.pop();continue}const p=o[R()*o.length|0];open.add(kk(c,p));seen.add(p);st.push(p)}}
 const walk=s=>{const p={[s]:null},q=[s];let last=s;while(q.length){last=q.shift();for(const m of nb(last))if(!(m in p)&&open.has(kk(last,m))){p[m]=last;q.push(m)}}return[last,p]};
 const routes=[];const trace=(e,p)=>{const o=[];while(e){o.push(e.split(',').map(Number));e=p[e]}return o};
 if(from){const[,p]=walk(from+'');routes.push(trace(to+'',p).reverse())}
 else letters.forEach((l,i)=>{const s=[...cells].find(([,v])=>v==i)[0];const[a]=walk(s);const[b,p]=walk(a);routes.push(trace(b,p))});
 let X=0,Y=0;for(const s of cells.keys()){const[x,y]=s.split(',').map(Number);X=Math.max(X,x);Y=Math.max(Y,y)}X=X*2+3;Y=Y*2+3;
 const map=[],own=[];const has=(x,y)=>cells.has(x+','+y);for(let y=0;y<Y;y++){map[y]=[];own[y]=[];for(let x=0;x<X;x++){const i=x>>1,j=y>>1;const near=[[i,j],[i-(x&1?0:1),j],[i,j-(y&1?0:1)],[i-(x&1?0:1),j-(y&1?0:1)]].filter(p=>has(...p));let v=near.length?2:0;
  if(x&1&&y&1)v=has(i,j)?1:0;else if(x&1){if(has(i,j-1)&&has(i,j)&&open.has(kk(i+','+(j-1),i+','+j)))v=1}else if(y&1){if(has(i-1,j)&&has(i,j)&&open.has(kk((i-1)+','+j,i+','+j)))v=1}
  map[y][x]=v;own[y][x]=near.length?cells.get(near[0]+''):-1}}
 const red=new Set();routes.forEach(r=>r.forEach((p,i)=>{red.add((p[0]*2+1)+','+(p[1]*2+1));if(i){const q=r[i-1];red.add((p[0]+q[0]+1)+','+(p[1]+q[1]+1))}}));
 return{map,own,X,Y,letters,routes,red,at:(x,y)=>(map[y]&&map[y][x])||0}}
const LOGO={face:'#fffdf4',groove:'#ede5d0',line:'#12a39a',edge:'#1d2b3a',side:'#1d2b3a',lw:.62};
function logoFlat(g,m,{u,ox,oy,d,o=Math.max(2,u*.45),c={}}){c={...LOGO,...c};const at=m.at,R=(x,y,k,p,col)=>{g.fillStyle=col;g.fillRect(ox+x*u-p+k,oy+y*u-p+k,u+2*p+.4,u+2*p+.4)};
 const all=f=>{for(let y=0;y<m.Y;y++)for(let x=0;x<m.X;x++){const v=at(x,y);if(v)f(x,y,v)}};
 for(let k=d;k>=0;k--)all((x,y)=>R(x,y,k,o,k?c.side:c.edge));
 all((x,y)=>R(x,y,0,0,c.face));all((x,y,v)=>{if(v==1)R(x,y,0,0,c.groove)});
 if(c.line)m.routes.forEach(r=>{g.strokeStyle=c.line;g.lineWidth=u*c.lw;g.lineCap=g.lineJoin='round';g.beginPath();r.forEach((p,i)=>{const X=ox+(p[0]*2+1.5)*u,Y=oy+(p[1]*2+1.5)*u;i?g.lineTo(X,Y):g.moveTo(X,Y)});g.stroke()})}
function draw(el) {
    const u = +el.dataset.logo, two = el.dataset.rows === "2", d = +(el.dataset.depth || 0);
    const m = buildMaze(two ? [["MAZE", 0, 0], ["RATS", 1, 12]] : [["MAZE", 0, 0], ["RATS", 52, 0]], 12, { gap: 3 });
    const k = 2, uu = u * k / 2, o = Math.max(2, uu * .45);
    el.width = Math.ceil(m.X * uu + d * k + o * 2); el.height = Math.ceil(m.Y * uu + d * k + o * 2);
    logoFlat(el.getContext("2d"), m, { u: uu, ox: o, oy: o, d: d * k, c: el.dataset.route === undefined ? { line: null, groove: "#fffdf4" } : {} });
}
window.MazeLogo = { draw, all: root => (root || document).querySelectorAll("canvas[data-logo]:not([data-drawn])").forEach(el => { draw(el); el.dataset.drawn = "1"; }) };
window.MazeLogo.all();
})();
