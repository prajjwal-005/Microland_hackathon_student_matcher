import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()

export const USER_INCLUDE = { skills: { include: { skill: true } } }

export const PROJECT_INCLUDE = {
  owner: true,
  roles: { include: { skill: true } },
  members: { include: { user: { include: USER_INCLUDE } } },
}
