import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerCitizenSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  phone: z.string().regex(/^\+91[- ]?\d{10}$/, 'Phone must use +91 format').optional().or(z.literal('')),
  assignedDistrictId: z.string().optional().nullable(),
});

export const createCitizenReportSchema = z.object({
  categoryId: z.string().min(1),
  title: z.string().min(4).max(200),
  description: z.string().min(10).max(2000),
  incidentAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Valid date and time required'),
  districtId: z.string().optional().nullable(),
  locality: z.string().min(2).max(160),
  latitude: z.coerce.number().min(15.5).max(20.5).optional().nullable(),
  longitude: z.coerce.number().min(77.0).max(81.5).optional().nullable(),
  contactPhone: z.string().max(24).optional().nullable(),
  contactEmail: z.string().email().optional().nullable().or(z.literal('')),
  evidenceFiles: z
    .array(
      z.object({
        fileName: z.string().min(1).max(160),
        fileType: z
          .string()
          .refine(
            (val) => ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(val.toLowerCase()),
            'Unsupported evidence file type. Allowed: JPG, PNG, WebP, PDF.'
          ),
        sizeBytes: z.number().int().min(1).max(1_200_000).optional(),
        dataUrl: z
          .string()
          .max(1_800_000, 'Attachment exceeds maximum allowed encoded size (1.2 MB).')
          .refine(
            (val) => /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/i.test(val),
            'Invalid attachment data URL format.'
          )
          .optional(),
      })
    )
    .max(3, 'At most 3 supporting files may be attached.')
    .optional(),
});

export const reviewCitizenReportSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'RESOLVED']),
  notes: z.string().min(3).max(1000),
  duplicateOfId: z.string().optional().nullable(),
  promoteToIncident: z.boolean().optional(),
});

export const recoverSchema = z.object({
  email: z.string().email(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().regex(/^\+91[- ]?\d{10}$/, 'Phone must use +91 format').optional().or(z.literal('')).nullable(),
  themePreference: z.enum(['dark', 'light', 'system']).optional(),
});

export const createIncidentSchema = z.object({
  firNumber: z.string().max(64).optional().nullable(),
  categoryId: z.string().min(1),
  title: z.string().min(4).max(200),
  description: z.string().min(10).max(2000),
  incidentAt: z.string().datetime().optional(),
  districtId: z.string().min(1),
  mandalId: z.string().optional().nullable(),
  policeStationId: z.string().optional().nullable(),
  areaId: z.string().optional().nullable(),
  locality: z.string().min(2).max(120),
  latitude: z.coerce.number().min(15.5).max(20.5),
  longitude: z.coerce.number().min(77.0).max(81.5),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  sourceName: z.string().min(2).max(150).default('Analyst Field Entry'),
  dataSourceType: z
    .enum(['DEMO_DATA', 'OFFICIAL_VERIFIED', 'IMPORTED_VERIFIED', 'UNVERIFIED_REPORT'])
    .default('DEMO_DATA'),
});

export const updateIncidentSchema = createIncidentSchema.partial().extend({
  verificationStatus: z.enum(['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'FLAGGED']).optional(),
  assignedOfficerId: z.string().optional().nullable(),
});

export const verificationReviewSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'FLAGGED']),
  notes: z.string().min(3).max(1000),
  evidenceChecked: z.boolean().default(true),
  sourceValidated: z.boolean().default(false),
});

export const alertStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED']),
});

export const createUserSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  password: z.string().min(12),
  badgeNumber: z.string().max(40).optional().nullable(),
  phone: z.string().optional().nullable(),
  role: z.enum([
    'SUPER_ADMIN',
    'POLICE_ADMIN',
    'INTELLIGENCE_ANALYST',
    'VERIFICATION_OFFICER',
    'READ_ONLY_VIEWER',
  ]),
  assignedDistrictId: z.string().optional().nullable(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum([
    'SUPER_ADMIN',
    'POLICE_ADMIN',
    'INTELLIGENCE_ANALYST',
    'VERIFICATION_OFFICER',
    'READ_ONLY_VIEWER',
  ]),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean().optional(),
  fullName: z.string().min(2).max(120).optional(),
  assignedDistrictId: z.string().optional().nullable(),
});

export const updateSettingsSchema = z.object({
  settings: z.array(
    z.object({
      key: z.string().min(1),
      value: z.union([z.string(), z.number(), z.boolean()]),
    })
  ),
});

export const createSavedFilterSchema = z.object({
  name: z.string().min(2).max(80),
  module: z.string().min(2).max(40),
  filterConfig: z.record(z.unknown()),
});

export const importStatsSchema = z.object({
  sourceName: z.string().min(3).max(150),
  csvContent: z.string().min(10),
});
