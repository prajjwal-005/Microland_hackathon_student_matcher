import crypto from 'node:crypto'
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const PEOPLE = [
  ['Demo User', 'demo@squadup.dev', ['Python', 'Flask'], 'Weekends', 'MIT Tech'],
  ['Aisha Perera', 'aisha@squadup.dev', ['React', 'TypeScript', 'Figma'], 'Evenings', 'State Engineering'],
  ['Kavindu Silva', 'kavindu@squadup.dev', ['Python', 'Flask', 'SQL'], 'Weekends', 'National Tech'],
  ['Nimali Fernando', 'nimali@squadup.dev', ['Pitch', 'Marketing', 'Fintech'], 'Weekdays', 'City Business School'],
  ['Ravi Kumar', 'ravi@squadup.dev', ['Flutter', 'Kotlin', 'Firebase'], 'Weekends', 'MIT Tech'],
  ['Sara Jayasuriya', 'sara@squadup.dev', ['ML', 'Python', 'Data Science'], 'Evenings', 'State Engineering'],
  ['Dilan Wickrama', 'dilan@squadup.dev', ['React', 'Node', 'DevOps'], 'Weekdays', 'National Tech'],
  ['Thilini Gunawardena', 'thilini@squadup.dev', ['UI/UX', 'Figma', 'Pitch'], 'Weekends', 'Design Institute'],
]

const PROJECTS = [
  ['Campus Fintech Wallet', 'Split bills and track student budgets.', 'Fintech', ['React', 'Flask', 'Fintech', 'Pitch']],
  ['StudyBuddy AI', 'Smart study planner that adapts to your timetable.', 'EdTech', ['Python', 'ML', 'React']],
  ['Green Campus Tracker', 'Gamified recycling and energy tracking.', 'Sustainability', ['Flutter', 'Firebase', 'UI/UX']],
  ['MediRemind Companion', 'Simple dose schedule & caregiver alert app.', 'HealthTech', ['React', 'Python', 'UI/UX', 'SQL']],
  ['OpenTransit Live', 'Real-time campus shuttle ETA and crowd tracker.', 'Mobility', ['Kotlin', 'Node', 'Firebase', 'DevOps']],
  ['CodeReview Arena', 'Peer-to-peer pull request practice for students.', 'DevTools', ['TypeScript', 'React', 'FastAPI', 'SQL']],
  ['FarmLink Direct', 'Connect local growers directly with campus kitchens.', 'AgriTech', ['Flutter', 'Flask', 'Pitch', 'Marketing']],
  ['VoiceNotes Summarizer', 'Turn lecture audio into structured flashcards.', 'EdTech', ['Python', 'ML', 'Data Science', 'React']],
  ['HackMate Hardware', 'IoT energy monitor for dorm rooms.', 'CleanTech', ['Python', 'DevOps', 'Java', 'UI/UX']],
  ['CareerPath Explorer', 'Map coursework to real internship skill gaps.', 'Career', ['React', 'Django', 'SQL', 'Figma']],
]

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Maya', 'Vikram', 'Priya', 'Arjun', 'Neha', 'Kabir', 'Ishita',
  'Dev', 'Sanya', 'Siddharth', 'Meera', 'Karan', 'Aditi', 'Nikhil', 'Pooja', 'Rahul', 'Divya',
  'Zain', 'Hana', 'Liam', 'Sofia', 'Noah', 'Elena', 'Ethan', 'Chloe', 'Lucas', 'Amara',
  'Tara', 'Yash', 'Riya', 'Varun', 'Nandini', 'Kunal', 'Shreya', 'Om', 'Kavya', 'Harsh',
]

const LAST_NAMES = [
  'Sharma', 'Patel', 'Reddy', 'Nair', 'Mehta', 'Gupta', 'Iyer', 'Rao', 'Verma', 'Kapoor',
  'Singh', 'Joshi', 'Menon', 'Das', 'Bose', 'Kulkarni', 'Bhat', 'Desai', 'Malhotra', 'Pillai',
  'Perera', 'Silva', 'Fernando', 'Kumar', 'Sen', 'Roy', 'Chopra', 'Bansal', 'Agarwal', 'Khanna',
]

const SKILL_POOL = [
  'React', 'Flask', 'Python', 'Node', 'Django', 'FastAPI', 'Java', 'Kotlin',
  'Flutter', 'Figma', 'UI/UX', 'Pitch', 'Marketing', 'Data Science', 'ML',
  'SQL', 'Firebase', 'TypeScript', 'Fintech', 'DevOps',
]

const COLLEGES = ['MIT Tech', 'State Engineering', 'National Tech', 'City Business School', 'Design Institute']
const AVAILABILITIES = ['Weekends', 'Evenings', 'Weekdays', 'Flexible', 'Weeknights + Weekends']
const BIOS = [
  'CS undergrad into rapid prototyping and clean UI.',
  'Full-stack builder looking for an ambitious hackathon squad.',
  'Product-minded developer who loves shipping MVPs in 24h.',
  'Data & ML enthusiast focused on practical apps.',
  'Mobile & design builder focused on smooth UX.',
]

function mulberry32(seed) {
  let a = seed
  return () => {
    let t = (a += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

async function main() {
  if (process.argv.includes('--if-empty')) {
    const existingUsers = await prisma.user.count()
    if (existingUsers > 0) {
      console.log(`Database already seeded (${existingUsers} users) - skipping.`)
      return
    }
  }

  const rng = mulberry32(42)
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  const sample = (arr, k) => {
    const copy = [...arr]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy.slice(0, k)
  }

  // Clear existing data in dependency order
  await prisma.agentAction.deleteMany()
  await prisma.joinRequest.deleteMany()
  await prisma.membership.deleteMany()
  await prisma.projectRole.deleteMany()
  await prisma.project.deleteMany()
  await prisma.userSkill.deleteMany()
  await prisma.user.deleteMany()
  await prisma.skill.deleteMany()

  // Seed canonical skills
  const skillMap = new Map()
  for (const name of SKILL_POOL) {
    const sk = await prisma.skill.create({ data: { name } })
    skillMap.set(name, sk.id)
  }

  const pwHash = bcrypt.hashSync('demo1234', 8)
  const coreUsers = []

  for (const [name, email, skills, availability, college] of PEOPLE) {
    const u = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: pwHash,
        availability,
        college,
        bio: `${name} - student builder.`,
        skills: {
          create: skills.map((s, idx) => ({ skillId: skillMap.get(s), level: Math.max(3, 5 - idx) })),
        },
      },
    })
    coreUsers.push(u)
  }

  // Bulk seed 500 realistic student profiles
  const bulkUsers = []
  const bulkSkills = []
  for (let i = 1; i <= 500; i++) {
    const id = crypto.randomUUID()
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`
    const skills = sample(SKILL_POOL, 2 + Math.floor(rng() * 4))
    bulkUsers.push({
      id,
      name,
      email: `builder${String(i).padStart(3, '0')}@squadup.dev`,
      passwordHash: pwHash,
      college: pick(COLLEGES),
      availability: pick(AVAILABILITIES),
      bio: `${pick(BIOS)} Core: ${skills.slice(0, 2).join(', ')}.`,
    })
    for (const s of skills) {
      bulkSkills.push({
        userId: id,
        skillId: skillMap.get(s),
        level: 2 + Math.floor(rng() * 4),
      })
    }
  }
  await prisma.user.createMany({ data: bulkUsers })
  // SQLite variable limit friendly batching for UserSkill
  for (let i = 0; i < bulkSkills.length; i += 250) {
    await prisma.userSkill.createMany({ data: bulkSkills.slice(i, i + 250) })
  }

  // Seed 10 projects with ProjectRoles and Owner Memberships
  for (let i = 0; i < PROJECTS.length; i++) {
    const [title, description, domain, needed] = PROJECTS[i]
    const owner = coreUsers[(i + 1) % coreUsers.length]
    const joinCode = crypto.randomBytes(6).toString('base64url').slice(0, 8)
    await prisma.project.create({
      data: {
        ownerId: owner.id,
        title,
        description,
        domain,
        joinCode,
        members: { create: { userId: owner.id, roleName: 'Owner' } },
        roles: {
          create: needed.map((s) => ({
            roleName: `${s} Lead`,
            skillId: skillMap.get(s),
          })),
        },
      },
    })
  }

  const totalUsers = await prisma.user.count()
  const totalProjects = await prisma.project.count()
  console.log(`Seeded ${totalUsers} users and ${totalProjects} projects via Prisma.`)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
