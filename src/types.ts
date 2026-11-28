export interface UserProfile {
  id: string
  name: string
  email: string
  bio: string
  college: string
  availability: string
  skills: string[]
  role_name?: string
}

export interface ProjectSummary {
  id: string
  title: string
  description: string
  domain: string
  needed_skills: string[]
  owner: { id: string; name: string }
  is_member?: boolean
  member_count?: number
  join_code?: string
  members?: UserProfile[]
}

export interface MatchItem {
  user: UserProfile
  score: number
  why: string
}

export interface DraftInvite {
  to_user_id: string
  body: string
}

export interface PlanResponse {
  action_id?: string
  skills_needed: string[]
  min_pct: number
  matches: MatchItem[]
  role_split: { role: string; who: string; tasks: string }[]
  drafts: DraftInvite[]
  next_steps: string[]
  mode: string
}

export interface InboxMessage {
  id: string
  from: { id: string; name: string }
  to_id: string
  body: string
  created_at: string
}
