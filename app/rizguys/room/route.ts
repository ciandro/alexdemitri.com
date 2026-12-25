import { getCache } from '@vercel/functions'
import { createHash } from 'node:crypto'

export const preferredRegion = 'iad1'
const slots = [0, 1, 2, 3]
type Member = {
  owner: string, at: number, slot: number, zone: number, x: number, y: number,
  face: number, outfit: number[], stars: number, wave: boolean
}
function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
function int(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
}

// Independent slots keep simultaneous updates from replacing another player's movement.
export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get('host')) return reply({}, 403)
  if (req.headers.get('content-type') !== 'application/json' ||
      !int(Number(req.headers.get('content-length')), 1, 768)) return reply({}, 400)
  const data = await req.json().catch(() => null)
  if (!data || typeof data.code !== 'string' || !/^[A-Z0-9]{6,10}$/.test(data.code) ||
      typeof data.key !== 'string' || !/^[a-f0-9]{32}$/.test(data.key)) return reply({}, 400)
  const { zone,x,y,face,outfit,stars,wave } = data
  if (!data.leave && (!int(zone,0,3) || !int(x,-15000,15000) || !int(y,-11000,99000) ||
      !int(face,-315,315) || !int(stars,0,31) || typeof wave !== 'boolean' ||
      !Array.isArray(outfit) || outfit.length !== 8 ||
      ![2,5,4,5,5,2,5,3].every((max,i) => int(outfit[i],0,max)))) return reply({},400)
  const owner = createHash('sha256').update(data.key).digest('hex')
  const cache = getCache({namespace:'rizrooms-v1'})
  const key = (i: number) => data.code + '-' + i
  try {
    const now = Date.now()
    const people = await Promise.all(slots.map(async i => {
      const p = await cache.get(key(i)) as Member | null
      return p && now - p.at < 14000 ? p : null
    }))
    let slot = people.findIndex(p => p?.owner === owner)
    if (data.leave) {
      if (slot >= 0) await cache.delete(key(slot))
      return reply({})
    }
    if (slot < 0) {
      const start = parseInt(owner.slice(0,2),16) % 4
      slot = slots.map(i => (i+start)%4).find(i => !people[i]) ?? -1
    }
    if (slot < 0) return reply({full:true},409)
    const me: Member = {owner,slot,zone,x,y,face,outfit,stars,wave,at:now}
    if (!people[slot] || now - people[slot]!.at >= 260) {
      await cache.set(key(slot),me,{ttl:18})
    }
    people[slot] = null
    return reply({slot, peers:people.filter((p): p is Member => !!p).map(p => ({
      slot:p.slot,zone:p.zone,x:p.x,y:p.y,face:p.face,outfit:p.outfit,stars:p.stars,wave:p.wave
    }))})
  } catch {
    return reply({},503)
  }
}
