import { Router } from 'express'
import crypto from 'node:crypto'
import { prisma, PROJECT_INCLUDE, USER_INCLUDE } from '../db.js'
import { auth } from '../middleware/auth.js'
import { formatUser, norm, rankUsers } from '../matching.js'
import { sendPush } from '../push.js'

const router = Router()

function formatProject(p, { withMembers = false, showCode = false } = {}) {
  const needed = (p.roles || []).map((r) => r.skill?.name || r.roleName)
  const out = {
    id: p.id,
    title: p.title,
    description: p.description || '',
    domain: p.domain || '',
    needed_skills: needed,
    roles: (p.roles || []).map((r) => ({ id: r.id, roleName: r.roleName, skill: r.skill?.name || null })),
    owner: { id: p.owner.id, name: p.owner.name },
  }
  if (showCode) out.join_code = p.joinCode
  if (withMembers) {
    out.members = (p.members || []).map((m) => ({ ...formatUser(m.user), role_name: m.roleName || 'Member' }))
  }
  return out
}

router.get('/projects', auth, async (req, res) => {
  const q = norm(req.query.q)
  const selected = String(req.query.skill || '')
    .split(',')
    .map(norm)
    .filter(Boolean)
  const projects = await prisma.project.findMany({
    include: PROJECT_INCLUDE,
    orderBy: { createdAt: 'desc' },
  })
  const out = []
  for (const p of projects) {
    const formatted = formatProject(p)
    const blob = `${formatted.title} ${formatted.description} ${formatted.domain}`.toLowerCase()
    if (!blob.includes(q)) continue
    if (!selected.length) {
      out.push(formatted)
      continue
    }
    const projSkills = new Set(formatted.needed_skills.map((s) => s.toLowerCase()))
    const hits = selected.filter((s) => projSkills.has(s)).length
    if (hits > 0) out.push({ ...formatted, _hits: hits })
  }
  if (selected.length) out.sort((a, b) => b._hits - a._hits)
  res.json(out.map(({ _hits, ...rest }) => rest))
})

router.post('/projects', auth, async (req, res) => {
  const { title, description, domain, needed_skills } = req.body || {}
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'title required' })

  const joinCode = crypto.randomBytes(6).toString('base64url').slice(0, 8)
  const project = await prisma.project.create({
    data: {
      ownerId: req.user.id,
      title: String(title).trim(),
      description: description ? String(description) : '',
      domain: domain ? String(domain) : null,
      joinCode,
      members: { create: { userId: req.user.id, roleName: 'Owner' } },
    },
  })

  for (const raw of needed_skills || []) {
    const name = String(raw || '').trim()
    if (!name) continue
    const skill = await prisma.skill.upsert({ where: { name }, update: {}, create: { name } })
    await prisma.projectRole.create({
      data: { projectId: project.id, roleName: `${name} Builder`, skillId: skill.id },
    })
  }

  const full = await prisma.project.findUnique({ where: { id: project.id }, include: PROJECT_INCLUDE })
  res.status(201).json(formatProject(full, { withMembers: true, showCode: true }))
})

router.get('/projects/:pid', auth, async (req, res) => {
  const p = await prisma.project.findUnique({ where: { id: req.params.pid }, include: PROJECT_INCLUDE })
  if (!p) return res.status(404).json({ error: 'Project not found' })
  res.json(formatProject(p, { withMembers: true, showCode: p.ownerId === req.user.id }))
})

router.get('/projects/:pid/matches', auth, async (req, res) => {
  const p = await prisma.project.findUnique({ where: { id: req.params.pid }, include: PROJECT_INCLUDE })
  if (!p) return res.status(404).json({ error: 'Project not found' })
  const excludeIds = new Set(p.members.map((m) => m.userId))
  const needed = p.roles.map((r) => r.skill?.name || r.roleName)
  const minPct = Math.max(0, Math.min(100, Number(req.query.min_pct) || 0))
  const users = await prisma.user.findMany({ include: USER_INCLUDE })
  res.json(rankUsers(users, needed, { excludeIds, minScore: minPct / 100 }))
})

router.post('/projects/join', auth, async (req, res) => {
  const code = String(req.body?.code || '').trim()
  const p = await prisma.project.findUnique({ where: { joinCode: code }, include: PROJECT_INCLUDE })
  if (!p) return res.status(404).json({ error: 'Invalid code' })
  const already = p.ownerId === req.user.id || p.members.some((m) => m.userId === req.user.id)
  await prisma.membership.upsert({
    where: { projectId_userId: { projectId: p.id, userId: req.user.id } },
    update: {},
    create: { projectId: p.id, userId: req.user.id, roleName: 'Member' },
  })
  const full = await prisma.project.findUnique({ where: { id: p.id }, include: PROJECT_INCLUDE })
  res.json(formatProject(full, { withMembers: true }))
  if (!already) {
    void sendPush(prisma, [p.ownerId], {
      title: 'New teammate',
      body: `${req.user.name} joined ${p.title}`,
      route: `/project/${p.id}`,
    })
  }
})


export default router
