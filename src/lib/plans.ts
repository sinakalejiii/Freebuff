import type { Plan } from './types'

export const BUSINESS_PLANS: Plan[] = ['trial', 'basic', 'pro', 'enterprise']

export const PLAN_PRICE: Record<Plan, number> = {
  trial: 0,
  basic: 450_000,
  pro: 1_250_000,
  enterprise: 3_900_000,
}
