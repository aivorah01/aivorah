export type ModalType = 'name' | 'password' | 'location' | 'ssoInfo' | null;

export interface NotificationPrefs {
  assignmentAlerts: boolean;
  teacherMessages: boolean;
  weeklyReport: boolean;
  progressNudges: boolean;
  challengeUpdates: boolean;
}
