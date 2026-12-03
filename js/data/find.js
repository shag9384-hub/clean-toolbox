/* 세수해 주소·동네 이름 → 시·군·구 찾기 (지도 검색과 관리자 주소 인식에 같이 씀) */
(function(){
const all=window.SESU_REGIONS||{},DONGS=window.SESU_DONGS||{};
const ALIAS={};for(let [r,s] of Object.entries({'서울':'서울특별시 서울시','부산':'부산광역시 부산시','대구':'대구광역시 대구시','인천':'인천광역시 인천시','전남광주':'전남광주통합특별시 전남광주특별시 광주광역시 광주 전라남도 전남','대전':'대전광역시 대전시','울산':'울산광역시 울산시','세종':'세종특별자치시','경기':'경기도','강원':'강원도 강원특별자치도','충북':'충청북도','충남':'충청남도','전북':'전라북도 전북특별자치도','경북':'경상북도','경남':'경상남도','제주':'제주특별자치도 제주도'}))for(let a of (r+' '+s).split(' '))ALIAS[a]=r;
const core=s=>s.replace(/[\d.·,]+가?(동|읍|면|리)$/,'').replace(/(동|읍|면|리|가)$/,'');const PLACES=Object.entries(DONGS).flatMap(([k,v])=>{let i=k.indexOf(' ');return v.split(' ').map(name=>({r:k.slice(0,i),n:k.slice(i+1),name,c:/구$/.test(name)?name.slice(0,-1):core(name)}))});
function search(ts,sido){let hits=new Map;let add=(r,n,via)=>{if(sido&&r!==sido)return;let k=r+' '+n;if(!hits.has(k))hits.set(k,{r,n,via})};
for(let t of ts)for(let r in all)for(let n of all[r]){let nc=n.replace(/(시|군|구)$/,'');if(t===n||t===nc&&nc.length>1||/시$/.test(n)&&t.startsWith(n)&&t.length>n.length)add(r,n,'')}
if(!hits.size)for(let t of ts){let tc=core(t);for(let p of PLACES)if(p.name===t||tc.length>1&&p.c.startsWith(tc)&&(t===tc||p.c===tc))add(p.r,p.n,p.name)}
if(!hits.size)for(let t of ts){if(!/(로|길)\d*(번?길)?$/.test(t))continue;let tc=t.replace(/(\d+)?(번?길|대로|로|길)[\d\-]*$/,'').replace(/(\d+)?(번?길|대로|로)$/,'');for(let p of PLACES)if(p.c.length>1&&tc.startsWith(p.c))add(p.r,p.n,p.name+' 부근')}
if(!hits.size&&ts.length){let q=ts.join('');for(let r in all)for(let n of all[r])if((r+n).includes(q))add(r,n,'')}
return [...hits.values()]}
function findPlaces(raw){let sido=null,sidoT=[];let ts=raw.split(/[\s,()·]+/).filter(Boolean).filter(t=>{if(ALIAS[t]&&!sido){sido=ALIAS[t];sidoT.push(t);return false}return true});let res;
if(!ts.length&&sido)res=search(sidoT,null).filter(x=>x.r!==sido).concat(all[sido].map(n=>({r:sido,n,via:''})));/* "광주", "제주"처럼 시·도 이름만 입력 */
else{res=search(ts,sido);if(!res.length&&sido)res=search(ts,null)}
return res.slice(0,40)}
/* 주소 한 줄 → {r,n,dong,cands}: 첫 결과의 시·군·구, 그 안에서 주소에 적힌 읍·면·동 */
function locate(addr){let cands=findPlaces(addr);if(!cands.length)return {cands};let {r,n,via}=cands[0],k=r+' '+n,dong='';
let names=(DONGS[k]||'').split(' ').filter(x=>x&&!/구$/.test(x)),ts=addr.split(/[\s,()·]+/).filter(Boolean);
for(let t of ts){if(names.includes(t)){dong=t;break}let tc=core(t);if(tc&&/(동|읍|면|가)$/.test(t)){let m=names.find(x=>core(x)===tc)||tc.length>1&&names.find(x=>core(x).startsWith(tc));if(m){dong=m;break}}}
if(!dong)for(let t of ts){if(!/(로|길)$/.test(t))continue;let tc=t.replace(/(\d+)?(번?길|대로|로|길)$/,'');let m=tc.length>1&&names.find(x=>core(x).length>1&&tc.startsWith(core(x)));if(m){dong=m;break}}
if(!dong&&via){let v=via.replace(/ 부근$/,'');if(names.includes(v))dong=v}
return {r,n,dong,cands}}
window.SESU_FIND={findPlaces,locate,ALIAS};
})();
