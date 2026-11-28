import { Router } from 'express'
import { prisma, PROJECT_INCLUDE, USER_INCLUDE } from '../db.js'
import { auth } from '../middleware/auth.js'
import { makePlan } from '../agent.js'
import { sendPush } from '../push.js'
const router = Router()

router.post('/agent/plan', auth, async (req, res) => {
  const goal = String(req.body?.goal || '').trim()
  if (!goal) return res.status(400).json({ error: 'goal required' })
  const rawPct = Number(req.body?.min_pct || 0)
  const minPct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, Math.round(rawPct))) : 0

  const users = await prisma.user.findMany({ include: USER_INCLUDE })
  const plan = await makePlan(req.user, users, goal, minPct, {
    loadMyProjects: () =>
      prisma.project.findMany({
        where: { OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }] },
        include: PROJECT_INCLUDE,
      }),
  })
  const action = await prisma.agentAction.create({
    data: {
      userId: req.user.id,
      goal,
      type: 'team_plan',
      payload: plan,
      why: `Shortlisted ${plan.matches.length} matches (> ${minPct}%) via ${plan.mode}`,
      status: 'pending',
    },
  })
  res.json({ ...plan, action_id: action.id })
})

// Sends only what the user approved: their own pending plan, once, and only to the people
// that plan proposed.
router.post('/agent/approve', auth, async (req, res) => {
  const { drafts = [], action_id } = req.body || {}
  if (!action_id) return res.status(400).json({ error: 'action_id required' })

  const action = await prisma.agentAction.findFirst({
    where: { id: String(action_id), userId: req.user.id, type: 'team_plan' },
  })
  if (!action) return res.status(404).json({ error: 'plan not found' })

  const claimed = await prisma.agentAction.updateMany({
    where: { id: action.id, status: 'pending' },
    data: { status: 'approved' },
  })
  if (claimed.count === 0) return res.status(409).json({ error: 'plan already handled' })

  const allowed = new Set((action.payload?.drafts || []).map((d) => String(d.to_user_id)))
  const done = new Set()
  const invited = []
  let sent = 0

  for (const d of drafts) {
    const to = String(d?.to_user_id || '')
    const body = String(d?.body || '').trim().slice(0, 1000)
    if (!allowed.has(to) || done.has(to) || !body) continue
    done.add(to)
    await prisma.agentAction.create({
      data: {
        userId: req.user.id,
        goal: 'Send team invite',
        type: 'invite_message',
        payload: {
          to_user_id: to,
          from_id: req.user.id,
          from_name: req.user.name,
          body,
          plan_id: action.id,
        },
        why: 'Approved by user in Team Finder',
        status: 'sent',
      },
    })
    sent += 1
    invited.push(to)
  }

  res.json({ sent })
  void sendPush(prisma, invited, {
    title: 'Team invite',
    body: `${req.user.name} invited you to their hackathon team`,
    route: '/profile',
  })
})

router.get('/agent/actions', auth, async (req, res) => {
  const actions = await prisma.agentAction.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 25,
  })
  res.json(actions)
})

router.get('/messages', auth, async (req, res) => {
  const rows = await prisma.agentAction.findMany({
    where: { type: 'invite_message', status: 'sent' },
    orderBy: { createdAt: 'desc' },
  })
  const inbox = rows
    .filter((r) => r.payload && r.payload.to_user_id === req.user.id)
    .map((r) => ({
      id: r.id,
      from: { id: r.payload.from_id, name: r.payload.from_name },
      to_id: r.payload.to_user_id,
      body: r.payload.body,
      created_at: r.createdAt.toISOString(),
    }))
  res.json(inbox)
})

export default router
