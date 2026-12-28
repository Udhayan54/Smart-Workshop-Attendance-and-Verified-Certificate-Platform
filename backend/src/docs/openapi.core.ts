const errResp = (description: string, code: string, message: string) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
      example: { success: false, error: { code, message } },
    },
  },
});

const authCsrfSecurity = [{ cookieAuth: [], csrfToken: [] }];
const authSecurity = [{ cookieAuth: [] }];

export const corePaths: Record<string, Record<string, unknown>> = {
  '/health': {
    get: {
      tags: ['System'],
      summary: 'Service and MongoDB health check',
      description: 'Public health check. Returns 200 when MongoDB is connected, 503 when degraded. Required Role: Public (Visitor).',
      responses: {
        '200': {
          description: 'Service and database healthy',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Service and database are healthy',
                data: { status: 'healthy', service: 'smart-workshop-backend', environment: 'development', uptimeSeconds: 120, database: { state: 'connected' } },
              },
            },
          },
        },
        '503': errResp('Database disconnected', 'SERVICE_UNAVAILABLE', 'Database is not connected'),
      },
    },
  },
  '/docs.json': {
    get: {
      tags: ['System'],
      summary: 'Legacy static OpenAPI JSON spec',
      description: 'Serves docs/openapi.json. For the live generated spec, use /api-docs.json. Required Role: Public (Visitor).',
      responses: {
        '200': { description: 'OpenAPI 3.0.3 JSON document' },
      },
    },
  },

  // 1. Authentication
  '/auth/register': {
    post: {
      tags: ['Authentication'],
      summary: 'Student self-registration',
      description: 'Public endpoint (rate limited: 50/15m). Always assigns role=Student regardless of submitted role field. Required Role: Visitor.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'password'],
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100, example: 'Alice Student' },
                email: { type: 'string', format: 'email', example: 'alice@example.com' },
                password: { type: 'string', minLength: 8, maxLength: 128, example: 'Password123' },
                phone: { type: 'string', maxLength: 30, example: '9876543210' },
                institution: { type: 'string', maxLength: 150, example: 'Smart Tech Institute' },
                department: { type: 'string', maxLength: 120, example: 'Computer Science' },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Student registered',
          content: { 'application/json': { example: { success: true, message: 'Student account registered successfully', data: { user: { id: '67...', name: 'Alice Student', email: 'alice@example.com', role: 'Student', status: 'active' } } } } },
        },
        '400': errResp('Validation failed', 'VALIDATION_ERROR', 'Validation failed'),
        '409': errResp('Duplicate email', 'EMAIL_EXISTS', 'An account with this email already exists'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many authentication attempts. Please try again later.'),
      },
    },
  },
  '/auth/login': {
    post: {
      tags: ['Authentication'],
      summary: 'Login and issue session + CSRF cookies',
      description: 'Authenticates user, revokes previous session cookie if present (session fixation protection), sets HTTP-only sw.sid cookie and readable sw.csrf cookie, and returns csrfToken. Required Role: Public (All roles).',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email', example: 'admin@example.com' },
                password: { type: 'string', example: 'AdminPass123' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Login successful',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Login successful',
                data: { user: { id: '67...', name: 'Admin User', email: 'admin@example.com', role: 'Administrator', status: 'active' }, csrfToken: '<64-char-hex>', expiresAt: '2026-12-29T10:00:00.000Z' },
              },
            },
          },
        },
        '400': errResp('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        '401': errResp('Invalid credentials', 'INVALID_CREDENTIALS', 'Invalid email or password'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many authentication attempts. Please try again later.'),
      },
    },
  },
  '/auth/logout': {
    post: {
      tags: ['Authentication'],
      summary: 'Logout and revoke active session',
      description: 'Revokes the server-side session in MongoDB and clears sw.sid and sw.csrf cookies. Required Role: Any authenticated role. CSRF required.',
      security: authCsrfSecurity,
      responses: {
        '200': { description: 'Logged out', content: { 'application/json': { example: { success: true, message: 'Logout successful', data: null } } } },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Missing/invalid CSRF token', 'CSRF_MISSING', 'Missing CSRF token'),
      },
    },
  },
  '/auth/me': {
    get: {
      tags: ['Authentication'],
      summary: 'Get authenticated user profile',
      description: 'Returns the currently authenticated user. Required Role: Any authenticated role.',
      security: authSecurity,
      responses: {
        '200': { description: 'Authenticated profile', content: { 'application/json': { example: { success: true, message: 'Authenticated user profile retrieved', data: { user: { id: '67...', email: 'alice@example.com', role: 'Student', status: 'active' } } } } } },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
      },
    },
  },
  '/auth/csrf': {
    get: {
      tags: ['Authentication'],
      summary: 'Rotate and retrieve CSRF token',
      description: 'Rotates the CSRF token bound to the current session, sets sw.csrf cookie, and returns csrfToken. Required Role: Any authenticated role.',
      security: authSecurity,
      responses: {
        '200': { description: 'CSRF token issued', content: { 'application/json': { example: { success: true, message: 'CSRF token issued', data: { csrfToken: '<64-char-hex>' } } } } },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
      },
    },
  },
  '/auth/forgot-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Request password reset link',
      description: 'Always returns 200 to prevent account enumeration. Emails a single-use reset token if an active account matches. Required Role: Public.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email', example: 'alice@example.com' } } },
          },
        },
      },
      responses: {
        '200': { description: 'Generic confirmation', content: { 'application/json': { example: { success: true, message: 'If an active account exists with that email, a password reset link has been sent.', data: null } } } },
        '400': errResp('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many authentication attempts. Please try again later.'),
      },
    },
  },
  '/auth/reset-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Confirm password reset',
      description: 'Validates single-use reset token, updates password hash, marks token used, and revokes all active sessions. Required Role: Public.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['token', 'newPassword'],
              properties: {
                token: { type: 'string', example: '<reset-token>' },
                newPassword: { type: 'string', minLength: 8, maxLength: 128, example: 'NewPassword456' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Password reset successful', content: { 'application/json': { example: { success: true, message: 'Password has been reset successfully. Please log in again.', data: null } } } },
        '400': errResp('Invalid/expired/used token', 'INVALID_RESET_TOKEN', 'Invalid or expired password reset token'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many authentication attempts. Please try again later.'),
      },
    },
  },

  // 2. Users and Roles
  '/users/me': {
    get: {
      tags: ['Users'],
      summary: 'Get own profile',
      description: 'Returns the authenticated user profile. Required Role: Any authenticated role.',
      security: authSecurity,
      responses: {
        '200': { description: 'Own profile retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
      },
    },
    patch: {
      tags: ['Users'],
      summary: 'Update own profile',
      description: 'Updates allowed profile fields (name, phone, institution, department). Role and status cannot be self-modified. Required Role: Any authenticated role. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100, example: 'Alice Updated' },
                phone: { type: 'string', maxLength: 30, example: '9876543211' },
                institution: { type: 'string', maxLength: 150, example: 'Tech University' },
                department: { type: 'string', maxLength: 120, example: 'AI & DS' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Profile updated' },
        '400': errResp('Validation failed', 'VALIDATION_ERROR', 'Validation failed'),
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Missing/invalid CSRF', 'CSRF_INVALID', 'Invalid CSRF token'),
      },
    },
  },
  '/users/staff': {
    post: {
      tags: ['Users'],
      summary: 'Create staff account',
      description: 'Creates a Trainer, Coordinator, or Administrator account. Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'password', 'role'],
              properties: {
                name: { type: 'string', example: 'Coord Main' },
                email: { type: 'string', format: 'email', example: 'coord@example.com' },
                password: { type: 'string', minLength: 8, example: 'StaffPass123' },
                role: { type: 'string', enum: ['Trainer', 'Coordinator', 'Administrator'] },
                phone: { type: 'string' },
                institution: { type: 'string' },
                department: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Staff account created' },
        '400': errResp('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '409': errResp('Duplicate email', 'EMAIL_EXISTS', 'An account with this email already exists'),
      },
    },
  },
  '/users': {
    get: {
      tags: ['Users'],
      summary: 'List all users',
      description: 'Returns all platform users without passwordHash. Required Role: Administrator.',
      security: authSecurity,
      responses: {
        '200': { description: 'Users retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/users/{id}': {
    get: {
      tags: ['Users'],
      summary: 'Get user by ID',
      description: 'Returns user profile if requester is the user themselves or Administrator. Required Role: Self or Administrator.',
      security: authSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'User ObjectId' }],
      responses: {
        '200': { description: 'User retrieved' },
        '400': errResp('Invalid ID', 'INVALID_ID', 'Invalid user ID'),
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to access this resource'),
        '404': errResp('Not found', 'USER_NOT_FOUND', 'User not found'),
      },
    },
  },
  '/users/{id}/status': {
    patch: {
      tags: ['Users'],
      summary: 'Update user status',
      description: 'Sets user status to active, inactive, or suspended (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['active', 'inactive', 'suspended'] } } },
          },
        },
      },
      responses: {
        '200': { description: 'User status updated' },
        '400': errResp('Invalid ID/validation', 'INVALID_ID', 'Invalid user ID'),
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Not found', 'USER_NOT_FOUND', 'User not found'),
      },
    },
  },

  // 3. Categories
  '/categories': {
    get: {
      tags: ['Categories'],
      summary: 'List workshop categories',
      description: 'Publicly lists active categories. Passing ?includeInactive=true requires an authenticated Administrator (403 otherwise). Required Role: Public (active only) / Administrator (all).',
      parameters: [{ name: 'includeInactive', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } }],
      responses: {
        '200': { description: 'Categories retrieved' },
        '403': errResp('Admin required for inactive categories', 'FORBIDDEN', 'Administrator access required to view inactive categories'),
      },
    },
    post: {
      tags: ['Categories'],
      summary: 'Create category',
      description: 'Creates a workshop category (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'slug'],
              properties: {
                name: { type: 'string', example: 'Web Engineering' },
                slug: { type: 'string', example: 'web-engineering' },
                description: { type: 'string', example: 'Modern web development workshops' },
                isActive: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Category created' },
        '400': errResp('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '409': errResp('Duplicate slug', 'SLUG_EXISTS', 'Category slug already exists'),
      },
    },
  },
  '/categories/{id}': {
    get: {
      tags: ['Categories'],
      summary: 'Get category by ID or slug',
      description: 'Public lookup by MongoDB ObjectId or slug. Required Role: Public.',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Category retrieved' },
        '404': errResp('Not found', 'CATEGORY_NOT_FOUND', 'Category not found'),
      },
    },
    patch: {
      tags: ['Categories'],
      summary: 'Update category',
      description: 'Updates category fields (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                slug: { type: 'string' },
                description: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Category updated' },
        '400': errResp('Invalid ID', 'INVALID_ID', 'Invalid category ID'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Not found', 'CATEGORY_NOT_FOUND', 'Category not found'),
        '409': errResp('Duplicate slug', 'SLUG_EXISTS', 'Category slug already exists'),
      },
    },
  },
  '/categories/{id}/archive': {
    post: {
      tags: ['Categories'],
      summary: 'Archive category',
      description: 'Marks category inactive (isActive=false, audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Category archived' },
        '400': errResp('Invalid ID', 'INVALID_ID', 'Invalid category ID'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Not found', 'CATEGORY_NOT_FOUND', 'Category not found'),
      },
    },
  },

  // 4. Workshops & Trainer Assignments
  '/workshops/public': {
    get: {
      tags: ['Workshops'],
      summary: 'List published workshops (public)',
      description: 'Returns only Published workshops. Private onlineMeetingLink is never returned. Required Role: Public (Visitor).',
      parameters: [
        { name: 'categoryId', in: 'query', schema: { type: 'string' } },
        { name: 'search', in: 'query', schema: { type: 'string' } },
        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 50 } },
      ],
      responses: { '200': { description: 'Published workshops retrieved' } },
    },
  },
  '/workshops/public/{idOrSlug}': {
    get: {
      tags: ['Workshops'],
      summary: 'Get published workshop detail (public)',
      description: 'Returns single Published workshop and non-cancelled sessions without onlineMeetingLink. Required Role: Public.',
      parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Published workshop retrieved' },
        '404': errResp('Not found or not published', 'WORKSHOP_NOT_FOUND', 'Published workshop not found'),
      },
    },
  },
  '/workshops': {
    get: {
      tags: ['Workshops'],
      summary: 'List workshops (scoped by role)',
      description: 'Administrator sees all workshops; Coordinator sees assigned workshops; Trainer sees assigned workshops. Includes onlineMeetingLink. Required Role: Administrator, Coordinator, Trainer.',
      security: authSecurity,
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['Draft', 'Published', 'Completed', 'Cancelled', 'Archived'] } },
        { name: 'categoryId', in: 'query', schema: { type: 'string' } },
      ],
      responses: {
        '200': { description: 'Workshops retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
    post: {
      tags: ['Workshops'],
      summary: 'Create Draft workshop',
      description: 'Creates a workshop in Draft status (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['categoryId', 'title', 'slug', 'description', 'capacity'],
              properties: {
                categoryId: { type: 'string', example: '67...' },
                title: { type: 'string', example: 'Fullstack TypeScript Bootcamp' },
                slug: { type: 'string', example: 'fullstack-ts-bootcamp' },
                description: { type: 'string', example: 'Hands-on workshop covering Node.js, Express, and MongoDB.' },
                agenda: { type: 'array', items: { type: 'string' } },
                outcomes: { type: 'array', items: { type: 'string' } },
                prerequisites: { type: 'array', items: { type: 'string' } },
                trainerIds: { type: 'array', items: { type: 'string' } },
                coordinatorIds: { type: 'array', items: { type: 'string' } },
                mode: { type: 'string', enum: ['offline', 'online', 'hybrid'], default: 'offline' },
                venue: { type: 'string', example: 'Auditorium A' },
                onlineMeetingLink: { type: 'string', example: 'https://meet.example.com/room-1' },
                timezone: { type: 'string', default: 'Asia/Kolkata' },
                capacity: { type: 'integer', minimum: 1, maximum: 10000, example: 50 },
                registrationOpenAt: { type: 'string', format: 'date-time', nullable: true },
                registrationCloseAt: { type: 'string', format: 'date-time', nullable: true },
                cancellationCutoffAt: { type: 'string', format: 'date-time', nullable: true },
                eligibilityPercentage: { type: 'number', minimum: 1, maximum: 100, default: 75 },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Draft workshop created' },
        '400': errResp('Validation error', 'VALIDATION_ERROR', 'Validation failed'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Category not found', 'CATEGORY_NOT_FOUND', 'Category not found'),
        '409': errResp('Slug exists', 'SLUG_EXISTS', 'Workshop slug already exists'),
      },
    },
  },
  '/workshops/{id}': {
    get: {
      tags: ['Workshops'],
      summary: 'Get workshop details and sessions',
      description: 'Returns workshop (including onlineMeetingLink) and sessions. Coordinators/Trainers must be assigned. Required Role: Administrator, assigned Coordinator, assigned Trainer.',
      security: authSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Workshop retrieved' },
        '400': errResp('Invalid ID', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to this workshop'),
        '404': errResp('Not found', 'WORKSHOP_NOT_FOUND', 'Workshop not found'),
      },
    },
    patch: {
      tags: ['Workshops'],
      summary: 'Update workshop details',
      description: 'Updates workshop fields. Cannot modify trainerIds/coordinatorIds here (use PATCH /workshops/{id}/staff). eligibilityPercentage is locked once published. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                slug: { type: 'string' },
                description: { type: 'string' },
                mode: { type: 'string', enum: ['offline', 'online', 'hybrid'] },
                venue: { type: 'string' },
                onlineMeetingLink: { type: 'string' },
                capacity: { type: 'integer' },
                eligibilityPercentage: { type: 'number' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Workshop updated' },
        '400': errResp('Locked eligibility or invalid capacity', 'ELIGIBILITY_LOCKED', 'Eligibility percentage can only be changed while workshop is in Draft status'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
        '404': errResp('Not found', 'WORKSHOP_NOT_FOUND', 'Workshop not found'),
      },
    },
  },
  '/workshops/{id}/staff': {
    patch: {
      tags: ['Trainer & Coordinator Assignments'],
      summary: 'Assign coordinators and trainers to workshop',
      description: 'Validates all coordinatorIds are active Coordinators and trainerIds are active Trainers (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                trainerIds: { type: 'array', items: { type: 'string' } },
                coordinatorIds: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Staff assigned' },
        '400': errResp('Invalid/inactive staff ID', 'INVALID_STAFF', 'One or more trainerIds are invalid or inactive'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Not found', 'WORKSHOP_NOT_FOUND', 'Workshop not found'),
      },
    },
  },
  '/workshops/{id}/image': {
    post: {
      tags: ['Workshops'],
      summary: 'Upload workshop banner image',
      description: 'Uploads JPEG/PNG/WebP image up to 5MB via multipart/form-data field "image". Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: { type: 'object', required: ['image'], properties: { image: { type: 'string', format: 'binary' } } },
          },
        },
      },
      responses: {
        '200': { description: 'Image uploaded' },
        '400': errResp('File required/invalid', 'FILE_REQUIRED', 'Image file is required'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
    get: {
      tags: ['Workshops'],
      summary: 'Get workshop banner image',
      description: 'Serves banner image publicly only for Published workshops. Required Role: Public (Published only).',
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Image binary stream' },
        '403': errResp('Not published', 'FORBIDDEN', 'Image is not publicly available'),
        '404': errResp('Not found', 'IMAGE_NOT_FOUND', 'Workshop image not found'),
      },
    },
  },
  '/workshops/{id}/publish': {
    post: {
      tags: ['Workshops'],
      summary: 'Publish Draft workshop',
      description: 'Requires Draft status, venue (for offline/hybrid), and at least 1 non-cancelled session. Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Workshop published' },
        '400': errResp('Missing session or venue', 'SESSION_REQUIRED', 'At least one session is required before publishing a workshop'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/workshops/{id}/complete': {
    post: {
      tags: ['Workshops'],
      summary: 'Mark workshop Completed',
      description: 'Sets status=Completed (required before issuing certificates). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Workshop completed' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '404': errResp('Not found', 'WORKSHOP_NOT_FOUND', 'Workshop not found'),
      },
    },
  },
  '/workshops/{id}/cancel': {
    post: {
      tags: ['Workshops'],
      summary: 'Cancel workshop',
      description: 'Sets status=Cancelled with optional reason (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { reason: { type: 'string' } } } } } },
      responses: {
        '200': { description: 'Workshop cancelled' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/workshops/{id}/archive': {
    post: {
      tags: ['Workshops'],
      summary: 'Archive workshop',
      description: 'Sets status=Archived (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Workshop archived' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },

  // 5. Workshop Sessions
  '/sessions': {
    get: {
      tags: ['Sessions'],
      summary: 'List workshop sessions (scoped by assignment)',
      description: 'Admin sees all; Coordinator sees assigned workshop sessions; Trainer sees sessions where trainerId matches them OR (trainerId is null and workshop includes them). Required Role: Administrator, Coordinator, Trainer.',
      security: authSecurity,
      parameters: [{ name: 'workshopId', in: 'query', schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Sessions retrieved' },
        '400': errResp('Invalid workshopId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to this workshop'),
      },
    },
    post: {
      tags: ['Sessions'],
      summary: 'Create workshop session',
      description: 'Creates a session. Optional trainerId overrides the workshop-level trainer for this session and must be an active Trainer. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['workshopId', 'title', 'startTime', 'endTime'],
              properties: {
                workshopId: { type: 'string' },
                title: { type: 'string', example: 'Session 1 - API Architecture' },
                description: { type: 'string' },
                trainerId: { type: 'string', nullable: true, description: 'Optional session-level Trainer override' },
                startTime: { type: 'string', format: 'date-time' },
                endTime: { type: 'string', format: 'date-time' },
                checkInOpenAt: { type: 'string', format: 'date-time' },
                checkInCloseAt: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Session created' },
        '400': errResp('Invalid dates or trainerId', 'INVALID_TRAINER', 'Invalid or inactive trainerId'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/sessions/{id}': {
    patch: {
      tags: ['Sessions'],
      summary: 'Update non-finalized session',
      description: 'Updates session fields including session-level trainerId override (null to inherit workshop trainers). Finalized sessions cannot be modified. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                trainerId: { type: 'string', nullable: true },
                startTime: { type: 'string', format: 'date-time' },
                endTime: { type: 'string', format: 'date-time' },
                checkInOpenAt: { type: 'string', format: 'date-time' },
                checkInCloseAt: { type: 'string', format: 'date-time' },
                status: { type: 'string', enum: ['Scheduled', 'InProgress', 'Cancelled'] },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Session updated' },
        '400': errResp('Finalized or invalid trainer', 'SESSION_FINALIZED', 'Finalized sessions cannot be modified'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
};
