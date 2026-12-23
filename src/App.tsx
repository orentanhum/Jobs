import './App.css'
import { useEffect, useMemo, useState } from 'react'
import {
  Brain, BriefcaseBusiness, Check, ExternalLink, Filter, LayoutDashboard,
  LogOut, Palette, RefreshCw, Search, Settings, ShieldCheck, Sparkles,
  Trash2, UserRound, X, Moon, Sun,
} from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import CVPage from './CVPage'
import SettingsPage from './SettingsPage'

type Role = 'admin' | 'viewer'
type Page = 'jobs' | 'new' | 'skills' | 'cv' | 'settings' | 'legal'
type ThemeColor = 'green' | 'blue' | 'pink' | 'purple'
type Job = { id:number; company:string; position:string; location:string; work_mode:string; fit_score:number|null; status:string; source:string; source_url?:string; insertion_date?:string; description?:string; priority?:string; next_action?:string; notes?:string; published_at?:string|null; last_verified_at?:string|null; availability_checked_at?:string|null; vacancy_status?:'unknown'|'open'|'closed'; verification_source?:string|null; duplicate_of_job_id?:number|null; fit_assessment_status?:'provisional'|'requirements_reviewed' }
type Candidate = { id:number; company:string; position:string; location:string; work_mode:string; fit_score:number|null; review_status:string; source:string; source_url?:string; description?:string; discovered_at:string }
type Skill = { display_skill:string; opportunity_count:number; main_job_count:number; new_opportunity_count:number; avg_importance:number; demand_score:number; matched_count:number; partial_count:number; unproven_count:number; unknown_count:number; required_count:number; preferred_count:number }
type JobSkill = { job_id:number; skill:string; importance:number; category:string; requirement_level?:'required'|'preferred'|'unknown'; profile_match_status?:'matched'|'partial'|'unproven'|'unknown' }
type CompanyEvidence = { component:string; url?:string; as_of?:string|null; checked_at?:string; facts?:string; scope?:string }
type CompanyScore = { company_key:string; company_name:string; aliases:string[]; business_score:number|null; compensation_score:number|null; reviews_score:number|null; company_score:number|null; score_evidence_coverage_pct:number; company_score_min:number|null; company_score_max:number|null; evidence:CompanyEvidence[]; checked_at:string }
const companyKey=(v:string)=>v.trim().toLowerCase()
const scoreLabel=(n:number|null|undefined)=>n==null?'Not rated':Number(n).toFixed(1)
const findCompany=(rows:CompanyScore[],company:string)=>rows.find(r=>r.company_key===companyKey(company)||(r.aliases||[]).includes(companyKey(company)))
const canonical=(job:Job)=>job.duplicate_of_job_id==null
const activeJob=(job:Job)=>job.vacancy_status!=='closed'&&!['Closed','Rejected','Not Relevant'].includes(job.status)
type JobView='ready'|'needs'|'process'|'below'|'closed'|'rejected'|'all'
const VIEW_LABELS:Record<JobView,string>={ready:'Ready to apply',needs:'Needs verification',process:'In process',below:'Below minimum fit',closed:'Closed postings / records',rejected:'Not relevant / rejected',all:'All historical records'}
const prospectJob=(job:Job)=>['New','Interested'].includes(job.status||'New')
const inProcessJob=(job:Job)=>['Applied','Interview Scheduled','Interviewed','Follow Up','On Hold','Offer'].includes(job.status)
const reviewedJob=(job:Job)=>job.fit_assessment_status==='requirements_reviewed'&&hasFit(job.fit_score)
const readyJob=(job:Job,minimum:number|null)=>canonical(job)&&prospectJob(job)&&job.vacancy_status==='open'&&reviewedJob(job)&&minimum!==null&&job.fit_score!==null&&job.fit_score>=minimum
const needsJob=(job:Job,minimum:number|null)=>canonical(job)&&prospectJob(job)&&job.vacancy_status!=='closed'&&(!reviewedJob(job)||(minimum!==null&&job.fit_score!==null&&job.fit_score>=minimum&&job.vacancy_status!=='open'))
const jobViewMatches=(job:Job,view:JobView,minimum:number|null,duplicates:boolean)=>{
 if(view==='ready')return readyJob(job,minimum)
 if(view==='needs')return needsJob(job,minimum)
 if(!duplicates&&!canonical(job))return false
 if(view==='process')return inProcessJob(job)
 if(view==='below')return prospectJob(job)&&job.vacancy_status!=='closed'&&reviewedJob(job)&&minimum!==null&&job.fit_score!==null&&job.fit_score<minimum
 if(view==='closed')return job.vacancy_status==='closed'||job.status==='Closed'
 if(view==='rejected')return ['Rejected','Not Relevant'].includes(job.status)
 return true
}
const fitLabel=(job:Job)=>job.fit_assessment_status==='requirements_reviewed'?'Requirements reviewed':'Provisional'
const vacancyLabel=(job:Job)=>job.vacancy_status==='open'?'Verified open':job.vacancy_status==='closed'?'Posting closed':'Not verified'
const safeUrl=(value?:string|null)=>{try{const u=new URL(value||'');return ['https:','http:'].includes(u.protocol)?u.href:undefined}catch{return undefined}}

const STATUSES = ['New','Interested','Applied','Interview Scheduled','Interviewed','Follow Up','Offer','On Hold','Not Relevant','Rejected','Closed']
const THEMES: { value:ThemeColor; label:string }[] = [
  { value:'green', label:'Green' },
  { value:'blue', label:'Blue' },
  { value:'pink', label:'Pink' },
  { value:'purple', label:'Purple' },
]

const hasFit=(n:number|null|undefined):n is number=>typeof n==='number'&&Number.isFinite(n)
const fitMatches=(n:number|null|undefined,filter:string)=>filter==='All'||filter==='Not scored'&&!hasFit(n)||hasFit(n)&&(filter==='90+'&&n>=90||filter==='80-89'&&n>=80&&n<90||filter==='<80'&&n<80)
const compareFit=(a:Job,b:Job,ranking:string)=>Number(hasFit(b.fit_score))-Number(hasFit(a.fit_score))||(ranking==='reviewed'?Number(b.fit_assessment_status==='requirements_reviewed')-Number(a.fit_assessment_status==='requirements_reviewed'):0)||((hasFit(b.fit_score)?b.fit_score:-1)-(hasFit(a.fit_score)?a.fit_score:-1))
const Fit = ({ n }:{ n:number|null|undefined }) => <span className={`rounded-full px-2 py-1 text-xs font-bold ${!hasFit(n)?'bg-slate-100 text-slate-600':n>=93?'bg-emerald-100 text-emerald-700':n>=85?'bg-sky-100 text-sky-700':'bg-amber-100 text-amber-700'}`}>{hasFit(n)?`${n}%`:'Not scored'}</span>
const date = (v?:string|null) => v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleDateString() : '—'
const cleanDescription = (s='') => {
  let t=s.replace(/&[a-z]+;/gi,' ').replace(/\s+/g,' ').trim()
  const markers=['Description ','Job Description ','Key job responsibilities ']
  for(const m of markers){ const i=t.indexOf(m); if(i>0)t=t.slice(i+m.length) }
  return t.slice(0,1400)
}

const normSkill=(s:string)=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}+#]+/gu,' ').trim()
const Knowledge=({skill,profile,status}:{skill:string;profile:string[];status?:JobSkill['profile_match_status']})=>{
  if(status&&status!=='unknown')return <span className={`rounded-full px-2 py-1 text-xs font-semibold ${status==='matched'?'bg-emerald-100 text-emerald-700':status==='partial'?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-600'}`} title="Assessment against saved professional profile evidence; not established does not mean the applicant lacks the skill">{status==='matched'?'Matched':status==='partial'?'Partial':'Not established'}</span>
  const target=normSkill(skill)
  const matched=target.length>1&&profile.some(p=>normSkill(p)===target)
  return <span className={matched?'rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700':'text-xs text-slate-500'} title="Exact normalized skill documented in your saved profile; other skills require review">{matched?'Documented in profile':'Review needed'}</span>
}
const JobFit=({job}:{job:Job})=><span className="inline-flex flex-col items-start gap-1"><Fit n={job.fit_score}/><span className="text-[10px] text-slate-500">{fitLabel(job)}</span></span>
const JobDates=({job}:{job:Job})=><div className="text-xs leading-5 text-slate-500"><div>Published: {date(job.published_at)}</div><div>Discovered: {date(job.insertion_date)}</div><div>Last verified: {date(job.last_verified_at)}</div></div>
const companyCoverage=(score?:CompanyScore)=>Number(score?.score_evidence_coverage_pct||0)
const companyIntermediary=(score?:CompanyScore)=>/\b(intermediary|recruitment agency)\b/i.test(score?.company_name||'')
const companyRating=(score?:CompanyScore)=>{
 const coverage=companyCoverage(score)
 if(companyIntermediary(score)||!coverage)return 'Not rated'
 if(score?.company_score!=null&&coverage===100)return `${scoreLabel(score.company_score)} / 100`
 if(coverage>=50&&score?.company_score_min!=null&&score?.company_score_max!=null)return `Possible range: ${Number(score.company_score_min).toFixed(2)}–${Number(score.company_score_max).toFixed(2)}`
 return 'Insufficient evidence'
}
const companyScoreHint=(score?:CompanyScore)=>companyIntermediary(score)?'Recruiter or intermediary; hiring employer must be verified.':companyCoverage(score)===100?'All three weighted components assessed; independent of job fit.':companyCoverage(score)>=50?'Mathematical bounds if missing components were 0 or 100; not an actual company score or confidence interval. Coverage is assessed component weight.':'Insufficient assessed component weight for a useful company score; open details for available evidence.'
const CompanyBadge=({score,onClick}:{score?:CompanyScore;onClick:()=>void})=><button type="button" className="brand-text text-xs font-semibold text-left" onClick={onClick} title={companyScoreHint(score)}>{companyRating(score)}{companyCoverage(score)>0&&!companyIntermediary(score)&&<span className="block text-[10px] font-normal text-slate-500">{companyCoverage(score)}% component coverage</span>}</button>
function CompanyDetails({company,score,onClose}:{company:string;score?:CompanyScore;onClose:()=>void}){
 return <div role="dialog" aria-modal="true" aria-label="Company score details" className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 pt-8"><div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl"><div className="flex justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">Estimated Company Score</p><h2 className="text-xl font-bold">{score?.company_name||company}</h2><p className="brand-text text-2xl font-bold">{companyRating(score)}</p>{companyCoverage(score)>0&&!companyIntermediary(score)&&<p className="text-xs font-semibold text-slate-500">{companyCoverage(score)}% component coverage</p>}</div><button type="button" aria-label="Close company details" onClick={onClose} className="self-start rounded-lg border p-2"><X size={18}/></button></div><p className="mt-2 text-xs text-slate-500">All three components must have evidence for a total. Missing data is not zero. A possible range is a mathematical lower and upper bound when unknown components hypothetically score 0 or 100, not a rating or probability. Coverage is the percentage of component weight assessed, not confidence. This estimate does not predict an individual salary or job fit.</p><p className="mt-2 text-xs font-semibold text-slate-500">{companyScoreHint(score)}</p><div className="mt-3 grid gap-2 sm:grid-cols-3">{[['Business (70%)',score?.business_score],['Compensation (20%)',score?.compensation_score],['Reviews (10%)',score?.reviews_score]].map(([label,value])=><div key={String(label)} className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">{String(label)}</div><b>{scoreLabel(typeof value==='number'?value:undefined)}</b></div>)}</div><p className="mt-3 text-xs text-slate-500">Checked: {date(score?.checked_at)}</p><div className="mt-3 space-y-3">{(score?.evidence||[]).map((e,i)=><section key={i} className="rounded-lg border p-3 text-sm"><h3 className="font-semibold capitalize">{e.component}</h3><p className="text-xs text-slate-500">As of {date(e.as_of)}</p><p className="mt-1 whitespace-pre-wrap">{e.facts}</p>{e.scope&&<p className="mt-1 text-xs text-slate-500">{e.scope}</p>}{safeUrl(e.url)&&<a className="brand-text mt-1 inline-flex items-center gap-1" href={safeUrl(e.url)} target="_blank" rel="noreferrer">Source <ExternalLink size={12}/></a>}</section>)}</div></div></div>
}

function Login(){
  const [e,setE]=useState(''), [p,setP]=useState(''), [err,setErr]=useState('')
  return <div className="login-screen grid min-h-screen place-items-center bg-slate-100 p-4"><form onSubmit={async x=>{x.preventDefault();const{error}=await supabase.auth.signInWithPassword({email:e,password:p});if(error)setErr(error.message)}} className="w-full max-w-sm rounded-2xl border bg-white p-6 shadow">
    <BriefcaseBusiness className="brand-accent mx-auto" size={42}/><h1 className="text-center text-2xl font-bold">JobTrack</h1>
    <input required type="email" placeholder="Email" value={e} onChange={x=>setE(x.target.value)} className="mt-5 w-full rounded-lg border p-3"/>
    <input required type="password" placeholder="Password" value={p} onChange={x=>setP(x.target.value)} className="mt-3 w-full rounded-lg border p-3"/>
    {err&&<p className="mt-2 text-xs text-red-600">{err}</p>}
    <button className="theme-primary mt-4 w-full rounded-lg p-3 font-semibold text-white">Sign in</button>
  </form></div>
}

function JobDetails({job,skills,profile,onClose}:{job:Job;skills:JobSkill[];profile:string[];onClose:()=>void}){
  return <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 pt-8 md:p-8"><div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl">
    <div className="sticky top-0 flex items-start gap-3 rounded-t-2xl border-b bg-white p-5"><div className="min-w-0 flex-1"><p className="brand-text text-sm font-bold">{job.company}</p><h2 className="text-xl font-bold md:text-2xl">{job.position}</h2><p className="mt-1 text-sm text-slate-500">{job.location} · {job.work_mode||'—'}</p></div><JobFit job={job}/><button aria-label="Close job details" onClick={onClose} className="tap-target rounded-lg border p-2"><X size={18}/></button></div>
    <div className="grid gap-5 p-5 md:grid-cols-[1fr_1.25fr]"><section><h3 className="font-bold">Job information</h3><div className="mt-3 grid grid-cols-2 gap-2 text-sm"><div className="rounded-lg bg-slate-50 p-3"><span className="text-xs text-slate-500">Status</span><div className="font-semibold">{job.status||'New'}</div></div><div className="rounded-lg bg-slate-50 p-3"><span className="text-xs text-slate-500">Priority</span><div className="font-semibold">{job.priority||'—'}</div></div><div className="rounded-lg bg-slate-50 p-3"><span className="text-xs text-slate-500">Source</span><div className="font-semibold">{job.source||'—'}</div></div><div className="rounded-lg bg-slate-50 p-3"><span className="text-xs text-slate-500">Posting availability</span><div className="font-semibold">{vacancyLabel(job)}</div></div></div><div className="mt-3"><JobDates job={job}/><p className="text-xs text-slate-500">Availability checked: {date(job.availability_checked_at)}</p>{safeUrl(job.verification_source)&&<a className="brand-text text-xs" href={safeUrl(job.verification_source)} target="_blank" rel="noreferrer">Verification source</a>}{job.duplicate_of_job_id!=null&&<p className="mt-2 text-xs font-semibold text-amber-700">Duplicate of record #{job.duplicate_of_job_id}. Original history retained.</p>}</div>{job.description&&<><h3 className="mt-5 font-bold">Job description</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{cleanDescription(job.description)}</p></>}{job.next_action&&<><h3 className="mt-5 font-bold">Next action</h3><p className="mt-2 text-sm text-slate-600">{job.next_action}</p></>}{job.source_url&&<a href={job.source_url} target="_blank" rel="noreferrer" className="theme-outline mt-5 inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-bold">View original job <ExternalLink size={14}/></a>}</section>
      <section><div className="theme-soft rounded-xl border p-4"><div className="flex items-center gap-2"><Brain size={20} className="brand-accent"/><h3 className="text-lg font-bold">Capabilities needed for this job</h3></div><p className="mt-1 text-xs text-slate-500">Required capabilities identified for this specific role, ordered by importance.</p><div className="mt-4 space-y-2">{skills.length?skills.map((s,i)=><div key={`${s.skill}-${i}`} className="rounded-lg border bg-white p-3"><div className="flex items-center gap-3"><div className="min-w-0 flex-1"><div className="font-semibold">{s.skill}</div><div className="text-xs text-slate-500">{s.category||'Capability'} · {s.requirement_level==='required'?'Required':s.requirement_level==='preferred'?'Preferred':'Level unknown'}</div></div><Knowledge skill={s.skill} profile={profile} status={s.profile_match_status}/><span className="text-xs font-bold text-slate-500">{s.importance}/5</span></div></div>):<div className="rounded-lg border border-dashed bg-white p-4 text-sm text-slate-500">No capabilities have been mapped for this job yet.</div>}</div></div>{job.notes&&<><h3 className="mt-5 font-bold">Notes</h3><p className="mt-2 text-sm text-slate-600">{job.notes}</p></>}</section>
    </div>
  </div></div>
}

function AboutLegal(){
  const cards=[
    ['Ownership & intellectual property','JobTrack is proprietary software created by Oren Tanhum. Original source code, application structure, user-interface implementation, workflows, matching and scoring implementation, database organization, documentation, product text and other original materials are protected to the extent provided by applicable law.'],
    ['Limited permission to use','Access to JobTrack gives an authorized user a limited, personal, non-transferable right to use the service. It does not transfer ownership or grant a right to copy, publish, distribute, sublicense, sell, white-label, commercially exploit or create unauthorized derivative products from proprietary JobTrack software or materials.'],
    ['Security & acceptable use','Users may not bypass authentication, access another user’s private information, interfere with the service, circumvent security controls, scrape proprietary application content using unauthorized means, or remove copyright and ownership notices.'],
    ['Privacy & account data','CVs, profile information and job-tracking data are associated with the signed-in account. JobTrack uses this information to provide profile analysis, matching, opportunity discovery and tracking features. Users remain responsible for the accuracy and lawfulness of information they upload.'],
    ['Third-party content','Job advertisements, company names, trademarks, logos, external links and third-party libraries remain subject to the rights and terms of their respective owners. Their presence in JobTrack does not transfer those rights to Oren Tanhum.'],
    ['Decision-support disclaimer','Fit scores, skill assessments, CV analysis and recommendations are decision-support information only. They do not guarantee job availability, eligibility, an interview, employment, accuracy of third-party listings or any particular outcome. Verify original job postings before acting.'],
  ]
  return <div className="max-w-5xl"><div className="theme-hero rounded-2xl border p-5 md:p-7"><div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-bold"><ShieldCheck size={15}/>PROPRIETARY SOFTWARE</div><h1 className="text-2xl font-bold md:text-3xl">About & Legal</h1><p className="mt-2 font-bold">Copyright © 2026 Oren Tanhum. All rights reserved.</p><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">These terms are intended to protect JobTrack, its users and its original software assets. Access to the application does not transfer ownership of the product.</p><p className="mt-3 text-xs text-slate-500">Last updated: August 2026</p></div><div className="mt-4 grid gap-3 md:grid-cols-2">{cards.map(([title,text])=><section key={title} className="rounded-xl border bg-white p-5"><h2 className="font-bold">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></section>)}</div><div className="theme-soft mt-4 rounded-xl border p-4 text-sm font-semibold">Any permission to reproduce, license, distribute, resell, integrate commercially or otherwise exploit proprietary JobTrack software or materials must be granted in writing by Oren Tanhum.</div></div>
}

export default function App(){
  const [session,setSession]=useState<Session|null>(null)
  const [ready,setReady]=useState(false)
  const [role,setRole]=useState<Role>('viewer')
  const [theme,setTheme]=useState<ThemeColor>('green')
  const [dark,setDark]=useState(()=>localStorage.getItem('jobtrack-dark')==='true')
  useEffect(()=>{localStorage.setItem('jobtrack-dark',String(dark))},[dark])
  const [page,setPage]=useState<Page>('jobs')
  const [jobs,setJobs]=useState<Job[]>([])
  const [candidates,setCandidates]=useState<Candidate[]>([])
  const [history,setHistory]=useState(false)
  const [showDuplicates,setShowDuplicates]=useState(false),[vacancyFilter,setVacancyFilter]=useState('All'),[ranking,setRanking]=useState('reviewed')
  const [jobView,setJobView]=useState<JobView>('ready'),[minimumFit,setMinimumFit]=useState<number|null>(null)
  const [companyScores,setCompanyScores]=useState<CompanyScore[]>([]),[companyDetail,setCompanyDetail]=useState<string|null>(null)
  const [profileSkills,setProfileSkills]=useState<string[]>([])
  const [loadError,setLoadError]=useState('')
  const [jobSkills,setJobSkills]=useState<JobSkill[]>([])
  const [selectedJob,setSelectedJob]=useState<Job|null>(null)
  const [q,setQ]=useState(''),[sf,setSf]=useState('All'),[mf,setMf]=useState('All'),[lf,setLf]=useState('All'),[srcf,setSrcf]=useState('All'),[ff,setFf]=useState('All')
  const [refreshing,setRefreshing]=useState(false),[refreshMsg,setRefreshMsg]=useState('')
  const admin=role==='admin'

  const load=async()=>{
    setLoadError('')
    const fetchSkills=async()=>{let rows:JobSkill[]=[];for(let start=0;;start+=1000){const page=await supabase.from('job_skills').select('job_id,skill,importance,category,requirement_level,profile_match_status').order('job_id').order('skill').range(start,start+999);if(page.error)throw page.error;const data=page.data as JobSkill[];rows=rows.concat(data);if(data.length<1000)return rows}}
    const [j,c,js,cs,pr]=await Promise.all([
      supabase.from('jobs').select('*').order('fit_score',{ascending:false}).order('insertion_date',{ascending:false}),
      supabase.from('job_candidates').select('*').order('discovered_at',{ascending:false}),
      fetchSkills().then(data=>({data,error:null})).catch(()=>({data:null,error:true})),
      supabase.from('company_scores').select('company_key,company_name,aliases,business_score,compensation_score,reviews_score,company_score,score_evidence_coverage_pct,company_score_min,company_score_max,evidence,checked_at'),
      session?supabase.from('profiles').select('minimum_fit').eq('id',session.user.id).single():Promise.resolve({data:null,error:null}),
    ])
    if(j.data)setJobs(j.data as Job[]); if(c.data)setCandidates(c.data as Candidate[]); if(js.data)setJobSkills(js.data as JobSkill[]); if(cs.data)setCompanyScores(cs.data as CompanyScore[]);
    if(pr.data){const n=Number(pr.data.minimum_fit??70);setMinimumFit(Number.isFinite(n)?Math.max(0,Math.min(100,n)):null)}else setMinimumFit(null)
    if(j.error||c.error||js.error||cs.error||pr.error)setLoadError('Some data could not be loaded. Refresh Data to try again.')
  }

  const refreshOpportunities=async()=>{
    setRefreshing(true);setRefreshMsg('')
    try{const{data,error}=await supabase.functions.invoke('refresh-opportunities');if(error||!data?.ok)throw error||new Error('Discovery did not complete');if(data?.message&&!data?.new_opportunities){await load();setRefreshMsg(data.message);return}if(data.fit_assessment!=='unscored_pending_requirements_review')throw new Error('Discovery engine must validate role family before promotion');const returned=Array.isArray(data.inserted)?data.inserted:[];const ids=[...new Set<number>(returned.filter((c:any)=>c.fit_score===null).map((c:any)=>Number(c.id)).filter((id:number)=>Number.isSafeInteger(id)&&id>0))];for(const id of ids){const promoted=await supabase.rpc('promote_job_candidate',{candidate_id:id});if(promoted.error)throw promoted.error}await load();setRefreshMsg(`Refresh completed · ${data?.scanned??0} scanned · ${ids.length} new role matches, not scored until requirements review`)}
    catch{await load();setRefreshMsg('Refresh failed — existing opportunities reloaded.')}
    finally{setRefreshing(false)}
  }

  useEffect(()=>{supabase.auth.getSession().then(({data})=>{setSession(data.session);setReady(true)});const{data}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>data.subscription.unsubscribe()},[])
  useEffect(()=>{if(session)(async()=>{const{data}=await supabase.from('profiles').select('role,theme_color,cv_analysis,minimum_fit').eq('id',session.user.id).single();setRole(data?.role==='admin'?'admin':'viewer');const saved=THEMES.some(t=>t.value===data?.theme_color)?data.theme_color as ThemeColor:'green';setTheme(saved);if(data){const n=Number(data.minimum_fit??70);setMinimumFit(Number.isFinite(n)?Math.max(0,Math.min(100,n)):null)}const a=data?.cv_analysis;setProfileSkills([...(Array.isArray(a?.skills)?a.skills:[]),...(Array.isArray(a?.domains)?a.domains:[])].filter((x:unknown):x is string=>typeof x==='string'));load()})();else{setJobs([]);setCandidates([]);setJobSkills([]);setCompanyScores([]);setProfileSkills([]);setSelectedJob(null);setCompanyDetail(null);setMinimumFit(null);setJobView('ready');setShowDuplicates(false)}},[session])

  useEffect(()=>{if(page==='jobs'&&session){let cancelled=false;supabase.from('profiles').select('minimum_fit').eq('id',session.user.id).single().then(({data,error})=>{if(cancelled)return;if(error||!data){setMinimumFit(null);return}const n=Number(data.minimum_fit??70);setMinimumFit(Number.isFinite(n)?Math.max(0,Math.min(100,n)):null)});return()=>{cancelled=true}}},[page,session?.user.id])
  const changeTheme=async(value:ThemeColor)=>{
    setTheme(value)
    if(!session)return
    const{error}=await supabase.from('profiles').update({theme_color:value,updated_at:new Date().toISOString()}).eq('id',session.user.id)
    if(error) console.error('Could not save theme preference',error)
  }

  const uniq=(a:string[])=>[...new Set(a.filter(Boolean))].sort()
  const uniqueJobs=jobs.filter(canonical)
  const scope=uniqueJobs.filter(j=>j.fit_assessment_status==='requirements_reviewed'&&(history||(j.vacancy_status==='open'&&activeJob(j))))
  const statsScope=uniqueJobs.filter(j=>history||(j.vacancy_status==='open'&&activeJob(j)))
  const scopeIds=new Set(scope.map(j=>j.id))
  const verifiedRequirements=jobSkills.filter(s=>scopeIds.has(s.job_id)&&['required','preferred'].includes(s.requirement_level||'')&&s.skill.trim().length>0&&Number.isInteger(s.importance)&&s.importance>=1&&s.importance<=5)
  const mapped=new Set(verifiedRequirements.map(s=>s.job_id)).size
  const totalIntel=mapped
  const grouped=new Map<string,Map<number,JobSkill>>()
  for(const sk of verifiedRequirements){const k=sk.skill.trim().toLowerCase();if(!grouped.has(k))grouped.set(k,new Map());const g=grouped.get(k)!;if(!g.has(sk.job_id)||g.get(sk.job_id)!.importance<sk.importance)g.set(sk.job_id,sk)}
  const skills:Skill[]=Array.from(grouped.values()).map(g=>{const a=Array.from(g.values());const sum=a.reduce((n,x)=>n+x.importance,0);return {display_skill:a[0].skill,opportunity_count:a.length,main_job_count:a.length,new_opportunity_count:0,avg_importance:Math.round(sum/a.length*10)/10,demand_score:sum,matched_count:a.filter(x=>x.profile_match_status==='matched').length,partial_count:a.filter(x=>x.profile_match_status==='partial').length,unproven_count:a.filter(x=>x.profile_match_status==='unproven').length,unknown_count:a.filter(x=>!x.profile_match_status||x.profile_match_status==='unknown').length,required_count:a.filter(x=>x.requirement_level==='required').length,preferred_count:a.filter(x=>x.requirement_level==='preferred').length}}).sort((a,b)=>b.demand_score-a.demand_score)
  const scopeRows=useMemo(()=>jobs.filter(j=>jobViewMatches(j,jobView,minimumFit,showDuplicates)),[jobs,jobView,minimumFit,showDuplicates])
  const readyCount=uniqueJobs.filter(j=>readyJob(j,minimumFit)).length
  const needsCount=uniqueJobs.filter(j=>needsJob(j,minimumFit)).length
  const processCount=uniqueJobs.filter(inProcessJob).length
  const filtered=useMemo(()=>scopeRows.filter(j=>{if(vacancyFilter!=='All'&&(j.vacancy_status||'unknown')!==vacancyFilter)return false;const fit=fitMatches(j.fit_score,ff);return `${j.company} ${j.position} ${j.location}`.toLowerCase().includes(q.toLowerCase())&&(sf==='All'||(j.status||'New')===sf)&&(mf==='All'||j.work_mode===mf)&&(lf==='All'||j.location===lf)&&(srcf==='All'||j.source===srcf)&&fit}).sort((a,b)=>compareFit(a,b,ranking)),[scopeRows,q,sf,mf,lf,srcf,ff,vacancyFilter,ranking])
  const changeView=(view:JobView)=>{setJobView(view);setShowDuplicates(view==='all');setQ('');setSf('All');setMf('All');setLf('All');setSrcf('All');setFf('All');setVacancyFilter('All')}
  const promote=async(id:number)=>{await supabase.rpc('promote_job_candidate',{candidate_id:id});load()}
  const setStatus=async(id:number,status:string)=>{setJobs(v=>v.map(j=>j.id===id?{...j,status}:j));await supabase.from('jobs').update({status,status_updated_at:new Date().toISOString()}).eq('id',id)}
  const deleteJob=async(j:Job)=>{if(!window.confirm(`Delete ${j.company} — ${j.position} from Main Jobs?\n\nThis action cannot be undone.`))return;const{error}=await supabase.from('jobs').delete().eq('id',j.id);if(error){window.alert(`Delete failed: ${error.message}`);return}setJobs(v=>v.filter(x=>x.id!==j.id));await load()}
  const nav=(p:Page)=>`app-nav-button flex w-full items-center gap-2 rounded-lg p-3 text-sm ${page===p?'is-active font-bold':''}`

  if(!ready)return <div className="p-10">Loading…</div>
  if(!session)return <Login/>

  return <div className="theme-shell min-h-screen text-slate-800" data-theme={theme} data-mode={dark?'dark':'light'}>
    {selectedJob&&<JobDetails job={selectedJob} skills={jobSkills.filter(s=>s.job_id===selectedJob.id)} profile={profileSkills} onClose={()=>setSelectedJob(null)}/>} 
    {companyDetail&&<CompanyDetails company={companyDetail} score={findCompany(companyScores,companyDetail)} onClose={()=>setCompanyDetail(null)}/>}
    <header className="app-header text-white"><div className="mx-auto flex min-h-14 max-w-[1500px] items-center gap-2 px-3 py-2 md:px-4"><b className="flex shrink-0 items-center gap-2"><BriefcaseBusiness/>JobTrack</b><div className="header-actions ml-auto flex min-w-0 items-center gap-2"><button type="button" aria-label={dark?'Switch to light mode':'Switch to dark mode'} onClick={()=>setDark(!dark)} className="tap-target flex min-h-10 items-center justify-center rounded-lg px-2 hover:bg-white/10">{dark?<Sun size={18}/>:<Moon size={18}/>}</button><span className="role-label text-xs font-bold uppercase tracking-wide">{role}</span><label className="theme-picker flex min-h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-2"><Palette size={16}/><span className="theme-picker-label text-xs font-semibold">Accent</span><select aria-label="Choose accent color" value={theme} onChange={e=>changeTheme(e.target.value as ThemeColor)} className="min-h-9 cursor-pointer bg-transparent text-sm font-semibold text-white outline-none">{THEMES.map(t=><option key={t.value} value={t.value} className="text-slate-900">{t.label}</option>)}</select></label><button onClick={()=>supabase.auth.signOut()} className="tap-target flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold hover:bg-white/10"><LogOut size={16}/><span className="logout-label">Sign out</span></button></div></div></header>
    <div className="app-layout mx-auto grid max-w-[1500px] lg:grid-cols-[230px_1fr]">
      <aside className="app-sidebar border-r bg-white p-3" aria-label="Main navigation">
        <p className="sidebar-heading">WORKSPACE</p>
        <button onClick={()=>setPage('jobs')} aria-current={page==='jobs'?'page':undefined} className={nav('jobs')}><LayoutDashboard size={18}/>Main Jobs</button>

        <button onClick={()=>setPage('skills')} aria-current={page==='skills'?'page':undefined} className={nav('skills')}><Brain size={18}/>Skills Intelligence</button>
        <button onClick={()=>setPage('cv')} aria-current={page==='cv'?'page':undefined} className={nav('cv')}><UserRound size={18}/>CV Details</button>
        <button onClick={()=>setPage('settings')} aria-current={page==='settings'?'page':undefined} className={nav('settings')}><Settings size={18}/>Settings</button>
        <button onClick={()=>setPage('legal')} aria-current={page==='legal'?'page':undefined} className={`${nav('legal')} legal-nav`}><ShieldCheck size={18}/>About & Legal</button>
      </aside>
      <main className="min-w-0 p-5" id="main-content">
        {page==='settings'?<SettingsPage/>:page==='cv'?<CVPage/>:page==='legal'?<AboutLegal/>:page==='jobs'?<>
          <div className="flex flex-wrap items-start gap-3"><div><h1 className="text-2xl font-bold">Your job search</h1><p className="text-sm text-slate-500">Ready to apply means verified open, requirements reviewed and at or above your minimum fit. Other records remain in separate queues.</p></div><button disabled={refreshing} onClick={()=>{void load()}} className="theme-outline ml-auto rounded-lg border px-3 py-2 text-sm font-bold">Refresh Data</button><button disabled={refreshing} onClick={refreshOpportunities} className="theme-primary flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white"><RefreshCw size={16} className={refreshing?'animate-spin':''}/>{refreshing?'Searching…':'Search New Jobs'}</button></div>
          {refreshMsg&&<p className="mt-2 text-xs text-slate-500">{refreshMsg}</p>}{loadError&&<p role="alert" className="mt-2 text-xs text-red-600">{loadError}</p>}
          <div className="search-summary">
            <div className="summary-card text-left" aria-label="Jobs matching current filters"><span>Jobs shown</span><strong aria-live="polite">{filtered.length}</strong><Check size={20}/></div>
            <button type="button" className="summary-card text-left" aria-pressed={jobView==='needs'} onClick={()=>changeView('needs')}><span>Needs verification</span><strong>{needsCount}</strong><Search size={20}/></button>
            <button type="button" className="summary-card text-left" aria-pressed={jobView==='process'} onClick={()=>changeView('process')}><span>In process</span><strong>{processCount}</strong><UserRound size={20}/></button>
            <button type="button" className="summary-card text-left" aria-pressed={jobView==='all'} onClick={()=>changeView('all')}><span>All historical records</span><strong>{jobs.length}</strong><BriefcaseBusiness size={20}/></button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span>{minimumFit===null?'Loading profile minimum fit…':`Profile minimum fit: ${minimumFit}%`}</span><button type="button" className="brand-text font-semibold" onClick={()=>changeView('ready')}>Ready to apply ({readyCount})</button><span>History includes {jobs.length-uniqueJobs.length} linked duplicate records.</span></div>
          <div className="mt-4 rounded-xl border bg-white p-3"><div className="mb-3 flex flex-wrap items-center gap-2"><label className="text-xs font-semibold text-slate-500">View <select aria-label="Job view" className="ml-1 rounded-lg border bg-white p-2 text-sm" value={jobView} onChange={e=>changeView(e.target.value as JobView)}>{Object.entries(VIEW_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><span className="ml-auto text-xs font-semibold text-slate-500">Showing {filtered.length} of {scopeRows.length} in {VIEW_LABELS[jobView]}</span></div>{jobView==='needs'&&<p className="mb-2 text-xs text-slate-500">Posting availability or requirements-based fit still needs verification. These records are not counted as Ready to apply.</p>}{jobView==='process'&&<p className="mb-2 text-xs text-slate-500">Your application history is preserved, even when the employer posting has closed.</p>}<div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-slate-500"><Filter size={14}/>Filters</div><div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6"><div className="relative"><Search className="absolute left-2.5 top-3" size={14}/><input aria-label="Search jobs" value={q} onChange={e=>setQ(e.target.value)} placeholder="Company / role" className="min-h-10 w-full rounded-lg border py-2 pl-8 text-xs"/></div><select aria-label="Filter by status" value={sf} onChange={e=>setSf(e.target.value)} className="min-h-10 rounded-lg border p-2 text-xs"><option value="All">Application status: All</option>{STATUSES.map(x=><option key={x}>{x}</option>)}</select><select aria-label="Filter by fit score" value={ff} onChange={e=>setFf(e.target.value)} className="min-h-10 rounded-lg border p-2 text-xs"><option value="All">Fit: All</option><option>90+</option><option>80-89</option><option>&lt;80</option><option>Not scored</option></select>{[['Mode',mf,setMf,uniq(jobs.map(j=>j.work_mode))],['Location',lf,setLf,uniq(jobs.map(j=>j.location))],['Source',srcf,setSrcf,uniq(jobs.map(j=>j.source))]].map((a:any)=><select aria-label={`Filter by ${a[0]}`} key={a[0]} value={a[1]} onChange={e=>a[2](e.target.value)} className="min-h-10 rounded-lg border p-2 text-xs"><option value="All">{a[0]}: All</option>{a[3].map((x:string)=><option key={x}>{x}</option>)}</select>)}</div><div className="mt-3 flex flex-wrap items-center gap-3 text-xs">{jobView!=='ready'&&jobView!=='needs'&&<label><input type="checkbox" checked={showDuplicates} onChange={e=>setShowDuplicates(e.target.checked)}/> Show linked duplicates ({jobs.length-uniqueJobs.length})</label>}<select aria-label="Posting availability" value={vacancyFilter} onChange={e=>setVacancyFilter(e.target.value)} className="rounded border p-2"><option value="All">Availability: All</option><option value="open">Verified open</option><option value="closed">Posting closed</option><option value="unknown">Unverified</option></select><select aria-label="Sort jobs" value={ranking} onChange={e=>setRanking(e.target.value)} className="rounded border p-2"><option value="reviewed">Sort: Reviewed first, then fit</option><option value="fit">Sort: Fit score only</option></select></div></div>
          <div className="mobile-job-list">{filtered.map(job=><article key={job.id} className="mobile-job-card">
            <div className="flex items-center justify-between gap-3"><p className="font-bold">{job.company}</p><JobFit job={job}/></div>
            <button type="button" onClick={()=>setSelectedJob(job)} className="brand-text mt-2 text-left text-lg font-semibold">{job.position}</button>
            <p className="mt-2 text-sm text-slate-500">{job.location} · {job.work_mode||'—'} · {vacancyLabel(job)}</p><p className="mt-2 text-xs">Company score: <CompanyBadge score={findCompany(companyScores,job.company)} onClick={()=>setCompanyDetail(job.company)}/></p><JobDates job={job}/>{job.duplicate_of_job_id!=null&&<p className="text-xs text-amber-700">Linked duplicate #{job.duplicate_of_job_id}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-3"><label className="flex-1 text-xs text-slate-500">Status<select aria-label={`Status for ${job.position} at ${job.company}`} disabled={!admin} value={job.status||'New'} onChange={e=>setStatus(job.id,e.target.value)} className="mt-1 block w-full rounded-lg border p-2 text-sm">{STATUSES.map(status=><option key={status}>{status}</option>)}</select></label>
            {job.source_url&&<a href={job.source_url} target="_blank" rel="noreferrer" className="brand-text inline-flex min-h-11 items-center gap-1 text-sm">{job.source||'Original job'}<ExternalLink size={14}/></a>}
            {admin&&<button type="button" aria-label={`Delete ${job.position} at ${job.company}`} onClick={()=>deleteJob(job)} className="min-h-11 rounded-lg p-2 text-red-600"><Trash2 size={18}/></button>}</div>
          </article>)}</div>
          {filtered.length===0&&<div className="empty-state"><BriefcaseBusiness size={28}/><h2>{jobs.length?'No jobs match your filters':'Your job search starts here'}</h2><p>{jobs.length?'No records in this view match the current filters. Choose another view for verification, applications or history.':'Search for new jobs to start tracking.'}</p>{jobs.length>0?<button type="button" className="brand-text" onClick={()=>{setQ('');setSf('All');setMf('All');setLf('All');setSrcf('All');setFf('All');setVacancyFilter('All')}}>Clear filters</button>:<button type="button" className="brand-text" onClick={refreshOpportunities}>Search new jobs</button>}</div>}
          <div className="desktop-job-table mt-3 overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Company</th><th>Company Score</th><th>Job name</th><th>Capabilities needed</th><th>Location</th><th>Mode</th><th>% Fit</th><th>Application Status</th><th>Availability</th><th>Source</th><th>Dates</th><th className="text-right">Action</th></tr></thead><tbody>{filtered.map(j=>{const caps=jobSkills.filter(s=>s.job_id===j.id).sort((a,b)=>b.importance-a.importance);const topCaps=caps.slice(0,3);return <tr className="border-t align-top" key={j.id}><td className="p-3 font-bold whitespace-nowrap">{j.company}</td><td className="py-3"><CompanyBadge score={findCompany(companyScores,j.company)} onClick={()=>setCompanyDetail(j.company)}/></td><td className="min-w-[220px] py-3 pr-3"><button onClick={()=>setSelectedJob(j)} className="brand-text text-left font-semibold hover:underline">{j.position}<span className="mt-1 block text-[11px] font-normal text-slate-500">View full job details →</span></button>{j.duplicate_of_job_id!=null&&<span className="text-xs text-amber-700">Linked duplicate #{j.duplicate_of_job_id}</span>}</td><td className="min-w-[260px] py-3 pr-3"><div className="flex max-w-md flex-wrap gap-1.5">{topCaps.length?topCaps.map(s=><span key={`${j.id}-${s.skill}`} title={`Importance ${s.importance}/5 · ${s.requirement_level||'unknown'} · ${s.profile_match_status||'unknown'}`} className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700">{s.skill}</span>):<span className="text-xs text-slate-400">Not mapped yet</span>}</div>{caps.length>3&&<details className="mt-2"><summary className="brand-text cursor-pointer select-none text-xs font-bold">Show all ({caps.length})</summary><div className="mt-2 flex max-w-md flex-wrap gap-1.5">{caps.slice(3).map(s=><span key={`${j.id}-all-${s.skill}`} className="theme-soft rounded-full px-2 py-1 text-[11px] font-medium">{s.skill}</span>)}</div></details>}</td><td className="py-3">{j.location}</td><td className="py-3">{j.work_mode||'—'}</td><td className="py-3"><JobFit job={j}/></td><td className="py-3"><select disabled={!admin} value={j.status||'New'} onChange={e=>setStatus(j.id,e.target.value)} className="rounded border p-1.5 text-xs">{STATUSES.map(x=><option key={x}>{x}</option>)}</select></td><td className="py-3 text-xs">{vacancyLabel(j)}</td><td className="py-3">{j.source_url?<a className="brand-text" href={j.source_url} target="_blank" rel="noreferrer">{j.source}<ExternalLink className="inline" size={11}/></a>:j.source}</td><td className="py-3 min-w-[135px]"><JobDates job={j}/></td><td className="p-2 text-right">{admin&&<button type="button" onClick={()=>deleteJob(j)} title="Delete job" className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-red-200 px-2 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"><Trash2 size={14}/>Delete</button>}</td></tr>})}</tbody></table></div>
        </>:page==='skills'?<>
          <h1 className="text-2xl font-bold">Skills Intelligence</h1><p className="text-sm text-slate-500">Demand within your tracked jobs, not the entire job market. Linked duplicates and unclassified legacy skill tags are excluded. Percentages use only jobs with at least one classified required or preferred skill. Equivalent wording may appear in separate rows.</p><select aria-label="Statistics scope" value={history?"all":"active"} onChange={e=>setHistory(e.target.value==="all")} className="mt-3 rounded border p-2"><option value="active">Verified open, relevant postings</option><option value="all">All jobs / history</option></select><div className="mt-4 grid gap-3 md:grid-cols-3"><div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Jobs in scope</p><b className="brand-text text-3xl">{statsScope.length}</b></div><div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Not analysed</p><b className="brand-text text-3xl">{statsScope.length-mapped}</b></div><div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Total analysed</p><b className="brand-text text-3xl">{totalIntel}</b></div></div><div className="mt-4 overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Rank</th><th>Skill</th><th>Profile evidence across jobs</th><th>Total</th><th>% Analysed Jobs</th><th>Importance</th><th>Score</th></tr></thead><tbody>{skills.map((s,i)=><tr className="border-t" key={s.display_skill}><td className="p-3 font-bold">#{i+1}</td><td className="font-semibold">{s.display_skill}</td><td className="py-2 text-xs">{s.matched_count+s.partial_count+s.unproven_count>0?<div><span className="text-emerald-700">{s.matched_count} matched</span> · {s.partial_count} partial · {s.unproven_count} not established{s.unknown_count>0&&<div className="text-slate-500">{s.unknown_count} unclassified</div>}</div>:<Knowledge skill={s.display_skill} profile={profileSkills}/>}<div className="text-slate-500">{s.required_count} required · {s.preferred_count} preferred</div></td><td>{s.opportunity_count}</td><td>{totalIntel?Math.round(s.opportunity_count/totalIntel*100):0}%</td><td>{s.avg_importance}/5</td><td className="brand-text font-bold">{s.demand_score}</td></tr>)}</tbody></table></div>
        </>:<>
          <div className="flex flex-wrap items-start gap-3"><div><h1 className="text-2xl font-bold">New Opportunities</h1><p className="text-sm text-slate-500">Review each verified opportunity and add the ones you want to track.</p></div><button disabled={refreshing} onClick={refreshOpportunities} className="theme-outline ml-auto flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-bold"><RefreshCw size={14} className={refreshing?'animate-spin':''}/>{refreshing?'Searching…':'Refresh'}</button></div>{refreshMsg&&<p className="mt-2 text-xs text-slate-500">{refreshMsg}</p>}<div className="opportunity-grid mt-4 grid gap-3">{candidates.filter(c=>c.review_status!=='Added').map(c=><article key={c.id} className="opportunity-card rounded-xl border bg-white p-4 shadow-sm"><div className="opportunity-head flex gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b>{c.company}</b><Fit n={c.fit_score}/></div><p className="opportunity-title">{c.position}</p><p className="opportunity-meta text-xs text-slate-500">{c.location} · {c.work_mode||'—'} · {c.source}</p>{c.description&&<p className="opportunity-description mt-2 text-sm text-slate-600">{cleanDescription(c.description)}</p>}{c.source_url&&<a href={c.source_url} target="_blank" rel="noreferrer" className="opportunity-link brand-text text-xs font-semibold">View original job <ExternalLink className="ml-1 inline" size={11}/></a>}</div></div>{admin&&<div className="opportunity-actions mt-3 border-t pt-3"><button onClick={()=>promote(c.id)} className="theme-primary flex min-h-11 items-center rounded-lg px-3 py-2 text-xs font-bold text-white"><Check className="mr-1" size={14}/>Add to Main</button></div>}</article>)}</div>
        </>}
      </main>
    </div>
  </div>
}
