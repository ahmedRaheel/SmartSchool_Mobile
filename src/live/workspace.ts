/** Live workspace contracts. These helpers have no dependency on demo state. */
export type Actor = {
  userId: string; tenantId?: string | null; branchId?: string | null;
  studentId?: string | null; employeeId?: string | null; driverId?: string | null;
  displayName?: string | null; firstName?: string | null; lastName?: string | null;
  email?: string | null; roles: string[]; mustChangePassword?: boolean; isImpersonated?: boolean;
};
export type Metric = { label: string; value: number | null };
export type Workspace = {
  title: string; path: string; metrics: [string, string][];
};
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = (value: unknown): value is string => typeof value === 'string' && guid.test(value) && value !== '00000000-0000-0000-0000-000000000000';
const admin = ['tenant','tenantadmin','owner','admin','adminofficer','principal'];
export function getWorkspace(actor: Actor): Workspace | null {
  if (!validId(actor.tenantId) || actor.mustChangePassword || actor.isImpersonated) return null;
  const roles = new Set(actor.roles.map(role => role.toLowerCase()));
  if (admin.some(role => roles.has(role))) return {
    title:'School overview', path:'/dashboard/admin',
    metrics:[['Students','Students'],['ActiveStudents','Active students'],['Employees','Employees'],
      ['AdmissionsAwaitingReview','Admissions awaiting review'],['OutstandingInvoices','Outstanding invoices'],['UnreadNotifications','Unread notifications']]
  };
  if (roles.has('parent')) return {
    title:'Family overview', path:'/dashboard/parent/me',
    metrics:[['children','Linked children'],['assignments','Visible assignments'],['results','Published results'],['feeDueDates','Visible fee due dates']]
  };
  if (roles.has('student') && validId(actor.studentId)) return {
    title:'Student overview', path:'/dashboard/student/'+actor.studentId, metrics:[['Enrollments','Active enrolments'],['Results','Published results'],['OutstandingInvoices','Outstanding invoices']]
  };
  if (roles.has('teacher') && validId(actor.employeeId)) return {
    title:'Teaching overview', path:'/dashboard/teacher/'+actor.employeeId, metrics:[['CourseAssignments','Course assignments'],['PendingLeaves','Pending leave requests']]
  };
  if (roles.has('driver') && validId(actor.driverId)) return {
    title:'Transport overview', path:'/dashboard/driver/'+actor.driverId, metrics:[['ActiveVehicleAssignments','Active vehicle assignments']]
  };
  if (roles.has('examiner')) return {
    title:'Examination overview', path:'/dashboard/examiner', metrics:[['UpcomingExams','Upcoming exams'],['ActiveExams','Active exams'],['ResultsPendingVerification','Results pending verification']]
  };
  return null;
}
export function parseActor(value: unknown): Actor {
  if (!value || typeof value !== 'object') throw new Error('Invalid account response.');
  const actor = value as Actor;
  if (!validId(actor.userId) || !Array.isArray(actor.roles) || actor.roles.length === 0 ||
      actor.roles.some(role => typeof role !== 'string')) throw new Error('Invalid account response.');
  return actor;
}
export function extractMetrics(workspace: Workspace, value: unknown): Metric[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid dashboard response.');
  const fields = Object.entries(value).map(([key, field]) => [key.toLowerCase(), field] as const);
  return workspace.metrics.map(([key,label]) => {
    const field = fields.find(([name]) => name === key.toLowerCase())?.[1];
    return {label,value: Array.isArray(field) ? field.length : typeof field === 'number' && Number.isFinite(field) && field >= 0 ? field : null};
  });
}
export function httpsBase(raw: string | undefined): string | null {
  try {
    if (!raw) return null;
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/+$/, '');
  } catch { return null; }
}
export function unwrapResult(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('isSuccess' in value)) return value;
  if (value.isSuccess !== true || !('value' in value)) throw new Error('The school service could not complete the request.');
  return value.value;
}
