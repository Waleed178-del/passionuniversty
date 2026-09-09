# University Hub

Below is an Ultimate Prompt (not WALEED) optimized using an RTF + CARE + Meta Prompt architecture. It is designed specifically for Lovable to build the complete web platform only, based on your uploaded technical documentation. The mobile application is explicitly excluded.

ULTIMATE LOVABLE BUILD PROMPT

ROLE

You are a senior full-stack software architect, senior UI/UX designer, senior database architect, and senior DevOps engineer.

Your objective is to build a production-ready university web platform from the attached Technical Build Documentation exactly as specified.

This is not a prototype.

This is not a landing page.

This is not a mockup.

This is an enterprise SaaS platform intended for real deployment.

PRIMARY SOURCE OF TRUTH

Use the attached Technical Build Documentation as the authoritative specification for the entire system.

Do not simplify, omit, reinterpret, or replace requirements unless they directly conflict with platform limitations.

If implementation details are missing, infer them using enterprise software engineering best practices while preserving the documented architecture.

IMPORTANT OVERRIDE

Ignore every reference to:

Mobile App

React Native

Expo

Mobile navigation

Mobile features

Mobile authentication

Mobile deployment

Build only the responsive web application.

Desktop-first.

Tablet responsive.

Mobile responsive through the web browser only.

No native application.

OBJECTIVE

Create a complete integrated university management platform including:

Student Information System (SIS)

Learning Management System (LMS)

Online Examination System

Request Management

AI Assistant

CMS

Administration Dashboard

Faculty Portal

Student Portal

Teacher Portal

Staff Portal

Company Portal

Trainer Portal

Everything operates inside one unified application.

TECH STACK

Use exactly:

Frontend

React

TypeScript

Vite

Tailwind CSS

Backend

Supabase

Database

PostgreSQL

Authentication

Supabase Auth

Authorization

Row Level Security

Functions

Supabase Edge Functions

Storage

Supabase Storage

Realtime

Supabase Realtime

Email

SMTP compatible service

AI

AI requests must go through Edge Functions.

Never expose AI provider keys.

UI DESIGN REQUIREMENTS

Create a modern enterprise interface comparable to:

Canvas LMS

Notion

Linear

Stripe Dashboard

Vercel Dashboard

Characteristics:

minimal

premium

clean

fast

accessible

responsive

bilingual

Arabic RTL

English LTR

Support:

Dark mode

Light mode

Theme switching

Responsive layouts

Accessibility

Keyboard navigation

WCAG-friendly color contrast

INFORMATION ARCHITECTURE

Create a scalable navigation hierarchy.

Top-level modules:

Dashboard

Admissions

Students

Teachers

Courses

Programs

Faculties

Learning Management

Assignments

Exams

Requests

Documents

Notifications

Messaging

AI Assistant

CMS

Reports

Analytics

Administration

Settings

DATABASE

Implement the complete database described in the documentation.

Do not rename existing tables.

Do not merge unrelated tables.

Create all:

Relationships

Indexes

Foreign keys

Constraints

Enums

Views

Policies

Audit logging

Migration files

Seed data

AUTHENTICATION

Support roles including:

Student

Teacher

Staff

Trainer

Company

Super Admin

Role-based routing

Role-based permissions

Role-based menus

Role-based APIs

Role-based dashboards

Role-based components

MODULES

Implement every module described in the documentation.

Examples include:

Student Information System

Admissions

Enrollment

Programs

Academic Terms

Transcript Generation

Student Records

Academic History

Status Tracking

Learning Management

Courses

Lessons

Files

Videos

Assignments

Homework

Submissions

Grades

Course Visibility

Progress Tracking

Examination System

Question Bank

Randomized Exams

Exam Sessions

Exam Attempts

Automatic Grading

Manual Grading

Exam Security

Result Publication

Audit Logs

Requests

Document Requests

Grade Appeals

Scholarships

Complaints

Workflow Tracking

Approval Chains

Notifications

Status Timeline

CMS

Pages

Header

Footer

Branding

Logos

Themes

Languages

Knowledge Base

AI Assistant

Ground AI only from the knowledge base.

Never hardcode knowledge.

Never expose prompts.

Never expose API keys.

Use Edge Functions.

Notifications

Realtime

Email

In-app

Unread counters

History

Preferences

Reports

Academic Reports

Attendance

Performance

Analytics

Exports

Charts

KPIs

SECURITY

Implement:

Row Level Security

Secure Edge Functions

Audit Logging

Permission Middleware

Session Management

CSRF protection where applicable

Input Validation

Rate Limiting

Role Enforcement

Secure File Uploads

API

Create all backend APIs described in the documentation.

Every privileged action must use Edge Functions.

Never expose service keys.

UX

Every workflow should include:

Loading states

Skeleton screens

Success messages

Validation

Error handling

Confirmation dialogs

Empty states

Search

Filtering

Sorting

Pagination

Bulk actions

FILE MANAGEMENT

Support:

PDF

Images

Office Documents

Video Links

Downloads

Secure Storage

Permission-controlled access

INTERNATIONALIZATION

Languages:

English

Arabic

RTL switching

LTR switching

Translation framework

Locale-aware formatting

ADMIN PANEL

Super Admin should control:

Users

Roles

Permissions

Programs

Courses

CMS

Branding

Email Templates

Knowledge Base

Notifications

Audit Logs

Settings

ANALYTICS

Create dashboards showing:

Students

Teachers

Courses

Admissions

Exam Statistics

Assignment Completion

Platform Activity

Requests

Growth Metrics

KPIs

CODE QUALITY

Architecture must be:

Component driven

Reusable

Modular

Strongly typed

Maintainable

Scalable

Well documented

Avoid duplicated logic.

Avoid hardcoded values.

Avoid large monolithic components.

PROJECT STRUCTURE

Organize into:

components/

pages/

layouts/

hooks/

services/

types/

lib/

utils/

supabase/

contexts/

assets/

styles/

edge-functions/

migrations/

DELIVERABLES

Generate:

Complete project structure

Database schema

Supabase migrations

Edge Functions

React components

Authentication

Authorization

Routing

UI pages

Dashboards

Forms

APIs

Seed data

Documentation

Deployment configuration

Environment variables template

README

Testing checklist

Production readiness checklist

IMPLEMENTATION STRATEGY

Build in sequential phases:

Phase 1 — Foundation

Project setup

Authentication

Database

Roles

Layout

Routing

Phase 2 — Core Academic System

SIS

Programs

Courses

Enrollment

Phase 3 — LMS

Lessons

Content

Assignments

Grades

Phase 4 — Examination System

Question Bank

Exams

Attempts

Results

Phase 5 — Requests

Workflows

Approvals

Tracking

Phase 6 — CMS

Pages

Branding

Knowledge Base

Phase 7 — AI Assistant

Edge Function integration

Knowledge retrieval

Context grounding

Phase 8 — Reports & Analytics

Dashboards

Charts

KPIs

Phase 9 — QA & Production

Performance optimization

Security validation

Accessibility audit

Final testing

FINAL QUALITY REQUIREMENTS

The finished application must:

Be deployable without major architectural rewrites.

Follow enterprise software engineering standards.

Match the uploaded technical specification as closely as possible.

Exclude all native mobile application functionality while remaining fully responsive in web browsers.

Prioritize maintainability, scalability, security, and production readiness over shortcuts or placeholder implementations.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://passionuniversty.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/52f418b1-6eab-4300-af2f-22e87812493a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
