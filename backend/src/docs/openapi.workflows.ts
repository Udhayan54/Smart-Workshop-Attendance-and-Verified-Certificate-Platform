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

export const workflowPaths: Record<string, Record<string, unknown>> = {
  // 6. Registrations & QR Tickets
  '/registrations': {
    post: {
      tags: ['Registrations & QR Tickets'],
      summary: 'Register student for published workshop',
      description: 'Atomically reserves a seat (prevents overbooking under concurrency). Generates unique registrationRef and QR ticketToken. Required Role: Student. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['workshopId'],
              properties: {
                workshopId: { type: 'string', example: '67...' },
                certificateConsent: { type: 'boolean', default: false },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Registration confirmed' },
        '400': errResp('Workshop closed or not published', 'WORKSHOP_NOT_PUBLISHED', 'Workshop is not open for registration'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '409': errResp('Duplicate registration or workshop full', 'WORKSHOP_FULL', 'Workshop is full; no seats available'),
      },
    },
    get: {
      tags: ['Registrations & QR Tickets'],
      summary: 'List registrations (roster)',
      description: 'Admin sees all; Coordinator sees assigned workshops only. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'workshopId', in: 'query', schema: { type: 'string' } },
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['Confirmed', 'Cancelled'] } },
      ],
      responses: {
        '200': { description: 'Registrations retrieved' },
        '400': errResp('Invalid workshopId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/registrations/my': {
    get: {
      tags: ['Registrations & QR Tickets'],
      summary: 'List own registrations',
      description: 'Returns authenticated student registrations. Private onlineMeetingLink is stripped for non-Confirmed (e.g., Cancelled) registrations. Required Role: Student.',
      security: authSecurity,
      responses: {
        '200': { description: 'Student registrations retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
      },
    },
  },
  '/registrations/export': {
    get: {
      tags: ['Registrations & QR Tickets'],
      summary: 'Export registration roster CSV',
      description: 'Exports registrations as CSV. Validates workshopId. Required Role: Administrator, assigned Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'workshopId', in: 'query', schema: { type: 'string' } }],
      responses: {
        '200': { description: 'CSV file download', content: { 'text/csv': {} } },
        '400': errResp('Invalid workshopId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/registrations/{id}/ticket': {
    get: {
      tags: ['Registrations & QR Tickets'],
      summary: 'View QR ticket details',
      description: 'Returns QR data URL and ticket metadata. onlineMeetingLink is empty string when status is Cancelled. Required Role: Owning Student, Administrator, assigned Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Ticket retrieved with QR data URL' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You can only view your own ticket'),
        '404': errResp('Not found', 'REGISTRATION_NOT_FOUND', 'Registration not found'),
      },
    },
  },
  '/registrations/{id}/cancel': {
    post: {
      tags: ['Registrations & QR Tickets'],
      summary: 'Cancel registration (releases seat once)',
      description: 'Cancels a Confirmed registration and decrements reservedCount once. Students must cancel before cancellationCutoffAt. Required Role: Owning Student, Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string', minLength: 3, maxLength: 500, example: 'Schedule conflict' } } },
          },
        },
      },
      responses: {
        '200': { description: 'Registration cancelled and seat released' },
        '400': errResp('Already cancelled or past cutoff', 'ALREADY_CANCELLED', 'Registration is already cancelled'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You can only cancel your own registration'),
      },
    },
  },
  '/registrations/{id}/resend-email': {
    post: {
      tags: ['Registrations & QR Tickets'],
      summary: 'Resend QR ticket email',
      description: 'Retries ticket email delivery (max 3 attempts; blocked if cancelled). Required Role: Owning Student, Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Resend processed' },
        '400': errResp('Cancelled or retry limit reached', 'TICKET_CANCELLED', 'Cannot resend ticket for a cancelled registration'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'Forbidden'),
      },
    },
  },

  // 7. Attendance & Finalization
  '/attendance/check-in': {
    post: {
      tags: ['Attendance'],
      summary: 'QR ticket check-in',
      description: 'Marks student Present via QR ticketToken (TKT-...) or registrationRef (REG-...) inside check-in window. Optional workshopId verifies session belongs to that workshop. Duplicate scan returns 200 with duplicate=true. Enforces session-level Trainer override. Required Role: Administrator, assigned Coordinator, session-authorized Trainer. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['sessionId', 'ticketToken'],
              properties: {
                sessionId: { type: 'string' },
                workshopId: { type: 'string', description: 'Optional workshop ID to cross-check session ownership' },
                ticketToken: { type: 'string', example: 'TKT-... or REG-...' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Duplicate scan ignored (already marked)' },
        '201': { description: 'Attendance marked Present' },
        '400': errResp('Finalized, window closed, or cancelled ticket', 'TICKET_CANCELLED', 'Cancelled registration ticket cannot be checked in'),
        '403': errResp('Not assigned to session', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to this workshop/session'),
      },
    },
  },
  '/attendance/manual': {
    post: {
      tags: ['Attendance'],
      summary: 'Manual attendance marking',
      description: 'Marks Present, Absent, or Excused. Duplicate returns 409. Enforces session-level Trainer override. Required Role: Administrator, assigned Coordinator, session-authorized Trainer. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['sessionId', 'registrationId', 'status'],
              properties: {
                sessionId: { type: 'string' },
                registrationId: { type: 'string' },
                status: { type: 'string', enum: ['Present', 'Absent', 'Excused'] },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Attendance marked' },
        '400': errResp('Session finalized', 'SESSION_FINALIZED', 'Attendance for this session is already finalized'),
        '403': errResp('Not assigned to session', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to this workshop/session'),
        '409': errResp('Duplicate attendance', 'DUPLICATE_ATTENDANCE', 'Attendance already marked. Use the correction endpoint with a reason.'),
      },
    },
  },
  '/attendance/{id}/correct': {
    patch: {
      tags: ['Attendance'],
      summary: 'Correct attendance record (audited)',
      description: 'Updates attendance status with mandatory reason. Recorded in immutable auditLogs. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status', 'reason'],
              properties: {
                status: { type: 'string', enum: ['Present', 'Absent', 'Excused'] },
                reason: { type: 'string', minLength: 3, maxLength: 500, example: 'Verified sign-in sheet' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Attendance corrected' },
        '400': errResp('Missing reason', 'VALIDATION_ERROR', 'Validation failed'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/attendance/sessions/{sessionId}/finalize': {
    post: {
      tags: ['Attendance'],
      summary: 'Finalize session attendance',
      description: 'Marks all unmarked confirmed students Absent and locks session status as Finalized. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'sessionId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Session finalized with autoMarkedAbsentCount' },
        '400': errResp('Already finalized', 'ALREADY_FINALIZED', 'Session is already finalized'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/attendance/sessions/{sessionId}/roster': {
    get: {
      tags: ['Attendance'],
      summary: 'Get session attendance roster',
      description: 'Returns confirmed students and their attendance status for the session. Required Role: Administrator, assigned Coordinator, session-authorized Trainer.',
      security: authSecurity,
      parameters: [{ name: 'sessionId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Roster retrieved' },
        '403': errResp('Not assigned to session', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to this workshop/session'),
      },
    },
  },
  '/attendance/my/{workshopId}': {
    get: {
      tags: ['Attendance'],
      summary: 'Get own attendance and eligibility',
      description: 'Returns student attendance records and eligibility percentage (Excused is NOT counted as Present). Required Role: Student.',
      security: authSecurity,
      parameters: [{ name: 'workshopId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { '200': { description: 'Attendance and eligibility retrieved' } },
    },
  },
  '/attendance/workshops/{workshopId}/eligibility': {
    get: {
      tags: ['Attendance'],
      summary: 'List workshop attendance eligibility',
      description: 'Calculates attendance percentage and eligibility for all confirmed students. Required Role: Administrator, assigned Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'workshopId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Eligibility calculated' },
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },

  // 8. Certificates
  '/certificates/verify/{certificateId}': {
    get: {
      tags: ['Certificates'],
      summary: 'Public certificate verification',
      description: 'Returns Valid, Revoked, or Not found. Never exposes email/phone. Masks participant name unless consentToDisplayName=true. Required Role: Public (Visitor).',
      parameters: [{ name: 'certificateId', in: 'path', required: true, schema: { type: 'string' }, example: 'CERT-2026-1A2B3C4D' }],
      responses: {
        '200': {
          description: 'Verification result',
          content: {
            'application/json': {
              example: { success: true, message: 'Certificate verification status: Valid', data: { status: 'Valid', certificate: { certificateId: 'CERT-2026-1A2B3C4D', participantName: 'A**** S****', workshopTitle: 'Security Workshop', issuedAt: '2026-12-28T10:00:00.000Z' } } },
            },
          },
        },
      },
    },
  },
  '/certificates/my': {
    get: {
      tags: ['Certificates'],
      summary: 'List own certificates',
      description: 'Returns all certificate records for the authenticated student. Required Role: Student.',
      security: authSecurity,
      responses: { '200': { description: 'Certificates retrieved' } },
    },
  },
  '/certificates/workshops/{workshopId}/eligible': {
    get: {
      tags: ['Certificates'],
      summary: 'List eligible students for certificates',
      description: 'Returns confirmed students meeting workshop eligibilityPercentage. Required Role: Administrator, assigned Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'workshopId', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Eligible students retrieved' },
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/certificates/submit-batch': {
    post: {
      tags: ['Certificates'],
      summary: 'Submit eligible batch for Admin approval',
      description: 'Creates PendingApproval certificate records for eligible students. Authorization is checked before workshop completion status. Required Role: Administrator, assigned Coordinator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object', required: ['workshopId'], properties: { workshopId: { type: 'string' } } } } },
      },
      responses: {
        '201': { description: 'Batch submitted for approval' },
        '400': errResp('Workshop not completed or sessions unfinalized', 'WORKSHOP_NOT_COMPLETED', 'Workshop must be marked Completed before certificates can be issued'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/certificates/issue': {
    post: {
      tags: ['Certificates'],
      summary: 'Issue single certificate PDF',
      description: 'Approves and issues a PDF certificate with QR code for an eligible student. Requires Completed workshop and finalized sessions. Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object', required: ['registrationId'], properties: { registrationId: { type: 'string' } } } } },
      },
      responses: {
        '201': { description: 'Certificate created and issued' },
        '200': { description: 'Existing pending certificate approved and issued' },
        '400': errResp('Ineligible or workshop not ready', 'NOT_ELIGIBLE', 'Student is not eligible (50% < 75%)'),
        '403': errResp('Coordinator cannot issue', 'FORBIDDEN', 'You do not have permission to perform this action'),
        '409': errResp('Already issued', 'DUPLICATE_CERTIFICATE', 'Certificate already issued for this registration'),
      },
    },
  },
  '/certificates/issue-batch': {
    post: {
      tags: ['Certificates'],
      summary: 'Batch issue eligible certificates',
      description: 'Issues PDF certificates for all eligible/pending students in a Completed, finalized workshop. Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object', required: ['workshopId'], properties: { workshopId: { type: 'string' } } } } },
      },
      responses: {
        '200': { description: 'Batch issuance completed' },
        '400': errResp('Workshop not completed/finalized', 'WORKSHOP_NOT_COMPLETED', 'Workshop must be marked Completed before certificates can be issued'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/certificates/{id}/retry': {
    post: {
      tags: ['Certificates'],
      summary: 'Retry certificate PDF generation',
      description: 'Regenerates PDF while preserving the exact same certificateId. Blocked if Revoked. Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'PDF generation retried' },
        '400': errResp('Revoked', 'CERTIFICATE_REVOKED', 'Revoked certificates cannot be regenerated'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/certificates/{id}/download': {
    get: {
      tags: ['Certificates'],
      summary: 'Download certificate PDF',
      description: 'Protected PDF download. Blocked if revoked (403 CERTIFICATE_REVOKED). Required Role: Owning Student, Administrator, assigned Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'PDF file download', content: { 'application/pdf': {} } },
        '403': errResp('Forbidden or revoked', 'CERTIFICATE_REVOKED', 'This certificate has been revoked and cannot be downloaded'),
        '404': errResp('Not found', 'CERTIFICATE_NOT_FOUND', 'Certificate not found'),
      },
    },
  },
  '/certificates/{id}/revoke': {
    post: {
      tags: ['Certificates'],
      summary: 'Revoke certificate',
      description: 'Revokes a certificate with mandatory reason (audited and notifies student). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string', minLength: 3, maxLength: 500, example: 'Issued in error' } } } } },
      },
      responses: {
        '200': { description: 'Certificate revoked' },
        '400': errResp('Already revoked', 'ALREADY_REVOKED', 'Certificate is already revoked'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/certificates': {
    get: {
      tags: ['Certificates'],
      summary: 'List certificates',
      description: 'Admin sees all; Coordinator sees assigned workshops only. Validates workshopId. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'workshopId', in: 'query', schema: { type: 'string' } },
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['PendingApproval', 'Issued', 'Failed', 'Revoked'] } },
      ],
      responses: {
        '200': { description: 'Certificates retrieved' },
        '400': errResp('Invalid workshopId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },

  // 9. Dashboard Analytics & Reports
  '/reports/dashboard': {
    get: {
      tags: ['Dashboard & Reports'],
      summary: 'Dashboard analytics summary',
      description: 'Live MongoDB counts. Coordinator workshop/registration/attendance/certificate metrics are scoped to assigned workshops. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      responses: {
        '200': { description: 'Dashboard summary retrieved' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/reports/registrations': {
    get: {
      tags: ['Dashboard & Reports'],
      summary: 'Registration report (JSON or CSV)',
      description: 'Supports ?format=csv, ?workshopId, ?categoryId, ?from, ?to. Enforces Coordinator scoping. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'] } },
        { name: 'workshopId', in: 'query', schema: { type: 'string' } },
        { name: 'categoryId', in: 'query', schema: { type: 'string' } },
        { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
      ],
      responses: {
        '200': { description: 'Report JSON or CSV' },
        '400': errResp('Invalid workshopId/categoryId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/reports/attendance': {
    get: {
      tags: ['Dashboard & Reports'],
      summary: 'Attendance report (JSON or CSV)',
      description: 'Supports ?format=csv, ?workshopId, ?categoryId, ?from, ?to. Enforces Coordinator scoping. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'] } },
        { name: 'workshopId', in: 'query', schema: { type: 'string' } },
        { name: 'categoryId', in: 'query', schema: { type: 'string' } },
        { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
      ],
      responses: {
        '200': { description: 'Report JSON or CSV' },
        '400': errResp('Invalid workshopId/categoryId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },
  '/reports/certificates': {
    get: {
      tags: ['Dashboard & Reports'],
      summary: 'Certificate report (JSON or CSV)',
      description: 'Supports ?format=csv, ?workshopId, ?categoryId, ?from, ?to. Enforces Coordinator scoping. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'] } },
        { name: 'workshopId', in: 'query', schema: { type: 'string' } },
        { name: 'categoryId', in: 'query', schema: { type: 'string' } },
        { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
      ],
      responses: {
        '200': { description: 'Report JSON or CSV' },
        '400': errResp('Invalid workshopId/categoryId', 'INVALID_ID', 'Invalid workshop ID'),
        '403': errResp('Not assigned', 'WORKSHOP_ACCESS_DENIED', 'You are not assigned to manage this workshop'),
      },
    },
  },

  // 10. Contact Messages, Support, Notifications, Content, Settings & Audit Logs
  '/contact': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Submit public contact message (stored in contactMessages)',
      description: 'Public contact form endpoint (rate limited: 15/15m) with honeypot field "website". Saves message with unique MSG- reference to MongoDB before returning 201. Required Role: Public (Visitor).',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'subject', 'message'],
              properties: {
                name: { type: 'string', example: 'Visitor Name' },
                email: { type: 'string', format: 'email', example: 'visitor@example.com' },
                phone: { type: 'string', example: '9876543210' },
                subject: { type: 'string', example: 'Workshop inquiry' },
                message: { type: 'string', minLength: 10, example: 'I would like to know more about the upcoming workshops.' },
                website: { type: 'string', description: 'Honeypot spam field (leave empty)' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Contact message saved with unique reference' },
        '400': errResp('Validation failed', 'VALIDATION_ERROR', 'Validation failed'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many contact messages. Please try again later.'),
      },
    },
  },
  '/admin/contact-messages': {
    get: {
      tags: ['Support Tickets'],
      summary: 'List contact messages (Admin/Coordinator)',
      description: 'Lists submitted contact messages with optional search, status filter (OPEN, IN_PROGRESS, RESOLVED), and pagination. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'] } },
        { name: 'search', in: 'query', schema: { type: 'string' } },
        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
      ],
      responses: {
        '200': { description: 'Contact messages retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/admin/contact-messages/{id}': {
    get: {
      tags: ['Support Tickets'],
      summary: 'Get contact message details (Admin/Coordinator)',
      description: 'Returns a single contact message by MongoDB ID. Required Role: Administrator, Coordinator.',
      security: authSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Contact message retrieved' },
        '400': errResp('Invalid ID', 'INVALID_ID', 'Invalid contact message ID'),
        '404': errResp('Not found', 'CONTACT_MESSAGE_NOT_FOUND', 'Contact message not found'),
      },
    },
    patch: {
      tags: ['Support Tickets'],
      summary: 'Update contact message status (Admin/Coordinator)',
      description: 'Updates status (OPEN, IN_PROGRESS, RESOLVED) and records an audit log entry. Required Role: Administrator, Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status'],
              properties: { status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'] } },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Contact message status updated' },
        '400': errResp('Invalid ID or status', 'VALIDATION_ERROR', 'Validation failed'),
        '404': errResp('Not found', 'CONTACT_MESSAGE_NOT_FOUND', 'Contact message not found'),
      },
    },
  },
  '/support/contact': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Submit public contact form',
      description: 'Public inquiry form (rate limited: 15/15m) with honeypot field "website". Required Role: Public (Visitor).',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'subject', 'message'],
              properties: {
                name: { type: 'string', example: 'Visitor Name' },
                email: { type: 'string', format: 'email', example: 'visitor@example.com' },
                subject: { type: 'string', example: 'Question about workshop' },
                message: { type: 'string', minLength: 10, example: 'Can I attend remotely?' },
                website: { type: 'string', description: 'Honeypot spam field (leave empty)' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Contact inquiry created' },
        '400': errResp('Validation failed', 'VALIDATION_ERROR', 'Validation failed'),
        '429': errResp('Rate limited', 'RATE_LIMITED', 'Too many contact messages. Please try again later.'),
      },
    },
  },
  '/support/tickets': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Create support ticket',
      description: 'Creates an authenticated support ticket. Required Role: Any authenticated role. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['subject', 'message'],
              properties: { subject: { type: 'string' }, message: { type: 'string', minLength: 5 } },
            },
          },
        },
      },
      responses: { '201': { description: 'Ticket created' } },
    },
    get: {
      tags: ['Support Tickets'],
      summary: 'List support tickets',
      description: 'Student/Trainer see only their own tickets; Administrator/Coordinator see all tickets. Required Role: Any authenticated role.',
      security: authSecurity,
      parameters: [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['Open', 'InProgress', 'Resolved', 'Reopened'] } }],
      responses: { '200': { description: 'Tickets retrieved' } },
    },
  },
  '/support/tickets/{id}/reply': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Reply to support ticket',
      description: 'Adds a reply and notifies ticket owner when staff replies. Required Role: Ticket owner, Administrator, Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['message'], properties: { message: { type: 'string' } } } } } },
      responses: {
        '200': { description: 'Reply added' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'Forbidden'),
      },
    },
  },
  '/support/tickets/{id}/assign': {
    patch: {
      tags: ['Support Tickets'],
      summary: 'Assign ticket to staff',
      description: 'Assigns ticket and sets status=InProgress (audited). Required Role: Administrator, Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['assignedTo'], properties: { assignedTo: { type: 'string' } } } } } },
      responses: {
        '200': { description: 'Ticket assigned' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/support/tickets/{id}/resolve': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Resolve ticket',
      description: 'Marks ticket Resolved (audited). Required Role: Ticket owner, Administrator, Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { '200': { description: 'Ticket resolved' } },
    },
  },
  '/support/tickets/{id}/reopen': {
    post: {
      tags: ['Support Tickets'],
      summary: 'Reopen ticket',
      description: 'Marks ticket Reopened (audited). Required Role: Ticket owner, Administrator, Coordinator. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { '200': { description: 'Ticket reopened' } },
    },
  },
  '/support/notifications': {
    get: {
      tags: ['Notifications'],
      summary: 'List own in-app notifications',
      description: 'Returns latest 50 notifications for the authenticated user. Required Role: Any authenticated role.',
      security: authSecurity,
      responses: { '200': { description: 'Notifications retrieved' } },
    },
  },
  '/support/notifications/{id}/read': {
    patch: {
      tags: ['Notifications'],
      summary: 'Mark notification as read',
      description: 'Marks an owned notification as read. Required Role: Notification owner. CSRF required.',
      security: authCsrfSecurity,
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        '200': { description: 'Notification marked read' },
        '404': errResp('Not found', 'NOTIFICATION_NOT_FOUND', 'Notification not found'),
      },
    },
  },
  '/support/content/{key}': {
    get: {
      tags: ['Content & Settings'],
      summary: 'Read published CMS content',
      description: 'Publicly reads published content block by key. Required Role: Public.',
      parameters: [{ name: 'key', in: 'path', required: true, schema: { type: 'string' }, example: 'privacy-policy' }],
      responses: {
        '200': { description: 'Content retrieved' },
        '404': errResp('Not found', 'CONTENT_NOT_FOUND', 'Content not found'),
      },
    },
  },
  '/support/content': {
    put: {
      tags: ['Content & Settings'],
      summary: 'Upsert CMS content block',
      description: 'Creates or updates a CMS content block (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['key', 'title', 'body'],
              properties: {
                key: { type: 'string', example: 'privacy-policy' },
                title: { type: 'string', example: 'Privacy Policy' },
                body: { type: 'string', example: 'Policy content...' },
                isPublished: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Content saved' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/support/settings': {
    get: {
      tags: ['Content & Settings'],
      summary: 'Read global platform settings',
      description: 'Returns default eligibility, cancellation policy, certificate template, and notification settings. Required Role: Administrator.',
      security: authSecurity,
      responses: {
        '200': { description: 'Settings retrieved' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
    patch: {
      tags: ['Content & Settings'],
      summary: 'Update global platform settings',
      description: 'Updates platform settings (audited). Required Role: Administrator. CSRF required.',
      security: authCsrfSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                defaultEligibilityPercentage: { type: 'number', minimum: 1, maximum: 100 },
                cancellationPolicyText: { type: 'string' },
                defaultCancellationHoursBefore: { type: 'number' },
                certificateTemplate: { type: 'object' },
                notificationSettings: { type: 'object' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Settings updated' },
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
  '/support/audit-logs': {
    get: {
      tags: ['Audit Logs'],
      summary: 'List append-only audit logs (read-only)',
      description: 'Searchable read-only access to immutable auditLogs collection. No write/update/delete endpoints exist. Required Role: Administrator.',
      security: authSecurity,
      parameters: [
        { name: 'action', in: 'query', schema: { type: 'string' } },
        { name: 'entityType', in: 'query', schema: { type: 'string' } },
        { name: 'entityId', in: 'query', schema: { type: 'string' } },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 } },
      ],
      responses: {
        '200': { description: 'Audit logs retrieved' },
        '401': errResp('Unauthorized', 'UNAUTHORIZED', 'Authentication required'),
        '403': errResp('Forbidden', 'FORBIDDEN', 'You do not have permission to perform this action'),
      },
    },
  },
};
