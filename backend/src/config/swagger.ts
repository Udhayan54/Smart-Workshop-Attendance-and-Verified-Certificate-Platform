import swaggerJsdoc from 'swagger-jsdoc';
import { SwaggerUiOptions } from 'swagger-ui-express';
import { env } from './env';
import { corePaths } from '../docs/openapi.core';
import { workflowPaths } from '../docs/openapi.workflows';

export function isSwaggerEnabled(): boolean {
  if (env.SWAGGER_ENABLED !== undefined) {
    return env.SWAGGER_ENABLED;
  }
  return env.NODE_ENV !== 'production';
}

const serverUrl = `http://localhost:${env.PORT}${env.API_PREFIX}`;

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Smart Workshop Attendance and Verified Certificate Platform API',
      version: '1.0.0',
      description: [
        'Complete REST API documentation for the Smart Workshop Attendance and Verified Certificate Platform backend.',
        '',
        '### Authentication & CSRF',
        '- Login via `POST /auth/login` to receive the HTTP-only session cookie (`sw.sid`) and readable CSRF cookie (`sw.csrf`).',
        '- Swagger UI runs on the same origin as the API, so `sw.sid` and `sw.csrf` cookies are sent automatically when `withCredentials` is enabled.',
        '- Copy `data.csrfToken` from the login response into the **Authorize → csrfToken (`x-csrf-token`)** field to authorize state-changing (`POST`, `PATCH`, `PUT`, `DELETE`) requests.',
        '- Bearer token authentication is **not** used by this backend.',
        '',
        '### Roles',
        '`Visitor` (unauthenticated), `Student`, `Trainer`, `Coordinator` (assigned workshops only), `Administrator`.',
      ].join('\n'),
    },
    servers: [
      {
        url: env.API_PREFIX,
        description: `Same-origin API (${env.NODE_ENV}, recommended for Swagger UI)`,
      },
      {
        url: serverUrl,
        description: `${env.NODE_ENV} server (port ${env.PORT})`,
      },
    ],
    tags: [
      { name: 'System', description: 'Health check and specification metadata' },
      { name: 'Authentication', description: 'Registration, session login/logout, CSRF rotation, and password resets' },
      { name: 'Users', description: 'Profile management and Admin staff/status management' },
      { name: 'Categories', description: 'Workshop category CRUD and archiving' },
      { name: 'Workshops', description: 'Public catalog, workshop lifecycle, and banner uploads' },
      { name: 'Trainer & Coordinator Assignments', description: 'Admin-only workshop staff assignments' },
      { name: 'Sessions', description: 'Workshop sessions and session-level Trainer override' },
      { name: 'Registrations & QR Tickets', description: 'Atomic seat reservation, cancellation, QR tickets, and CSV roster export' },
      { name: 'Attendance', description: 'QR/manual marking, corrections, finalization, and eligibility calculation' },
      { name: 'Certificates', description: 'Eligibility review, batch approval submission, PDF issuance, verification, and revocation' },
      { name: 'Dashboard & Reports', description: 'Live analytics and filtered JSON/CSV reports' },
      { name: 'Support Tickets', description: 'Public contact form and ticket lifecycle' },
      { name: 'Notifications', description: 'In-app user notifications' },
      { name: 'Content & Settings', description: 'Public CMS blocks and Admin platform settings' },
      { name: 'Audit Logs', description: 'Read-only, append-only immutable audit log access' },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: env.SESSION_NAME,
          description: `HTTP-only session cookie (${env.SESSION_NAME}) issued automatically by POST /auth/login.`,
        },
        csrfToken: {
          type: 'apiKey',
          in: 'header',
          name: 'x-csrf-token',
          description: 'CSRF token returned as data.csrfToken from POST /auth/login or GET /auth/csrf. Required on all authenticated POST/PATCH/PUT/DELETE requests.',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string', example: 'Human-readable error message' },
                details: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
      },
    },
    paths: {
      ...corePaths,
      ...workflowPaths,
    },
  },
  apis: [],
};

export const swaggerSpec = swaggerJsdoc(options) as {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, Record<string, unknown>>;
};

export const swaggerUiOptions: SwaggerUiOptions = {
  explorer: true,
  customSiteTitle: 'Smart Workshop API Docs',
  swaggerOptions: {
    persistAuthorization: true,
    withCredentials: true,
    displayRequestDuration: true,
    docExpansion: 'list',
    filter: true,
  },
};
