import { IUser } from '../modules/users/user.model';
import { ISessionAuth } from '../modules/auth/sessionAuth.model';

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      sessionAuth?: ISessionAuth;
    }
  }
}

export {};
