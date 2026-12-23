import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
type O={company:string;position:string;location:string;work_mode:string;source:string;source_url:string;description:string;search_term:string;external_job_id:string;published_at:string|null;last_verified_at?:string;vacancy_status?:'open';verification_source?:string;availability_checked_at?:string}
type Profile={id:string;target_roles?:string[];preferred_locations?:string[];keywords?:string[];excluded_companies?:string[];excluded_keywords?:string[];minimum_fit?:number;auto_discovery?:boolean}
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'}
const norm=(s='')=>s.toLocaleLowerCase('he').replace(/[^a-z0-9\u0590-\u05ff]+/gi,' ').trim()
const clean=(s='')=>s.replace(/<[^>]+>/g,' ').replace(/&amp;|&#38;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()
const linkedinId=(raw:string):string|null=>{try{const u=new URL(raw.replace(/&amp;/g,'&'));if(u.protocol!=='https:'||!(u.hostname==='linkedin.com'||u.hostname.endsWith('.linkedin.com'))||!u.pathname.startsWith('/jobs/view/'))return null;return u.pathname.match(/(?:-|\/)([0-9]{6,})\/?$/)?.[1]||null}catch{return null}}
const publication=(raw:string):string|null=>{if(!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(raw))return null;const ms=Date.parse(raw);return Number.isFinite(ms)&&ms<=Date.now()+86400000?new Date(ms).toISOString():null}
const webUrl=(raw:unknown):string|null=>{try{if(typeof raw!=='string')return null;const url=new URL(raw);if(url.protocol!=='https:')return null;url.hash='';return url.href}catch{return null}}
const canonicalLink=(raw:string)=>{try{const u=new URL(raw);const id=linkedinId(raw);if(id)return 'linkedin:'+id;if(u.hostname.endsWith('greenhouse.io')||u.hostname.endsWith('ashbyhq.com'))return u.origin+u.pathname.replace(/\/$/,'');return u.href.split('#')[0]}catch{return raw}}
const key=(x:any)=>`${norm(x.company||'')}|${norm(x.position||'')}|${norm(x.location||'')}`
const keyId=(x:any)=>linkedinId(x.source_url||'')
const equivalent=(a:any,b:any)=>{const ai=keyId(a),bi=keyId(b);if(ai&&bi)return ai===bi;return Boolean(a.source_url&&b.source_url&&canonicalLink(a.source_url)===canonicalLink(b.source_url))||key(a)===key(b)}
const phrase=(text:string,word:string)=>Boolean(word)&&(' '+text+' ').includes(' '+word+' ')
const configuredRoles=(p:Profile)=>(p.target_roles||[]).map(norm).filter(Boolean)
const isDeliveryManagement=(title:string)=>/\b(?:program|programme|project|delivery)\s+(?:management\s+)?(?:manager|lead|leader|director|head)\b|\b(?:manager|lead|leader|director|head)\s+(?:of\s+)?(?:technical\s+)?(?:programs?|programmes?|projects?|delivery)\b|\btpm\b|(?:^| )(?:מנהלת?|ראש)\s+(?:תוכניות|פרויקטים|פרויקט|תוכנית|דליברי)(?: |$)/i.test(title)
const isEngineeringManagement=(title:string)=>/\b(?:r d|rnd|research and development|engineering|software development|software engineering)\s+(?:manager|director|head)\b|\b(?:head|director|manager)\s+(?:of\s+)?(?:r d|rnd|research and development|engineering|software development|software engineering)\b|(?:^| )(?:מנהלת?|ראש)\s+(?:פיתוח|הנדסה)(?: |$)/i.test(title)
const isNonTargetFunction=(title:string)=>/\b(?:sales|marketing|recruiting|recruitment|talent acquisition|human resources|account executive|business development|warehouse|courier|driver|food delivery|retail store)\b|(?:^| )(?:מכירות|שיווק|גיוס|משאבי אנוש|נהג|שליח)(?: |$)/i.test(title)
const roleTitleMatch=(titleRaw:string,p:Profile):boolean=>{
 const title=norm(titleRaw),roles=configuredRoles(p)
 if(!title||!roles.length)return false
 // Exact configured title phrases are strongest; never match on generic description words.
 if(roles.some(role=>phrase(title,role)&&!((isDeliveryManagement(role)||isEngineeringManagement(role))&&isNonTargetFunction(title)&&!isNonTargetFunction(role))))return true
 const managementTarget=roles.some(role=>isDeliveryManagement(role)||isEngineeringManagement(role))
 if(!managementTarget||isNonTargetFunction(title))return false
 // Related management titles are acceptable discovery leads, not assessed fit.
 const deliveryTarget=roles.some(isDeliveryManagement)
 const engineeringTarget=roles.some(role=>isEngineeringManagement(role)||/\b(?:r d|rnd|research and development)\b/.test(role))
 return (deliveryTarget&&isDeliveryManagement(title))||(engineeringTarget&&isEngineeringManagement(title))
}
const matches=(o:O,p:Profile)=>{
 const text=norm(o.company+' '+o.position+' '+o.location+' '+o.description)
 const company=norm(o.company)
 const blockedCompany=(p.excluded_companies||[]).map(norm).filter(Boolean).some(x=>phrase(company,x))
 const blockedKeyword=(p.excluded_keywords||[]).map(norm).filter(Boolean).some(x=>phrase(text,x))
 return !blockedCompany&&!blockedKeyword&&roleTitleMatch(o.position,p)
}
async function fetchText(url:string){try{const r=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36','Accept-Language':'en-US,en;q=0.9'}});if(!r.ok)return {text:'',status:r.status};return {text:await r.text(),status:r.status}}catch{return {text:'',status:0}}}
function queries(p:Profile){return [...new Set((p.target_roles||['Program Manager','Delivery Manager']).slice(0,8))]}
async function discoverLinkedIn(role:string):Promise<{jobs:O[],status:number}>{const url=`https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(role)}&location=${encodeURIComponent('Israel')}&f_TPR=r604800&start=0`;const r=await fetchText(url);const out:O[]=[];if(!r.text)return {jobs:out,status:r.status};const cards=r.text.split(/<li(?:\s[^>]*)?>/i).slice(1);for(const card of cards){const href=(card.match(/base-card__full-link[^>]*href="([^"]+)"/i)||card.match(/href="([^"]*linkedin\.com\/jobs\/view\/[^"]+)"/i)||[])[1]||'';const title=clean((card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i)||[])[1]||'');const company=clean((card.match(/base-search-card__subtitle[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)||card.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i)||[])[1]||'');const location=clean((card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/i)||[])[1]||'Israel');const id=linkedinId(href);const rawDate=(card.match(/<time\b[^>]*\bdatetime="([^"]+)"/i)||[])[1]||'';if(title&&company&&id)out.push({company,position:title,location,work_mode:'Not specified',source:'LinkedIn public jobs',source_url:`https://www.linkedin.com/jobs/view/${id}/`,description:`${title} at ${company} - ${location}`,search_term:role,external_job_id:id,published_at:publication(rawDate)})}return {jobs:out,status:r.status}}
const israelLocation=(location:string)=>/\bisrael\b|tel[\s-]*aviv|haifa|herzliya|herzliyya|netanya|raanana|ra'anana|yokneam|petah[\s-]*tikva|jerusalem|ramat gan|hod hasharon|beer[\s-]*sheva|or yehuda|kfar saba|rehovot|ישראל|תל אביב|חיפה|נתניה/i.test(location)
async function discoverOfficial(company:'Via'|'Zip'):Promise<{jobs:O[],status:number}>{
  const greenhouse=company==='Via';
  const feed=greenhouse?'https://boards-api.greenhouse.io/v1/boards/via/jobs?content=true':'https://api.ashbyhq.com/posting-api/job-board/zip';
  try{
    const response=await fetch(feed,{signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}});
    if(!response.ok)return {jobs:[],status:response.status};
    const data=await response.json();
    if(!Array.isArray(data.jobs))return {jobs:[],status:502};
    const verified=new Date().toISOString();
    const out:O[]=[];
    for(const j of data.jobs){
      if(!greenhouse&&j.isListed!==true)continue;
      const title=typeof j.title==='string'?j.title:'';
      const location=greenhouse?(j.location?.name||''):[j.location,...(Array.isArray(j.secondaryLocations)?j.secondaryLocations.map((x:any)=>x.location):[])].filter(Boolean).join(' / ');
      const israelCountry=!greenhouse&&[j.address?.postalAddress?.addressCountry,...(Array.isArray(j.secondaryLocations)?j.secondaryLocations.map((x:any)=>x.address?.postalAddress?.addressCountry):[])].some((x:any)=>x==='Israel'||x==='IL');
      if(!title||(!israelLocation(location)&&!israelCountry))continue;
      const url=webUrl(greenhouse?j.absolute_url:j.jobUrl);
      const description=clean(String(greenhouse?j.content||'':j.descriptionPlain||j.descriptionHtml||'')).slice(0,18000);
      if(!url||!description||!greenhouse&&!webUrl(j.applyUrl))continue;
      const id=greenhouse?String(j.id||''):new URL(url).pathname.split('/').filter(Boolean).at(-1)||'';
      if(!id)continue;
      out.push({company,position:title,location,work_mode:greenhouse?'Not specified':j.isRemote===true?'Remote':'Not specified',source:greenhouse?'Company careers (Greenhouse)':'Company careers (Ashby)',source_url:url,description,search_term:'Official employer board',external_job_id:id,published_at:greenhouse?null:publication(String(j.publishedAt||'')),last_verified_at:verified,vacancy_status:'open',verification_source:url,availability_checked_at:verified})
    }
    return {jobs:out,status:response.status}
  }catch{return {jobs:[],status:0}}
}
Deno.serve(async(req)=>{if(req.method==='OPTIONS')return new Response('ok',{headers:cors});try{const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);const token=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');const{data:{user}}=await db.auth.getUser(token);if(!user)throw new Error('Authentication required');const{data:pd,error}=await db.from('profiles').select('id,target_roles,preferred_locations,keywords,excluded_companies,excluded_keywords,minimum_fit,auto_discovery').eq('id',user.id).single();if(error)throw error;const p=pd as Profile;if(p.auto_discovery===false)return Response.json({ok:true,architecture:'dynamic-discovery-v8-title-gate-unscored',scanned:0,profile_matches:0,duplicates:0,below_min_fit:0,new_opportunities:0,message:'Auto discovery is disabled'},{headers:cors});const qs=queries(p);const batches=await Promise.all([...qs.map(discoverLinkedIn),discoverOfficial('Via'),discoverOfficial('Zip')]);if(batches.length&&batches.every(x=>x.status<200||x.status>=300))throw new Error('All discovery requests failed; existing jobs were not changed');let raw=batches.flatMap(x=>x.jobs);const source_status=batches.map((x,i)=>({query:qs[i]||(['Via official','Zip official'][i-qs.length]),status:x.status,results:x.jobs.length}));let found=raw.filter(x=>matches(x,p));const unique=new Map<string,O>();for(const x of found){const identity=canonicalLink(x.source_url);if(!unique.has(identity))unique.set(identity,x)}found=[...unique.values()].sort((a,b)=>Number(Boolean(b.last_verified_at))-Number(Boolean(a.last_verified_at)));found=found.filter((x,i,a)=>!a.slice(0,i).some(k=>equivalent(x,k)));const [jobs,cands]=await Promise.all([db.from('jobs').select('company,position,location,source_url').eq('user_id',user.id),db.from('job_candidates').select('company,position,location,source_url').eq('user_id',user.id)]);if(jobs.error||cands.error)throw jobs.error||cands.error;const known=[...(jobs.data||[]),...(cands.data||[])];const novel=found.filter(x=>!known.some(k=>equivalent(x,k)));const minimum=p.minimum_fit??70;const eligible=novel.slice(0,50).map(x=>({...x,user_id:user.id,fit_score:null,priority:'Normal',review_status:'New',discovered_at:new Date().toISOString(),notes:'Provisional discovery: configured role family matches the title. Requirements-based fit is not yet assessed.'}));let inserted:any[]=[];let conflicts=0;for(const row of eligible){const r=await db.from('job_candidates').insert(row).select('id,company,position,fit_score,source');if(r.error?.code==='23505'){conflicts++;continue}if(r.error)throw r.error;inserted.push(...(r.data||[]))}return new Response(JSON.stringify({ok:true,architecture:'dynamic-discovery-v8-title-gate-unscored',queries:qs.length,scanned:raw.length,discovered:found.length,profile_matches:found.length,duplicates:found.length-novel.length,below_min_fit:0,minimum_fit_threshold:minimum,minimum_fit_applied:false,unscored:eligible.length,excluded_by_role_or_preferences:raw.length-(raw.filter(x=>matches(x,p)).length),new_opportunities:inserted.length,source_status,conflicts,fit_assessment:'unscored_pending_requirements_review',inserted}),{headers:{...cors,'Content-Type':'application/json'}})}catch(e){return new Response(JSON.stringify({ok:false,error:e instanceof Error?e.message:String(e)}),{status:500,headers:{...cors,'Content-Type':'application/json'}})}})