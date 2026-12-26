import { getCache } from '@vercel/functions'
import { createHash, randomUUID } from 'node:crypto'

export const preferredRegion = 'iad1'
const slots = [0,1,2,3]
const ttl = 22
const maxUnits = 24
const maxSlots = maxUnits + slots.length - 2
function battleSize(kind:number, expanded:boolean) {
  return kind===3 ? (expanded?24:16) : (expanded?16:10)
}
type Score = {
  hp: number, shield?: number, rechargeAt?: number, life: number, points: number, until: number, last: number,
  received: number[], rings: number, finished: number
}
type Match = {
  start: number, winner: number | null, scores: (Score | null)[],
  size?: number, targets?: number[][], teams?: number[], sides?: (number|null)[], looks?: (number[] | null)[]
}
type Frame = {
  pose: number[], hits: number[][], pieces: number[][], rings: number,
  thunder?: number[], world?: number[][], taken?: number[], pops?: number[]
}
type Member = {
  owner: string, epoch: string, at: number, slot: number, side?: number, expanded?: boolean, look: number[],
  options: number[], match: Match | null, round: number, frame: Frame | null
}
function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
function int(n: unknown, low: number, high: number): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= low && n <= high
}
function vector(v: unknown, bounds: number[]): v is number[] {
  return Array.isArray(v) && v.length === bounds.length &&
    bounds.every((n,i) => int(v[i],n < 0 ? n : 0, Math.abs(n)))
}
function validFrame(f: Frame) {
  // Centimetres, milliradians, gun, grounded, shot counter, impact, life.
  const pose=[-28000,-30000,-28000,-6284,-1600,105,1,100000,-60000,-65000,-60000,500]
  // Optional slide flag, followed on snow by skis (1) or one of 40 chairs (2–41).
  const length=f?.pose?.length
  if (length>=13) pose.push(1)
  if (length>=14) pose.push(41)
  if (length===17) {
    if (f.pose[13]!==1 || !int(f.pose[14],1,3) || !int(f.pose[16],300,1000)) return false
    pose.push(3,1000,1000)
  }
  return f && vector(f.pose,pose) &&
    (f.thunder===undefined || vector(f.thunder,[1,500,-60000,-65000,-60000])) &&
    Array.isArray(f.hits) && [4,12,18,maxSlots].includes(f.hits.length) && f.hits.every(h=>vector(h,[500,100000])) &&
    Array.isArray(f.pieces) && f.pieces.length <= 64 && f.pieces.every(p=>vector(p,[-28000,-30000,-28000,3,1])) &&
    int(f.rings,0,10) &&
    (f.pops===undefined || vector(f.pops,[120,120,120,120,120])) &&
    (f.taken===undefined || (Array.isArray(f.taken) && f.taken.length<=160 && f.taken.every(i=>int(i,0,159)))) &&
    (f.world===undefined || (Array.isArray(f.world) && f.world.length<=maxUnits &&
      f.world.every(a=>vector(a,[maxSlots-1,-28000,-30000,-28000,-6284,-1600,1,100,100,500,500,maxUnits,3600000,maxSlots,100000,-1001,-1001,-1001,3600000,2000,3600000,1]))))
}
function score(arena: boolean): Score {
  return { hp:100, ...(arena ? {shield:100} : {}), life:0, points:0, until:0, last:-1, received:[0,0,0,0], rings:0, finished:0 }
}
// The host runs the same 3D collisions, opponents and storm as the offline
// game. The room publishes a single score and winning side for every client.
function battleScore(m: Match, host: Member, kind: number, now: number) {
  const units=host.frame?.world
  if (host.round!==m.start || !units || units.length!==(m.size??battleSize(kind,false))) return
  const living:number[]=[], teams=[0,0]
  for (const u of units) {
    const [id,,,,,,,hp,,life,points,,revive,killer]=u
    const s=m.scores[id]
    if (s) Object.assign(s,{hp,life,points,until:m.start+revive,last:killer-1})
    if (hp>0) living.push(id)
    teams[m.sides?.[id]??u[21]]+=points
  }
  if (kind===4) {
    m.teams=teams
    if (Math.max(...teams)>=15 || (now-m.start>=180000 && teams[0]!==teams[1]))
      m.winner=teams[0]>teams[1]?0:-2
  } else if (living.length===1) m.winner=living[0]
  else if (!living.some(i=>i<4)) m.winner=-3
}
// Whichever hit arrives first claims a target once per appearance. A later
// request on the same disc cannot score again until a new cycle is visible.
function targetScore(m: Match, ready: Member[], now: number) {
  const discs=m.targets!
  for (const p of ready.sort((a,b)=>a.at-b.at)) {
    if (p.at>m.start+45000) continue
    for (const [i,t] of discs.entries()) {
      if (p.frame?.pops?.[i]!==t[0]+1 || p.at-m.start<t[1]) continue
      const points=(t[0]+i)%4===3?3:1
      m.scores[p.slot]!.points+=points
      discs[i]=[t[0]+1,now-m.start+840,p.slot,points]
    }
  }
}
// Only the host's slot writes the shared scoreboard. Cumulative hits are scoped
// to a single victim life so a retried or delayed update cannot deal damage twice.
function advance(m: Match, members: (Member|null)[], kind: number, now: number) {
  const elapsed=now-m.start
  if (m.winner !== null || elapsed<0 || kind===1) return
  const active=members.filter((p):p is Member => !!p && !!m.scores[p.slot])
  if (active.length<2) return
  const ready=active.filter(p=>p.round===m.start && p.at>=m.start && p.frame &&
    p.frame.pose[11]===m.scores[p.slot]!.life && p.at>=m.scores[p.slot]!.until)
  if (kind>=3 && kind<=5) {
    battleScore(m,members[0]!,kind,now)
    return
  }
  if (kind===6) {
    targetScore(m,ready,now)
  } else if (kind===0) {
    // Arena has no simulation host for the world. Recharge each shield
    // once per room update using elapsed time, independent of client FPS.
    for (const s of m.scores) {
      if (!s || !s.rechargeAt || now<=s.rechargeAt) continue
      s.shield=Math.min(100,(s.shield??0)+(now-s.rechargeAt)*.012)
      s.rechargeAt=s.shield===100 ? 0 : now
    }
    for (const p of ready) {
      const a=m.scores[p.slot]!
      if (a.until>now) continue
      for (const q of ready) {
        if (q===p) continue
        const b=m.scores[q.slot]!
        const [life,total]=p.frame!.hits[q.slot]
        if (life!==b.life || b.until>now || total<=b.received[p.slot]) continue
        const damage=Math.min(220,total-b.received[p.slot])
        b.received[p.slot]=total
        const absorbed=Math.min(b.shield??0,damage)
        b.shield=(b.shield??0)-absorbed
        b.rechargeAt=now+4000
        b.hp=Math.max(0,b.hp-(damage-absorbed))
        b.last=p.slot
        if (!b.hp) {
          a.points++
          b.life++; b.hp=100; b.shield=100; b.rechargeAt=0; b.until=now+2500; b.received.fill(0)
          if (a.points>=5) {m.winner=p.slot;return}
        }
      }
    }
  } else {
    for (const p of ready) {
      const a=m.scores[p.slot]!
      a.rings=Math.max(a.rings,p.frame!.rings)
      if (a.rings===10 && !a.finished) a.finished=p.at
    }
    const first=ready.filter(p=>m.scores[p.slot]!.finished).sort((a,b)=>m.scores[a.slot]!.finished-m.scores[b.slot]!.finished)[0]
    if (first) {m.winner=first.slot;return}
  }
  if (elapsed>=(kind===2?60000:kind===6?45000:180000)) {
    const points=(p:Member)=>kind===2?m.scores[p.slot]!.rings:m.scores[p.slot]!.points
    const best=Math.max(...active.map(points))
    const leaders=active.filter(p=>points(p)===best)
    m.winner=leaders.length===1?leaders[0].slot:-1
  }
}
export async function POST(req: Request) {
  const origin=req.headers.get('origin')
  if (!origin || !URL.canParse(origin) || new URL(origin).host!==req.headers.get('host')) return reply({},403)
  if (req.headers.get('content-type')!=='application/json'||!int(Number(req.headers.get('content-length')),1,8192)) return reply({},400)
  const data=await req.json().catch(()=>null)
  if (!data || typeof data.code!=='string'||!/^[A-Z0-9]{4,10}$/.test(data.code) ||
      typeof data.key!=='string'||!/^[0-9a-f]{32}$/.test(data.key) ||
      !['join','sync','leave','start','reset'].includes(data.action)) return reply({},400)
  const {action,code,options,look,frame}=data
  if (action!=='leave' && (!vector(look,[4,4,7,7,3,6]) || !vector(options,[6,4,4]) ||
      (data.side!==undefined&&!int(data.side,0,1)) || (frame!=null&&!validFrame(frame)))) return reply({},400)
  const owner=createHash('sha256').update(data.key).digest('hex')
  try {
    const cache=getCache({namespace:'jasons-game-rooms-v1'})
    const name=(i:number)=>code+'-'+i
    const members=await Promise.all(slots.map(async i=>{
      const p=await cache.get(name(i)) as Member|null
      return p && Date.now()-p.at<16000?p:null
    }))
    const now=Date.now()
    let host=members[0]
    for (const i of [1,2,3]) if (!host || members[i]?.epoch!==host.epoch) members[i]=null
    let slot=members.findIndex(p=>p?.owner===owner)
    if (action==='leave') {
      if (slot>=0 && (!data.epoch||data.epoch===host?.epoch)) await cache.delete(name(slot))
      return reply({})
    }
    if (action!=='join' && (!host || data.epoch!==host.epoch))
      return reply({error:'closed',anotherLobby:!!host && !host.match},410)
    // A different server instance can briefly see a pre-start or pre-reset
    // copy. Never overwrite a newer scoreboard or reuse a seat on that read.
    const versions=data.versions
    if (action!=='join' && vector(versions,slots.map(()=>Number.MAX_SAFE_INTEGER))) {
      for (const i of slots) {
        const stale=versions[i]>(members[i]?.at??0)
        if (stale && (i===0 || i===slot || (action==='start' && options[0]===4 && members[i]) || (!members[i] && now-versions[i]<2000))) return reply({retry:true})
      }
      if (slot<0) return reply({error:'closed'},410)
    }
    if (slot<0) {
      if (host?.match) return reply({error:'playing'},409)
      if (!host) slot=0
      else {
        const offset=parseInt(owner.slice(0,2),16)%3
        slot=[0,1,2].map(i=>1+(i+offset)%3).find(i=>!members[i])??-1
      }
      if (slot<0) return reply({error:'full'},409)
    }
    const previous=members[slot]?JSON.stringify(members[slot]):''
    const p:Member=members[slot]??{owner,slot,epoch:host?.epoch??randomUUID(),at:0,look,options,match:null,round:0,frame:null}
    members[slot]=p
    if (!slot) host=p
    if (!host) return reply({error:'closed'},410)
    if ((action==='start'||action==='reset') && slot!==0) return reply({error:'host'},403)
    const switching=!host.match && data.side!==undefined && p.side!==data.side
    if (!host.match) {
      // Each player owns just their own selection. Freeze the full lineup at launch.
      if (switching) p.side=data.side
      p.expanded=data.expanded===true
      p.look=look
      if (!slot) host.options=options
    }
    if (action==='start' && !host.match && members.filter(Boolean).length>=2) {
      host.match={start:now+4200,winner:null,scores:members.map(a=>a?score(options[0]===0):null),looks:members.map(a=>a?.look??null)}
      // Keep mixed rooms playable when a friend still has the earlier game open.
      if (options[0]>=3 && options[0]<=5)
        host.match.size=battleSize(options[0],members.every(a=>!a || a.expanded===true))
      if (options[0]===6) host.match.targets=Array.from({length:5},()=>[0,0,-1,0])
      if (options[0]===4) {
        host.match.teams=[0,0]
        host.match.sides=members.map(a=>a?(a.side??0):null)
      }
    }
    if (action==='reset' && host.match && data.round===host.match.start) host.match=null
    const m=host.match
    if (m && !m.scores[slot]) return reply({error:'playing'},409)
    if (!m) {p.frame=null;p.round=0}
    else if (data.round===m.start && frame) {
      const kind=host.options[0]
      p.frame={pose:frame.pose,hits:frame.hits,pieces:[1,3,4].includes(kind)?frame.pieces:[],rings:frame.rings}
      if (frame.thunder) {
        if (slot!==0 || ![0,3,4,5].includes(kind)) return reply({error:'host'},403)
        p.frame.thunder=frame.thunder
      }
      if (kind===6 && frame.pops) p.frame.pops=frame.pops
      if (!slot && kind>=3 && kind<=5 && frame.world){
        p.frame.world=frame.world
        p.frame.taken=frame.taken||[]
      }
      p.round=m.start
    }
    const write=switching||action!=='sync'||now-p.at>=120
    if (write) {
      const last=p.at
      p.at=now
      if (m && slot===0) {
        if (members.filter(Boolean).length<2 && m.winner===null) host.match=null
        else advance(m,members,host.options[0],now)
      }
      p.at=last
      // Publish on launch, respawn and changes. Idle players send a heartbeat.
      const readyAt=m ? Math.max(m.start,m.scores[slot]!.until) : 0
      if (now-last>=2900 || (last<readyAt && now>=readyAt) || JSON.stringify(p)!==previous) {
        p.at=now
        await cache.set(name(slot),p,{ttl})
      }
    }
    return reply({epoch:host.epoch,slot,options:host.options,match:host.match,now,
      thunder:host.match && host.round===host.match.start?host.frame?.thunder:undefined,
      world:host.match && host.round===host.match.start?host.frame?.world:undefined,
      taken:host.match && host.round===host.match.start?host.frame?.taken:undefined,
      players:members.map(a=>a?{at:a.at,expanded:!!a.expanded,side:a.side??0,look:a.look,pose:a.round===host!.match?.start?a.frame?.pose:null,
        hits:slot===0 && a.round===host!.match?.start?a.frame?.hits:undefined,
        pieces:a.round===host!.match?.start?a.frame?.pieces:[]}:null)})
  } catch {
    return reply({error:'network'},503)
  }
}
