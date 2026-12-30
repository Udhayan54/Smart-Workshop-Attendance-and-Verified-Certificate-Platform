import { z } from 'zod';

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
export type LoginFormValues = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters'),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(254),
    password: passwordRule,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    phone: z.string().trim().max(30, 'Phone number must be at most 30 characters').optional().default(''),
    institution: z.string().trim().max(150, 'Institution must be at most 150 characters').optional().default(''),
    department: z.string().trim().max(120, 'Department must be at most 120 characters').optional().default(''),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type SignupFormValues = z.infer<typeof signupSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
});
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: passwordRule,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must be at most 100 characters'),
  phone: z.string().trim().max(30, 'Phone number must be at most 30 characters'),
  institution: z.string().trim().max(150, 'Institution must be at most 150 characters'),
  department: z.string().trim().max(120, 'Department must be at most 120 characters'),
});
export type ProfileFormValues = z.infer<typeof profileSchema>;

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(254),
  phone: z.string().trim().max(30, 'Phone number must be at most 30 characters').optional().default(''),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(200),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(5000),
  website: z.string().optional().default(''),
});
export type ContactFormValues = z.infer<typeof contactSchema>;

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(200),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(5000),
});
export type CreateTicketFormValues = z.infer<typeof createTicketSchema>;

export const ticketReplySchema = z.object({
  message: z.string().trim().min(1, 'Reply cannot be empty').max(4000),
});
export type TicketReplyFormValues = z.infer<typeof ticketReplySchema>;

export const cancelRegistrationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief cancellation reason (at least 3 characters)')
    .max(500, 'Reason must be at most 500 characters'),
});
export type CancelRegistrationFormValues = z.infer<typeof cancelRegistrationSchema>;
