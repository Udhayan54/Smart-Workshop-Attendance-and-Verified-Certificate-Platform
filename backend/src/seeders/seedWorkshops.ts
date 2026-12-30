import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { CategoryModel } from '../modules/categories/category.model';
import { SessionModel } from '../modules/sessions/session.model';
import { IUser, UserModel, UserRole } from '../modules/users/user.model';
import { WorkshopMode, WorkshopModel } from '../modules/workshops/workshop.model';

interface DemoWorkshopSeed {
  title: string;
  slug: string;
  categoryName: string;
  categorySlug: string;
  categoryDescription: string;
  description: string;
  agenda: string[];
  outcomes: string[];
  prerequisites: string[];
  mode: WorkshopMode;
  venue: string;
  onlineMeetingLink: string;
  capacity: number;
  registrationFee: number;
  daysFromNow: number;
  durationDays: number;
  trainerIndex: number;
  coordinatorIndex: number;
}

const DEMO_WORKSHOPS: DemoWorkshopSeed[] = [
  {
    title: 'Full Stack Web Development',
    slug: 'full-stack-web-development',
    categoryName: 'Web Development',
    categorySlug: 'web-development',
    categoryDescription: 'Frontend, backend, APIs, and modern web application development.',
    description: 'Build production-ready full-stack web applications using React, Node.js, Express, and MongoDB with authentication and deployment.',
    agenda: ['Frontend Architecture', 'REST API Design', 'MongoDB Modeling', 'Deployment'],
    outcomes: ['Build end-to-end web apps', 'Secure APIs with cookies and CSRF'],
    prerequisites: ['Basic HTML, CSS, and JavaScript'],
    mode: 'hybrid',
    venue: 'Innovation Hall A',
    onlineMeetingLink: 'https://meet.example.com/fullstack-web-dev',
    capacity: 60,
    registrationFee: 0,
    daysFromNow: 5,
    durationDays: 2,
    trainerIndex: 0,
    coordinatorIndex: 0,
  },
  {
    title: 'Python Programming',
    slug: 'python-programming',
    categoryName: 'Programming',
    categorySlug: 'programming',
    categoryDescription: 'Core programming languages, algorithms, and software craftsmanship.',
    description: 'Master Python fundamentals, data structures, object-oriented programming, file handling, and automation scripting through hands-on labs.',
    agenda: ['Syntax & Data Structures', 'Functions & OOP', 'Automation Scripts'],
    outcomes: ['Write clean Pythonic code', 'Automate everyday workflows'],
    prerequisites: ['No prior programming experience required'],
    mode: 'offline',
    venue: 'Computer Lab 1',
    onlineMeetingLink: '',
    capacity: 50,
    registrationFee: 0,
    daysFromNow: 7,
    durationDays: 2,
    trainerIndex: 1,
    coordinatorIndex: 1,
  },
  {
    title: 'Artificial Intelligence & Machine Learning',
    slug: 'artificial-intelligence-machine-learning',
    categoryName: 'AI & ML',
    categorySlug: 'ai-ml',
    categoryDescription: 'Artificial intelligence, machine learning models, and applied deep learning.',
    description: 'Explore supervised and unsupervised learning, model evaluation, feature engineering, and practical AI pipelines with Python and scikit-learn.',
    agenda: ['ML Foundations', 'Regression & Classification', 'Model Evaluation'],
    outcomes: ['Train and evaluate ML models', 'Deploy simple inference pipelines'],
    prerequisites: ['Basic Python knowledge'],
    mode: 'online',
    venue: '',
    onlineMeetingLink: 'https://meet.example.com/ai-ml-workshop',
    capacity: 80,
    registrationFee: 499,
    daysFromNow: 10,
    durationDays: 2,
    trainerIndex: 0,
    coordinatorIndex: 0,
  },
  {
    title: 'Java Programming',
    slug: 'java-programming',
    categoryName: 'Programming',
    categorySlug: 'programming',
    categoryDescription: 'Core programming languages, algorithms, and software craftsmanship.',
    description: 'Learn core Java, object-oriented design patterns, collections framework, exception handling, and building clean backend services.',
    agenda: ['Java OOP Principles', 'Collections & Streams', 'Exception Handling'],
    outcomes: ['Design modular Java applications', 'Apply OOP best practices'],
    prerequisites: ['Basic programming concepts'],
    mode: 'offline',
    venue: 'Seminar Hall B',
    onlineMeetingLink: '',
    capacity: 45,
    registrationFee: 0,
    daysFromNow: 12,
    durationDays: 2,
    trainerIndex: 1,
    coordinatorIndex: 1,
  },
  {
    title: 'Cybersecurity Fundamentals',
    slug: 'cybersecurity-fundamentals',
    categoryName: 'Cybersecurity',
    categorySlug: 'cybersecurity',
    categoryDescription: 'Application security, threat modeling, OWASP practices, and defense.',
    description: 'Understand OWASP Top 10 risks, authentication security, encryption basics, network defense, and hands-on vulnerability assessment.',
    agenda: ['Security Principles', 'OWASP Top 10', 'Hands-on Defense Lab'],
    outcomes: ['Identify common web vulnerabilities', 'Harden APIs and sessions'],
    prerequisites: ['Basic web and networking familiarity'],
    mode: 'hybrid',
    venue: 'Cyber Defense Lab',
    onlineMeetingLink: 'https://meet.example.com/cybersecurity-fundamentals',
    capacity: 40,
    registrationFee: 299,
    daysFromNow: 14,
    durationDays: 2,
    trainerIndex: 1,
    coordinatorIndex: 0,
  },
  {
    title: 'UI/UX Design',
    slug: 'ui-ux-design',
    categoryName: 'Design',
    categorySlug: 'design',
    categoryDescription: 'User interface design, user research, prototyping, and accessibility.',
    description: 'Create intuitive, accessible digital experiences covering wireframing, design systems, typography, usability testing, and interactive prototypes.',
    agenda: ['User Research', 'Wireframing & Layouts', 'Prototyping & Usability'],
    outcomes: ['Build reusable design systems', 'Conduct effective usability reviews'],
    prerequisites: ['None'],
    mode: 'online',
    venue: '',
    onlineMeetingLink: 'https://meet.example.com/ui-ux-design',
    capacity: 50,
    registrationFee: 0,
    daysFromNow: 16,
    durationDays: 2,
    trainerIndex: 0,
    coordinatorIndex: 1,
  },
  {
    title: 'Cloud Computing with AWS',
    slug: 'cloud-computing-with-aws',
    categoryName: 'Cloud Computing',
    categorySlug: 'cloud-computing',
    categoryDescription: 'Cloud architecture, AWS services, deployment, and DevOps fundamentals.',
    description: 'Deploy scalable cloud workloads on AWS covering IAM, EC2, S3, VPC networking, monitoring, and cost optimization best practices.',
    agenda: ['AWS Core Services', 'Networking & IAM', 'Deployment & Monitoring'],
    outcomes: ['Launch secure cloud infrastructure', 'Manage storage and compute efficiently'],
    prerequisites: ['Basic Linux command line knowledge'],
    mode: 'hybrid',
    venue: 'Cloud Lab 2',
    onlineMeetingLink: 'https://meet.example.com/cloud-aws',
    capacity: 55,
    registrationFee: 599,
    daysFromNow: 19,
    durationDays: 2,
    trainerIndex: 1,
    coordinatorIndex: 0,
  },
  {
    title: 'Data Analytics with Python',
    slug: 'data-analytics-with-python',
    categoryName: 'Data Science',
    categorySlug: 'data-science',
    categoryDescription: 'Data analysis, visualization, statistics, and business insights.',
    description: 'Analyze real-world datasets using Pandas, NumPy, and Matplotlib to clean data, uncover trends, and build compelling visual reports.',
    agenda: ['Data Cleaning with Pandas', 'Exploratory Analysis', 'Visualization'],
    outcomes: ['Transform messy datasets into insights', 'Create clear analytical charts'],
    prerequisites: ['Basic Python familiarity'],
    mode: 'online',
    venue: '',
    onlineMeetingLink: 'https://meet.example.com/data-analytics-python',
    capacity: 60,
    registrationFee: 0,
    daysFromNow: 21,
    durationDays: 2,
    trainerIndex: 0,
    coordinatorIndex: 1,
  },
  {
    title: 'React JS Development',
    slug: 'react-js-development',
    categoryName: 'Web Development',
    categorySlug: 'web-development',
    categoryDescription: 'Frontend, backend, APIs, and modern web application development.',
    description: 'Build fast, maintainable React interfaces using hooks, routing, form validation, API integration, and performance optimization techniques.',
    agenda: ['Components & Hooks', 'Routing & Forms', 'State & API Integration'],
    outcomes: ['Build modular React SPAs', 'Connect securely to REST APIs'],
    prerequisites: ['JavaScript ES6 fundamentals'],
    mode: 'hybrid',
    venue: 'Tech Auditorium A',
    onlineMeetingLink: 'https://meet.example.com/react-js-dev',
    capacity: 65,
    registrationFee: 0,
    daysFromNow: 24,
    durationDays: 2,
    trainerIndex: 0,
    coordinatorIndex: 0,
  },
  {
    title: 'Software Testing Fundamentals',
    slug: 'software-testing-fundamentals',
    categoryName: 'Software Testing',
    categorySlug: 'software-testing',
    categoryDescription: 'Manual testing, automated testing, QA strategy, and API verification.',
    description: 'Learn test planning, unit and integration testing, API testing, bug reporting, and automated regression suites for reliable software delivery.',
    agenda: ['QA Strategy & Test Cases', 'API & Integration Testing', 'Regression Automation'],
    outcomes: ['Design comprehensive test plans', 'Automate backend and UI checks'],
    prerequisites: ['Basic understanding of software development lifecycle'],
    mode: 'offline',
    venue: 'Quality Lab 3',
    onlineMeetingLink: '',
    capacity: 40,
    registrationFee: 0,
    daysFromNow: 27,
    durationDays: 2,
    trainerIndex: 1,
    coordinatorIndex: 1,
  },
];

async function ensureUser(
  name: string,
  email: string,
  role: UserRole,
  passwordHash: string
): Promise<IUser> {
  const existing = await UserModel.findOne({ email });
  if (existing) return existing;
  return UserModel.create({
    name,
    email,
    passwordHash,
    role,
    institution: 'Smart Tech Institute',
    department: role === 'Trainer' ? 'Engineering' : role === 'Coordinator' ? 'Operations' : 'Administration',
    status: 'active',
  });
}

async function seedWorkshops(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('seedWorkshops is a development-only command and cannot run in production');
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';
  await connectDatabase();

  const passwordHash = await bcrypt.hash(demoPassword, 12);

  // Ensure Admin exists (never overwrite existing Admin)
  let admin: IUser | null = await UserModel.findOne({ role: 'Administrator', status: 'active' });
  if (!admin) {
    const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@smartworkshop.local').trim().toLowerCase();
    const adminHash = process.env.SEED_ADMIN_PASSWORD
      ? await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
      : passwordHash;
    admin = await ensureUser(
      process.env.SEED_ADMIN_NAME?.trim() || 'Platform Administrator',
      adminEmail,
      'Administrator',
      adminHash
    );
  }
  const adminUser: IUser = admin;

  // Ensure at least 2 active Trainers and 2 active Coordinators
  const trainers: IUser[] = await UserModel.find({ role: 'Trainer', status: 'active' }).sort({ createdAt: 1 }).limit(2);
  if (trainers.length < 1) {
    trainers.push(await ensureUser('Maya Trainer', 'trainer@smartworkshop.local', 'Trainer', passwordHash));
  }
  if (trainers.length < 2) {
    trainers.push(await ensureUser('Arjun Trainer', 'trainer2@smartworkshop.local', 'Trainer', passwordHash));
  }

  const coordinators: IUser[] = await UserModel.find({ role: 'Coordinator', status: 'active' }).sort({ createdAt: 1 }).limit(2);
  if (coordinators.length < 1) {
    coordinators.push(await ensureUser('Ravi Coordinator', 'coordinator@smartworkshop.local', 'Coordinator', passwordHash));
  }
  if (coordinators.length < 2) {
    coordinators.push(await ensureUser('Neha Coordinator', 'coordinator2@smartworkshop.local', 'Coordinator', passwordHash));
  }

  // Ensure required categories
  const categoryMap = new Map<string, Types.ObjectId>();
  for (const item of DEMO_WORKSHOPS) {
    if (categoryMap.has(item.categorySlug)) continue;
    let cat = await CategoryModel.findOne({ slug: item.categorySlug });
    if (!cat) {
      cat = await CategoryModel.create({
        name: item.categoryName,
        slug: item.categorySlug,
        description: item.categoryDescription,
        isActive: true,
      });
    } else if (!cat.isActive) {
      cat.isActive = true;
      await cat.save();
    }
    categoryMap.set(item.categorySlug, cat._id);
  }

  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  let createdCount = 0;
  let publishedCount = 0;
  let skippedCount = 0;

  for (const item of DEMO_WORKSHOPS) {
    const existing = await WorkshopModel.findOne({ slug: item.slug });
    if (existing) {
      skippedCount += 1;
      continue;
    }

    const trainer = trainers[item.trainerIndex % trainers.length];
    const coordinator = coordinators[item.coordinatorIndex % coordinators.length];
    const categoryId = categoryMap.get(item.categorySlug)!;

    const startDay = new Date(now.getTime() + item.daysFromNow * dayMs);
    startDay.setUTCHours(4, 30, 0, 0); // 10:00 AM IST

    const regOpenAt = new Date(now.getTime() - 2 * dayMs);
    const regCloseAt = new Date(startDay.getTime() - 1 * dayMs);
    const cancelCutoffAt = new Date(startDay.getTime() - 2 * dayMs);

    // 1. Create Draft workshop using existing schema rules
    const workshop = await WorkshopModel.create({
      categoryId,
      title: item.title,
      slug: item.slug,
      description: item.description,
      agenda: item.agenda,
      outcomes: item.outcomes,
      prerequisites: item.prerequisites,
      trainerIds: [trainer._id],
      coordinatorIds: [coordinator._id],
      mode: item.mode,
      venue: item.venue,
      onlineMeetingLink: item.onlineMeetingLink,
      timezone: 'Asia/Kolkata',
      capacity: item.capacity,
      reservedCount: 0,
      registrationFee: item.registrationFee,
      registrationOpenAt: regOpenAt,
      registrationCloseAt: regCloseAt,
      cancellationCutoffAt: cancelCutoffAt,
      eligibilityPercentage: 75,
      status: 'Draft',
      createdBy: adminUser._id,
    });
    createdCount += 1;

    // 2. Create upcoming sessions (required before publishing)
    for (let d = 0; d < item.durationDays; d++) {
      const sStart = new Date(startDay.getTime() + d * dayMs);
      const sEnd = new Date(sStart.getTime() + 2 * 60 * 60 * 1000);
      await SessionModel.create({
        workshopId: workshop._id,
        title: `${item.title} — Day ${d + 1}`,
        description: `Session ${d + 1} covering ${item.agenda[d] ?? 'hands-on lab exercises'}.`,
        trainerId: trainer._id,
        startTime: sStart,
        endTime: sEnd,
        checkInOpenAt: new Date(sStart.getTime() - 30 * 60_000),
        checkInCloseAt: new Date(sEnd.getTime() + 15 * 60_000),
        status: 'Scheduled',
      });
    }

    // 3. Publish using the exact publishing workflow rules (venue + >=1 session)
    if ((workshop.mode === 'offline' || workshop.mode === 'hybrid') && !workshop.venue) {
      throw new Error(`Cannot publish "${workshop.title}": venue is required for ${workshop.mode} mode`);
    }
    const sessionCount = await SessionModel.countDocuments({
      workshopId: workshop._id,
      status: { $ne: 'Cancelled' },
    });
    if (sessionCount < 1) {
      throw new Error(`Cannot publish "${workshop.title}": at least one session is required`);
    }

    workshop.status = 'Published';
    workshop.publishedAt = new Date();
    await workshop.save();
    publishedCount += 1;
  }

  logger.info(
    { createdCount, publishedCount, skippedCount, totalCatalog: DEMO_WORKSHOPS.length },
    'Demo workshops seed completed (idempotent)'
  );
  await disconnectDatabase();
}

seedWorkshops().catch((err) => {
  logger.fatal({ err }, 'Workshop seed script failed');
  process.exit(1);
});
