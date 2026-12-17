export type Difficulty = 'basic' | 'intermediate' | 'advanced';
export type Plan = 'free' | 'plus' | 'pro';
export type AccessTier = Plan;
export type VerificationStatus = 'queued' | 'running' | 'passed' | 'failed' | 'error';
export type TaskStatus = 'locked' | 'available' | VerificationStatus;
export type CreditPolicy = { difficulty: Difficulty; accessTier: AccessTier; eligible: boolean };
const rank: Record<Plan, number> = { free: 0, plus: 1, pro: 2 };
export function hasAccess(currentPlan: Plan, requiredPlan: AccessTier): boolean {
  return rank[currentPlan] >= rank[requiredPlan];
}
export function creditsForTask(policy: CreditPolicy): number {
  if (!policy.eligible) return 0;
  if (policy.accessTier !== 'free' || policy.difficulty === 'advanced') return 5;
  return policy.difficulty === 'intermediate' ? 2 : 1;
}
export function phaseReady(requiredTaskIds: readonly string[], passedTaskIds: readonly string[]): boolean {
  return requiredTaskIds.length > 0 && requiredTaskIds.every(id => passedTaskIds.includes(id));
}
export function phaseComplete(requiredTaskIds: readonly string[], passedTaskIds: readonly string[], requiresGate: boolean, gatePassed: boolean): boolean {
  return phaseReady(requiredTaskIds, passedTaskIds) && (!requiresGate || gatePassed);
}
export function progressPercent(requiredTaskIds: readonly string[], passedTaskIds: readonly string[]): number {
  const required = [...new Set(requiredTaskIds)];
  return required.length ? Math.round(required.filter(id => passedTaskIds.includes(id)).length / required.length * 100) : 0;
}
// Pure policy only. The API must enforce entitlement and ledger uniqueness in a database transaction.
export const routes = { landing:'/', dashboard:'/dashboard', modules:'/modules', project:'/projects/:slug', learn:'/learn/:enrollmentId/:taskId', profile:'/profile/:username', settings:'/settings/profile', rewards:'/rewards', wallet:'/wallet', pricing:'/pricing', billing:'/billing', admin:'/admin/dashboard', adminEditor:'/admin/projects/:id/editor' } as const;
