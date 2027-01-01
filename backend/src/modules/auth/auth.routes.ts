import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireCsrf } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import {
  csrfController,
  devLoginController,
  forgotPasswordController,
  loginController,
  logoutController,
  meController,
  registerController,
  resetPasswordController,
} from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.validation';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  },
});

router.post('/register', authLimiter, validate(registerSchema), registerController);
router.post('/login', authLimiter, validate(loginSchema), loginController);
router.post('/dev-login', devLoginController);
router.post('/logout', requireAuth, requireCsrf, logoutController);
router.get('/me', requireAuth, meController);
router.get('/csrf', requireAuth, csrfController);
router.post(
  '/forgot-password',
  authLimiter,
  validate(forgotPasswordSchema),
  forgotPasswordController
);
router.post(
  '/reset-password',
  authLimiter,
  validate(resetPasswordSchema),
  resetPasswordController
);

export const authRouter = router;
