import { AppError } from '../../common/errors/AppError';
import { ISession } from '../sessions/session.model';
import { IUser } from '../users/user.model';
import { IWorkshop } from './workshop.model';

export function isStaffAssignedToWorkshop(user: IUser, workshop: IWorkshop): boolean {
  const uid = user._id.toString();
  if (user.role === 'Administrator') return true;
  if (user.role === 'Coordinator') {
    return workshop.coordinatorIds.some((id) => id.toString() === uid);
  }
  if (user.role === 'Trainer') {
    return workshop.trainerIds.some((id) => id.toString() === uid);
  }
  return false;
}

export function isStaffAssignedToSession(
  user: IUser,
  workshop: IWorkshop,
  session: ISession
): boolean {
  const uid = user._id.toString();
  if (user.role === 'Administrator') return true;
  if (user.role === 'Coordinator') {
    return workshop.coordinatorIds.some((id) => id.toString() === uid);
  }
  if (user.role === 'Trainer') {
    // Session-level trainer overrides workshop-level trainer assignment.
    if (session.trainerId) {
      return session.trainerId.toString() === uid;
    }
    return workshop.trainerIds.some((id) => id.toString() === uid);
  }
  return false;
}

export function assertCanManageWorkshop(user: IUser, workshop: IWorkshop): void {
  if (user.role === 'Administrator') return;
  if (user.role === 'Coordinator') {
    const uid = user._id.toString();
    if (workshop.coordinatorIds.some((id) => id.toString() === uid)) {
      return;
    }
  }
  throw new AppError(
    'You are not assigned to manage this workshop',
    403,
    'WORKSHOP_ACCESS_DENIED'
  );
}
