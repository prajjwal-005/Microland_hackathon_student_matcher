import { formatUser, rankUsers } from './matching.js'

const SKILL_VOCAB = [
  'React', 'Flask', 'Python', 'Node', 'Django', 'FastAPI', 'Java', 'Kotlin',
  'Flutter', 'Figma', 'UI/UX', 'Pitch', 'Marketing', 'Data Science', 'ML',
  'SQL', 'Firebase', 'TypeScript', 'Fintech', 'DevOps', 'Backend', 'Frontend',
]

const SYSTEM = `You are SquadUp's team-building concierge for student hackathons.
Tools:
- get_my_projects: the user's own projects, their open roles and current members. Call it first when the goal mentions "my project", "my team" or a project by name.
- search_profiles: find candidates by skill.
- get_profile: read one candidate's full profile (bio, college, availability, skill levels) before recommending them.
- submit_plan: hand in the final proposal, exactly once.
Rules:
- For skills_needed and search_profiles, use concise canonical skill names that match student profiles (e.g. "React", "Python", "Flask", "Node", "Pitch", "Figma", "ML", "UI/UX", "Fintech", "Flutter", "Firebase").
- Only recommend users returned by search_profiles. Never recommend someone who is already a member of the project.
- Every match needs a specific one-sentence 'why' based on their skills/availability.
- Draft short, friendly intro messages, suggest a role split, and 3-4 next steps.
- Never claim a message was sent - the user must approve first.`

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_profiles',
      description: 'Find student profiles that have any of the given skills.',
      parameters: {
        type: 'object',
        properties: { skills: { type: 'array', items: { type: 'string' } } },
        required: ['skills'],
      },
    },
  },
    {
    type: 'function',
    function: {
      name: 'get_profile',
      description: "Read one student's full profile: bio, college, availability and skill levels.",
      parameters: {
        type: 'object',
        properties: { user_id: { type: 'string' } },
        required: ['user_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_my_projects',
      description: "List the user's own projects with their open roles and current members.",
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'submit_plan',
      description: 'Submit the final proposal for the user to review.',
      parameters: {
        type: 'object',
        properties: {
          skills_needed: { type: 'array', items: { type: 'string' } },
          matches: {
            type: 'array',
            items: {
              type: 'object',
              properties: { user_id: { type: 'string' }, why: { type: 'string' } },
              required: ['user_id', 'why'],
            },
          },
          role_split: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string' },
                who: { type: 'string' },
                tasks: { type: 'string' },
              },
              required: ['role', 'who', 'tasks'],
            },
          },
          drafts: {
            type: 'array',
            items: {
              type: 'object',
              properties: { to_user_id: { type: 'string' }, body: { type: 'string' } },
              required: ['to_user_id', 'body'],
            },
          },
          next_steps: { type: 'array', items: { type: 'string' } },
        },
        required: ['skills_needed', 'matches', 'role_split', 'drafts', 'next_steps'],
      },
    },
  },
]

function extractSkills(goal) {
  const g = goal.toLowerCase()
  return SKILL_VOCAB.filter((s) => g.includes(s.toLowerCase()))
}

function searchCandidates(users, meId, skills, minScore = 0) {
  return rankUsers(users, skills, { excludeIds: new Set([meId]), limit: 8, minScore })
}

function publicProfile(u) {
  const { email, ...rest } = formatUser(u)
  return rest
}

function projectSummary(p, meId) {
  return {
    project_id: p.id,
    title: p.title,
    description: p.description || '',
    domain: p.domain || '',
    i_am_owner: p.ownerId === meId,
    open_roles: (p.roles || []).map((r) => r.skill?.name || r.roleName),
    members: (p.members || []).map((m) => ({
      user_id: m.userId,
      name: m.user?.name || '',
      role: m.roleName || 'Member',
    })),
  }
}

function draftMsg(me, match, goal) {
  const first = match.user.name.split(' ')[0]
  const skills = match.user.skills.slice(0, 3).join(', ')
  return `Hi ${first}! I'm ${me.name}. I'm putting a team together: "${goal.slice(0, 90)}". Your skills (${skills}) look like a great fit. Want to join us?`
}

export function fallbackPlan(me, users, goal, minPct = 0) {
  const minScore = Math.max(0, Math.min(1, minPct / 100))
  const foundSkills = extractSkills(goal)
  const skills = foundSkills.length ? foundSkills : ['React', 'Python']
  const matches = searchCandidates(users, me.id, skills, minScore).slice(0, 4)
  const role_split = matches.map((m) => ({
    role: `${m.user.skills[0] || 'Member'} lead`,
    who: m.user.name,
    tasks: m.why,
  }))
  return {
    skills_needed: skills,
    min_pct: minPct,
    matches,
    role_split,
    drafts: matches.map((m) => ({ to_user_id: m.user.id, body: draftMsg(me, m, goal) })),
    next_steps: matches.length
      ? [
          'Approve the intro messages above',
          'Agree on a project idea and a shared repo',
          'Split frontend / backend / pitch and set a check-in time',
        ]
      : [`Lower the match threshold below ${minPct}% or broaden your skills.`],
    mode: 'rule-based',
  }
}

function hydrate(plan, me, users, mode, minPct, exclude = new Set([me.id])) {
  const minScore = Math.max(0, Math.min(1, minPct / 100))
  const others = users.filter((u) => !exclude.has(u.id))
  const byId = new Map(others.map((u) => [u.id, u]))
  const needed = plan.skills_needed || []
  const scoredList = rankUsers(others, needed, { limit: Math.max(1, others.length), minScore })
  const scored = new Map(scoredList.map((r) => [r.user.id, r]))

  const seen = new Set()
  const matches = []
  for (const m of plan.matches || []) {
    const uid = String(m.user_id || '')
    const u = byId.get(uid)
    if (u && scored.has(uid) && !seen.has(uid)) {
      seen.add(uid)
      matches.push({ user: formatUser(u), score: scored.get(uid).score, why: m.why || '' })
    }
  }
  matches.sort((a, b) => b.score - a.score)

  const ids = new Set(matches.map((m) => m.user.id))
  const names = new Set(matches.map((m) => m.user.name))
  const drafts = (plan.drafts || [])
    .filter((d) => ids.has(String(d.to_user_id || '')) && d.body)
    .map((d) => ({ to_user_id: String(d.to_user_id), body: d.body }))

  return {
    skills_needed: needed,
    min_pct: minPct,
    matches,
    role_split: matches.length ? (plan.role_split || []).filter((r) => names.has(r.who)) : [],
    drafts,
    next_steps: matches.length
      ? plan.next_steps || []
      : [`Lower the match threshold below ${minPct}% or broaden your skills.`],
    mode,
  }
}

async function runGroq(me, users, goal, apiKey, minPct, ctx = {}) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b'
  const minScore = Math.max(0, Math.min(1, minPct / 100))
  const byId = new Map(users.map((u) => [u.id, u]))
  const exclude = new Set([me.id])
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `My name: ${me.name}\nGoal: ${goal}\nMinimum match threshold: > ${minPct}%` },
  ]

  for (let i = 0; i < 6; i++) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: 0.2,
        max_tokens: 2000,
      }),
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) throw new Error(`Groq HTTP ${res.status}`)
    const data = await res.json()
    const msg = data.choices?.[0]?.message
    if (!msg) break
    messages.push(msg)

    const calls = msg.tool_calls || []
    if (!calls.length) break
    for (const tc of calls) {
      const fn = tc.function?.name
            const args = JSON.parse(tc.function?.arguments || '{}')
      console.log(`[agent] tool: ${fn}`, JSON.stringify(args))
      if (fn === 'submit_plan') {
        return hydrate(args, me, users, 'groq', minPct, exclude)
      }
      let result
      if (fn === 'search_profiles') {
        result = rankUsers(users, args.skills || [], { excludeIds: exclude, limit: 8, minScore })
          .map(({ user: { email, ...user }, score, why }) => ({ user, score, why }))
      } else if (fn === 'get_profile') {
        const u = byId.get(String(args.user_id || ''))
        result = u ? publicProfile(u) : { error: 'No user with that id' }
      } else if (fn === 'get_my_projects') {
        const projects = ctx.loadMyProjects ? await ctx.loadMyProjects() : []
        for (const p of projects) for (const m of p.members || []) exclude.add(m.userId)
        result = projects.map((p) => projectSummary(p, me.id))
      } else {
        result = { error: `Unknown tool: ${fn}` }
      }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) })
    }
  }
  return null
}

export async function makePlan(me, users, goal, minPct = 0, ctx = {}) {
  const groqKey = (process.env.GROQ_API_KEY || '').trim()
  if (groqKey) {
    try {
      const plan = await runGroq(me, users, goal, groqKey, minPct, ctx)
      if (plan) return plan
    } catch (e) {
      console.error('Groq agent error, using fallback:', e.message)
    }
  }
  return fallbackPlan(me, users, goal, minPct)
}
