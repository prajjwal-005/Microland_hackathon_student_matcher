import { Router } from 'express'
import { prisma, USER_INCLUDE } from '../db.js'
import { auth } from '../middleware/auth.js'
import { syncUserSkills } from '../skills.js'
import { formatUser, norm } from '../matching.js'

const router = Router()

router.get('/me', auth, (req, res) => res.json(formatUser(req.user)))

router.put('/me', auth, async (req, res) => {
  const { name, bio, college, availability, skills } = req.body || {}

  await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(bio !== undefined ? { bio: String(bio) } : {}),
      ...(college !== undefined ? { college: String(college) } : {}),
      ...(availability !== undefined ? { availability: String(availability) } : {}),
    },
  })

  if (Array.isArray(skills)) await syncUserSkills(req.user.id, skills)

  const updated = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: USER_INCLUDE,
  })

  res.json(formatUser(updated))
})

// ---------- push notifications ----------
// The app sends its FCM token after login; one row per device.
router.post('/me/push-token', auth, async (req, res) => {
  const token = String(req.body?.token || '').trim()
  if (!token || token.length > 4096) return res.status(400).json({ error: 'token required' })
  const platform = String(req.body?.platform || 'android').slice(0, 20)
  await prisma.pushToken.upsert({
    where: { token },
    update: { userId: req.user.id, platform },
    create: { token, userId: req.user.id, platform },
  })
  res.json({ ok: true })
})

// Called on sign-out, so this device stops getting the previous user's notifications.
router.delete('/me/push-token', auth, async (req, res) => {
  const token = String(req.body?.token || '').trim()
  if (token) await prisma.pushToken.deleteMany({ where: { token, userId: req.user.id } })
  res.json({ ok: true })
})

router.get('/users', auth, async (req, res) => {
  const q = norm(req.query.q)
  const skill = norm(req.query.skill)
  const users = await prisma.user.findMany({ include: USER_INCLUDE })
  const out = []

  for (const u of users) {
    const formatted = formatUser(u)
    const blob = `${formatted.name} ${formatted.bio} ${formatted.college} ${formatted.skills.join(' ')}`.toLowerCase()
    const hasSkill = !skill || formatted.skills.some((s) => s.toLowerCase() === skill)

    if (blob.includes(q) && hasSkill) out.push(formatted)
  }

  res.json(out)
})

export default router