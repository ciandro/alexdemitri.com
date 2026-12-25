import { getCache } from '@vercel/functions'
import { createHash, randomUUID } from 'node:crypto'

export const preferredRegion = 'iad1'
const slots = [0,1,2,3]
const ttl = 22
type Score = {
  hp: number, life: number, points: number, until: number, last: number,
  received: number[], rings: number, finished: number
}
type Match = { start: number, winner: number | null, scores: (Score | null)[] }
type Frame = { pose: number[], hits: number[][], pieces: number[][], rings: number }
type Member = {
  owner: string, epoch: string, at: number, slot: number, look: number[],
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
  return f && vector(f.pose,[-28000,-30000,-28000,-6284,-1600,55,1,100000,-60000,-65000,-60000,500]) &&
    Array.isArray(f.hits) && f.hits.length === 4 && f.hits.every(h=>vector(h,[500,100000])) &&
    Array.isArray(f.pieces) && f.pieces.length <= 64 && f.pieces.every(p=>vector(p,[-28000,-30000,-28000,3,1])) &&
    int(f.rings,0,10)
}
function score(): Score {
  return { hp:100, life:0, points:0, until:0, last:-1, received:[0,0,0,0], rings:0, finished:0 }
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
  if (kind===0) {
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
        b.hp=Math.max(0,b.hp-damage)
        b.last=p.slot
        if (!b.hp) {
          a.points++
          b.life++; b.hp=100; b.until=now+2500; b.received.fill(0)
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
  if (elapsed>=(kind===2?60000:180000)) {
    const points=(p:Member)=>kind===2?m.scores[p.slot]!.rings:m.scores[p.slot]!.points
    const best=Math.max(...active.map(points))
    const leaders=active.filter(p=>points(p)===best)
    m.winner=leaders.length===1?leaders[0].slot:-1
  }
}
export async function POST(req: Request) {
  const origin=req.headers.get('origin')
  if (!origin || !URL.canParse(origin) || new URL(origin).host!==req.headers.get('host')) return reply({},403)
  if (req.headers.get('content-type')!=='application/json'||!int(Number(req.headers.get('content-length')),1,4096)) return reply({},400)
  const data=await req.json().catch(()=>null)
  if (!data || typeof data.code!=='string'||!/^[A-Z0-9]{4,10}$/.test(data.code) ||
      typeof data.key!=='string'||!/^[0-9a-f]{32}$/.test(data.key) ||
      !['join','sync','leave','start','reset'].includes(data.action)) return reply({},400)
  const {action,code,options,look,frame}=data
  if (action!=='leave' && (!vector(look,[4,4,7,7,3,6]) || !vector(options,[2,3,4]) ||
      (frame!=null&&!validFrame(frame)))) return reply({},400)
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
    if (action!=='join' && (!host || data.epoch!==host.epoch)) return reply({error:'closed'},410)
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
    if (!host.match) {
      p.look=look
      if (!slot) host.options=options
    }
    if (action==='start' && !host.match && members.filter(Boolean).length>=2) {
      host.match={start:now+4200,winner:null,scores:members.map(a=>a?score():null)}
    }
    if (action==='reset' && host.match && data.round===host.match.start) host.match=null
    const m=host.match
    if (m && !m.scores[slot]) return reply({error:'playing'},409)
    if (!m) {p.frame=null;p.round=0}
    else if (data.round===m.start && frame) {
      p.frame={pose:frame.pose,hits:frame.hits,pieces:host.options[0]===1?frame.pieces:[],rings:frame.rings}
      p.round=m.start
    }
    const write=action!=='sync'||now-p.at>=120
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
      players:members.map(a=>a?{look:a.look,pose:a.round===host!.match?.start?a.frame?.pose:null,
        pieces:a.round===host!.match?.start?a.frame?.pieces:[]}:null)})
  } catch {
    return reply({error:'network'},503)
  }
}
