import { Router } from 'express'
import { prisma, USER_INCLUDE } from '../db.js'
import { auth } from '../middleware/auth.js'
import { formatUser } from '../matching.js'
import { sendPush } from '../push.js'

const router = Router()

router.post('/projects/:pid/requests', auth, async (req, res) => {
  const p = await prisma.project.findUnique({ where: { id: req.params.pid } })
  if (!p) return res.status(404).json({ error: 'Project not found' })

  const jr = await prisma.joinRequest.create({
    data: {
      projectId: p.id,
      userId: req.user.id,
      message: req.body?.message || '',
    },
  })

  res.status(201).json(jr)
  if (p.ownerId !== req.user.id) {
    void sendPush(prisma, [p.ownerId], {
      title: 'Join request',
      body: `${req.user.name} wants to join ${p.title}`,
      route: `/project/${p.id}`,
    })
  }
})

router.get('/projects/:pid/requests', auth, async (req, res) => {
  const p = await prisma.project.findUnique({ where: { id: req.params.pid } })
  if (!p) return res.status(404).json({ error: 'Project not found' })
  if (p.ownerId !== req.user.id) return res.status(403).json({ error: 'Owner only' })

  const rows = await prisma.joinRequest.findMany({
    where: { projectId: p.id },
    include: { user: { include: USER_INCLUDE } },
  })

  res.json(rows.map((r) => ({
    id: r.id,
    status: r.status,
    message: r.message,
    user: formatUser(r.user),
  })))
})

router.post('/requests/:rid/respond', auth, async (req, res) => {
  const jr = await prisma.joinRequest.findUnique({
    where: { id: req.params.rid },
    include: { project: true },
  })

  if (!jr) return res.status(404).json({ error: 'Request not found' })
  if (jr.project.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'Owner only' })
  }

  const status = req.body?.status === 'accepted' ? 'accepted' : 'rejected'
  const updated = await prisma.joinRequest.update({
    where: { id: jr.id },
    data: { status },
  })

  if (status === 'accepted') {
    await prisma.membership.upsert({
      where: {
        projectId_userId: {
          projectId: jr.projectId,
          userId: jr.userId,
        },
      },
      update: {},
      create: {
        projectId: jr.projectId,
        userId: jr.userId,
        roleName: 'Member',
      },
    })
  }

  res.json(updated)
  void sendPush(prisma, [jr.userId], {
    title: status === 'accepted' ? "You're in!" : 'Join request declined',
    body:
      status === 'accepted'
        ? `${req.user.name} accepted you into ${jr.project.title}`
        : `${req.user.name} declined your request for ${jr.project.title}`,
    route: `/project/${jr.projectId}`,
  })
})

export default router