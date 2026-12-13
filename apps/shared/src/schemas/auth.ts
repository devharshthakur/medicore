import { z } from 'zod';
import { emailFieldSchema, passwordFieldSchema } from './common';

export const loginSchema = z.object({
  email: emailFieldSchema,
  password: passwordFieldSchema,
});

export type LoginInput = z.output<typeof loginSchema>;

export const signUpSchema = z.object({
  name: z.string('Name is required').min(1, 'Name is required'),
  email: emailFieldSchema,
  password: passwordFieldSchema,
  hospitalId: z.string('Choose a hospital').min(1, 'Choose a hospital'),
});

export type SignUpInput = z.output<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({
  email: emailFieldSchema,
});

export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordFieldSchema,
    confirmPassword: z.string('Re-enter your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({
  email: emailFieldSchema,
  otp: z
    .string('Enter the 6-digit code from your email')
    .length(6, 'Enter the 6-digit code from your email'),
});

export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;
