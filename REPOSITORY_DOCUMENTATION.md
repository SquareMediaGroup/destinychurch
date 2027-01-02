# Destiny Church Tees Valley — Complete Repository Documentation

**Version:** 1.0.19  
**Last Updated:** November 7, 2026  
**Repository:** Square Media Group — destinychurch  

This document provides a comprehensive explanation of every major component, line of code purpose, architecture decisions, and how the system works from end-to-end.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Architecture & Philosophy](#architecture--philosophy)
3. [Technology Stack](#technology-stack)
4. [Directory Structure](#directory-structure)
5. [Database Schema](#database-schema)
6. [Core Application Layers](#core-application-layers)
7. [Routing & Pages](#routing--pages)
8. [Components](#components)
9. [API Routes & Server Actions](#api-routes--server-actions)
10. [Content Blocks](#content-blocks)
11. [Libraries & Utilities](#libraries--utilities)
12. [Authentication & Authorization](#authentication--authorization)
13. [Configuration](#configuration)
14. [Deployment & Performance](#deployment--performance)

---

## Project Overview

### What It Is

Destiny Church Tees Valley is a **full-stack church website platform** built by Square Media Group. It serves as the digital presence for a multi-cultural church in Stockton-on-Tees, UK, and handles:

- **Public Pages:** About, beliefs, events, contact, giving, venue hire
- **Ministry Pages:** Kids, youth, young adults, missions, connect groups
- **Media:** Sermon archive with 50+ videos, series/speaker filtering, AI-powered search
- **Member Engagement:** Prayer requests, volunteer signup, venue enquiries, connection forms
- **Admin Dashboard:** Protected area for staff to manage sermons, pages, redirects, banners, HR, jobs, training
- **Infrastructure:** Email, analytics, webhooks, caching, rate limiting

### Key Visitors

- **Church members:** Watch sermons, find events, volunteer, connect groups, training
- **First-time visitors:** Plan a visit, explore beliefs, understand what to expect
- **HR/Admin staff:** Manage jobs, staff directory, leave requests, documents
- **Job applicants:** Browse positions, submit applications
- **Training participants:** Access course materials and learning paths

### Non-Goals

- Real-time chat or messaging
- Video hosting (uses YouTube)
- Full ecommerce (giving is simplified)
- Social network features

---

## Architecture & Philosophy

### Key Design Principles

1. **Server-Driven:** Use server-side rendering and server actions wherever possible; minimize client-side complexity
2. **Security First:** Row-level security (RLS) on all sensitive data; rate limiting on public APIs; Supabase service role for backend operations
3. **Edge Caching:** Long TTLs on static assets; revalidate on-demand for dynamic content
4. **Mobile First:** Responsive Tailwind CSS; tested on real devices
5. **Accessibility:** Semantic HTML, ARIA labels, keyboard navigation
6. **AI-Ready:** Structured data for future AI features (smart search, content generation)
7. **No Vendor Lock-In:** Open-source stack (Next.js, React, Tailwind, Supabase PostgreSQL)

### Data Flow

```
User (Browser/Phone)
  ↓
Next.js App Router (Server/Client)
  ↓
API Routes (Node.js Serverless)
  ↓
Supabase PostgreSQL
  ↓
Responses: JSON, Server-Side HTML, Redirects, Cached Assets
```

### Authentication Layers

- **Public Pages:** No auth required; cached at edge
- **Member Features:** Supabase Auth (email/password); tokens in secure cookies
- **Admin Dashboard:** Supabase Auth required, **plus two-factor sign-in** (a code from an authenticator app; the session must be `aal2`) for every account with an admin role; additional role checks via proxy. See [Two-factor sign-in](#two-factor-sign-in-admins)
- **API Endpoints:** Service role key (server-to-database); user tokens (client-to-server)

---

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Framework** | Next.js 16 (App Router) | Full-stack React with server-side rendering |
| **Language** | TypeScript | Type-safe code |
| **Styling** | Tailwind CSS v4 | Utility-first CSS framework |
| **Frontend** | React 19 | Component library and state management |
| **Database** | Supabase (PostgreSQL) | Relational database with RLS and real-time |
| **Auth** | Supabase Auth | User sessions and JWT tokens |
| **Email** | Resend | Transactional email (password resets, confirmations) |
| **Storage** | Supabase Storage | File uploads (HR documents, media, images) |
| **Video** | YouTube API v3 | Sermon hosting and metadata |
| **Podcasts** | Buzzsprout | Podcast RSS and metadata |
| **AI** | OpenAI (`gpt-4.1-mini`) through Vercel AI Gateway | Smart Search tool-calling chat (products, weather, directions, web search, page extraction) |
| **Web Search** | Tavily (`search` + `extract` APIs) | Smart Search's `search_web`/`extract_page` tools — live facts, page content |
| **Payments** | Stripe (Payment Element + Express Checkout) | `/shop` checkout — cards, Apple Pay, Google Pay, Link |
| **Analytics** | Vercel Analytics + SpeedInsights | Performance and visitor tracking |
| **Deployment** | Vercel | Edge functions, serverless, CDN |
| **Testing** | Playwright | E2E browser testing |
| **Media Processing** | Sharp | Uploaded images (posts, shop products, shop hero) resized/converted to WebP server-side |
| **Search** | fuse.js | Client-side fuzzy search (e.g. admin command palette) |
| **Icons** | Material Symbols | Icon sets (synced via `scripts/sync-icon-names.mjs`) |
| **Rich Text** | TipTap (Prosemirror) | Sermon markdown, content editing |
| **State** | Zustand | Global client state (minimal usage) |
| **Motion** | Motion | Animation library |
| **QR Codes** | qrcode.react | QR code generation |

---

## Directory Structure

```
destinychurch/
├── app/                           # Next.js App Router routes
│   ├── layout.tsx                 # Root layout (header, footer, providers)
│   ├── page.tsx                   # Home page
│   ├── globals.css                # Tailwind + custom CSS
│   ├── robots.ts                  # robots.txt generation
│   │                               # NOTE: there is no `(public-pages)` route group — every
│   │                               # page below is a flat top-level folder directly under app/
│   ├── about/                     # About page
│   ├── accessibility/             # Reduced-motion / glass-FX preferences (client component)
│   ├── administration/            # Stale-bookmark redirect → /admin
│   ├── auth/                      # callback/ + confirm/ — Supabase OAuth & email-OTP handlers
│   ├── baptism/                   # Baptism sign-up
│   ├── beliefs/                   # Beliefs page
│   ├── bible-course/              # The Bible Course (Bible Society) info page
│   ├── cap-money/                 # CAP Money Course (Christians Against Poverty) info page
│   ├── child-dedication/          # Child dedication request
│   ├── connect/                   # Connect groups page
│   ├── data-gdpr/                 # Data & GDPR policy
│   ├── dckids/                    # Destiny Kids Camp 2026 campaign page
│   ├── twelvetwo/                 # Destiny 12:2 recovery course info page
│   ├── give/                      # Giving/donations page
│   ├── help/                      # Help centre / FAQ
│   ├── kids/                      # Kids ministry
│   ├── links/                     # "Next Steps" link-in-bio style page
│   ├── login/                     # Staff sign-in
│   ├── youth/                     # Youth ministry
│   ├── young-adults/              # Young adults ministry
│   ├── missions/                  # Missions & outreach
│   ├── privacy/                   # Privacy policy
│   ├── governance/               # Charity & company registration / transparency page
│   ├── safeguarding/              # Safeguarding policy
│   ├── serve/                     # Volunteer opportunities (overview)
│   ├── sermons/                   # Sermon archive (+ [id] detail)
│   ├── terms/                     # Terms of use
│   ├── training/                  # /training resource library (category → subgroup → post)
│   ├── contact/                   # Contact form
│   ├── design-request/            # [token]/ requester tracker (public, share-token-scoped); the request form itself lives at /portal/design/request
│   ├── visit/                     # Plan a visit
│   ├── new-here/                  # First-time visitor guide
│   ├── hire/                      # Venue hire enquiries
│   ├── connect-card/              # Prayer requests & connections
│   ├── alpha/                     # Alpha course info
│   ├── volunteer/                 # Volunteer sign-up form
│   ├── whats-on/                  # Events listing + per-event pages ([slug])
│   ├── [slug]/                    # Dynamic catchall page (posts table)
│   ├── admin/                     # Protected admin dashboard
│   │   ├── forgot-password/       # Password recovery request
│   │   ├── reset-password/        # Password reset form
│   │   ├── layout.tsx             # Admin layout (sidebar)
│   │   ├── page.tsx               # Admin home (dashboard)
│   │   ├── banner/                # Manage site banners
│   │   ├── popup/                 # Manage pop-ups
│   │   ├── redirects/             # Manage URL redirects
│   │   ├── cache/                 # Cache invalidation tools
│   │   ├── posts/                 # Standalone content pages
│   │   ├── training/              # Training/courses management
│   │   ├── alpha/                 # Manage Alpha course events
│   │   ├── bible-course/          # Manage The Bible Course events
│   │   ├── cap-money/             # Manage CAP Money Course events
│   │   ├── recovery/              # Manage Recovery course events
│   │   ├── featured-course/       # Choose the What's On featured course
│   │   ├── store/                 # Shop admin (products, orders, hero)
│   │   ├── hr/                    # HR admin (staff, leave, jobs, docs, reviews, checklists) — hr_admin
│   │   └── onboarding/            # Super-admin preview of each role's onboarding (videos and sandbox)
│   ├── portal/                    # Staff self-service — dashboard, profile, team, reviews, leave, documents (linked hr_staff)
│   │   ├── layout.tsx             # Portal shell (separate auth boundary from /admin)
│   │   ├── page.tsx               # Profile + leave balance overview
│   │   ├── leave/page.tsx         # Request/withdraw own leave
│   │   ├── documents/page.tsx     # Download own + org-wide documents
│   │   └── design/page.tsx        # Own design requests (matched by staff link and by email)
│   ├── jobs/                      # Job listing & application
│   │   ├── page.tsx               # Job list
│   │   ├── [slug]/page.tsx        # Job detail
│   │   ├── ApplyForm.tsx          # Job application form
│   │   └── actions.ts             # Server actions for applying
│   ├── api/                       # API routes (serverless functions) — no `public/` subfolder
│   │   ├── admin/                 # Admin API endpoints (gated by middleware.ts)
│   │   │   ├── logout/            # End admin session
│   │   │   ├── redirects/         # CRUD redirects
│   │   │   ├── popup/             # CRUD pop-ups
│   │   │   ├── revalidate/        # ISR cache invalidation
│   │   │   ├── onboarding/        # Per-admin onboarding progress
│   │   │   ├── posts/, training/, alpha-events/, featured-course/, hr/, store/, shop-hero/
│   │   │   │                      #   hr/ includes checklists/ + checklist-templates/
│   │   │   └── ...
│   │   ├── portal/                # Staff self-service API — me/, reviews/, checklists/, team/, leave/, documents/, design/ (linked hr_staff)
│   │   ├── auth/mfa/              # Two-factor sign-in: enroll/, verify/, recover/ (signed-in admin, before aal2)
│   │   ├── design-request/        # Public, share-token-scoped: [token]/ + deliverable downloads/confirm
│   │   ├── cron/                  # Vercel Cron — hr-review-reminders/, design-deliverables-purge/, … (Bearer CRON_SECRET)
│   │   ├── chat/                  # POST /api/chat — Smart Search tool-calling chat
│   │   ├── youtube/                # videos/, thumbnail/[id]/, status/, live/
│   │   ├── alpha-events/             # Public Alpha listing (nav / Alpha page)
│   │   ├── store/                 # checkout/, checkout/bypass/ (public storefront)
│   │   ├── training/               # unlock/, posts/[id]/timer/
│   │   ├── health/                 # route.ts (public: database + Smart Search state for the status page), smart-search/ health check
│   │   └── webhooks/               # stripe/ only — no GitHub/Vercel webhook route
│   ├── [slug]/                    # Dynamic catchall (posts table)
│
├── components/                    # React components (shared across pages)
│   ├── ChurchHeader.tsx           # Site header with nav
│   ├── ChurchFooter.tsx           # Site footer
│   ├── FooterLinkGroup.tsx        # Footer link column (accordion on mobile)
│   ├── MapsLink.tsx               # Address link that opens the device's map app
│   ├── Providers.tsx              # Client context providers
│   ├── CookieBanner.tsx           # GDPR cookie consent
│   ├── AnalyticsGate.tsx          # Conditional analytics loading
│   ├── SiteBanner.tsx             # Announcement banner (from DB); hidden on legal pages (lib/legalPages.ts)
│   ├── SitePopup.tsx              # Modal pop-up (from DB)
│   ├── FloatingSmartSearch.tsx    # The floating AI Smart Search widget
│   ├── smartSearch/               # Smart Search result cards (products, weather, maps, web)
│   ├── LiveBanner.tsx             # "WE ARE LIVE" banner bar
│   ├── GlassBloomTracker.tsx      # Glass-effect performance tracking
│   ├── PerformanceGate.tsx / BannerSpacer.tsx  # Layout/perf gating helpers
│   ├── admin/                     # Admin-specific components
│   │   ├── AdminSidebar.tsx       # Admin nav menu (desktop sidebar + mobile top bar)
│   │   ├── AdminTabBar.tsx        # Mobile bottom tab bar (glass, scrolling, group sheets)
│   │   ├── AdminHeader.tsx        # Admin shell header (breadcrumb + "View live site")
│   │   ├── RichTextEditor.tsx     # Shared TipTap editor — posts, training posts, HR jobs, shop products
│   │   ├── training/              # Course management UI (uses RichTextEditor)
│   │   ├── hr/                    # HR management UI (unlinked, in progress)
│   │   ├── posts/                 # Content editor (uses RichTextEditor)
│   │   └── ...
│   ├── shop/                      # Storefront components (ProductCard, ShopProductGrid, ShopHero, cart, checkout)
│   ├── connect-card/              # Prayer form components
│   ├── kids/                      # Kids ministry components
│   ├── home/                      # Home page components
│   ├── visit/                     # Visit page components
│   ├── serve/                     # Volunteer components
│   ├── new-here/                  # Onboarding components
│   ├── alpha/                     # Alpha course components
│   ├── AnimateIn.tsx              # Scroll-triggered animations
│   ├── ChurchSuiteEmbed.tsx       # ChurchSuite integration (events)
│   ├── ui/EmbedLoadingOverlay.tsx # Spinner + escalating copy over a loading iframe
│   └── ...
│
├── lib/                           # Utility functions and helpers
│   ├── supabase.ts                # Supabase admin client (server-only)
│   ├── supabase-browser.ts        # Supabase client (browser)
│   ├── podcast.ts                 # Buzzsprout RSS feed (sermon audio)
│   ├── sermonPairing.ts           # Pairs videos with podcast episodes — the featured card + every confident archive match
│   ├── sermonTitle.ts             # Parses "Title | Speaker | Destiny Church LIVE" YouTube titles
│   ├── sermonSearch.ts            # Shared Fuse.js sermon search — the /sermons box + find_sermons
│   ├── buzzsprout.server.ts       # Publishes sermon audio to Buzzsprout (admin upload flow)
│   ├── youtube.ts                 # YouTube API client
│   ├── smartSearch.ts             # AI search logic (parseAnswer, fallbacks)
│   ├── smartSearch/tools.ts       # Smart Search tool-calling tools (products, sermons, events, weather, maps, web)
│   ├── embedLoading.ts            # Stage timings for the embed loading overlay
│   ├── pageContent.ts             # Dynamic page editing
│   ├── posts.ts                   # Post types + hero styles (postTemplates.ts: starter layouts; postPreview.server.ts: signed draft previews)
│   ├── training.ts                # Training courses
│   ├── jobs.ts / jobs.server.ts   # Job listing & applications
│   ├── hr.ts                      # HR staff operations, types, leave/review label maps
│   ├── hrEmail.ts                 # HR notification emails (leave request/decision, review digest) via Resend
│   ├── staffPortalAuth.ts         # /portal + /api/portal auth boundary (linked hr_staff row, not admin_roles)
│   ├── twoFactor.ts / twoFactor.server.ts / backupCodes.ts  # Admin two-factor sign-in: aal2 check (middleware), backup codes, resets
│   ├── adminEmailChange.ts / adminEmailChange.server.ts # An admin changing their own sign-in email: rules (unit-tested) and the real calls
│   ├── portalStatus.ts            # PORTAL_OPEN switch — the portal is closed, "Coming Summer 2027"; lists every place that reads it
│   ├── designTickets.ts           # Design queue vocabulary + the canTransition state machine (client-safe)
│   ├── designTickets.server.ts    # applyTransition (the only writer of status), requester identity, requesterView
│   ├── designEmail.ts             # Design ticket notifications via Resend
│   ├── emailCard.ts               # The shared transactional email card (HR + design)
│   ├── playbook.server.ts         # Playbook DAM client — boards, two-step upload, signed display URLs
│   ├── shop.ts / shop.server.ts   # Shop types, price helpers, published-product fetchers
│   ├── stripe.ts                  # Stripe client singleton
│   ├── cart-store.ts              # Zustand basket store (localStorage-persisted)
│   ├── checkout.server.ts         # Shared order/pricing logic (checkout, webhook, test bypass)
│   ├── courses.ts                 # Alpha/Recovery/Bible Course/CAP course definitions
│   ├── courseEvents.ts            # alpha_events type registry — banner surfaces + admin pages
│   ├── cn.ts                      # className joiner (no Tailwind conflict resolution)
│   ├── openaiClient.ts            # Shared AI client (Vercel AI Gateway, or OpenAI direct) + aiModel()
│   ├── siteKnowledge.ts           # AI search knowledge base
│   ├── team.ts                    # pastors and team: single source for /about, the AI prompt and person cards
│   ├── ministries.ts              # ministry / serve / next-step / mission data for info cards
│   ├── giving.ts                  # bank + text-to-give defaults, shared by /give and the giving card
│   ├── churchCards.ts             # pure card helpers (summaries, absolute URLs, tool result to card)
│   ├── churchCards.server.ts      # cards needing the DB or live lookups (giving, live, courses, jobs)
│   ├── serviceStatus.ts           # Smart Search health / kill-switch state (service_status table)
│   ├── smartSearchAlertEmail.ts   # Resend email on Smart Search down/recovered transitions
│   ├── rateLimit.ts               # Rate limiting
│   ├── loginRateLimit.ts          # Login attempt limiting
│   ├── podcast.ts                 # Podcast metadata
│   ├── accessRequestEmail.ts      # Email templates
│   ├── passwordResetEmail.ts      # Email templates
│   ├── staffLogins.ts             # Create/link/delete a staff record's mandatory backend login (new login or an existing admin's)
│   ├── sermonPlayerContext.tsx    # Sermon player state
│   ├── sermonSearchContext.tsx    # Sermon search state
│   ├── cookieConsent.tsx          # Cookie preferences
│   ├── alphaSession.ts            # Alpha course sessions
│   ├── trainingAccess.ts          # Training permissions
│   ├── ai/                        # Only media-types.ts remains — the AI page-generation
│   │   └── media-types.ts         # feature (llm-client, code-generator, code-validator,
│   │                               # git-automation, page-audit-email) was removed in 7aa899d
│   │                               # alongside the old "Destiny AI" page. Every AI
│   │                               # feature now goes through lib/openaiClient.ts
│   ├── reserved-slugs.ts          # Protected URL paths
│   └── ...
│
├── supabase/                      # Supabase configuration
│   └── migrations/                # Database schema migrations (124 files) — selected highlights:
│       ├── 001_redirects.sql      # URL redirect table
│       ├── 002_hidden_videos.sql  # Hidden sermon videos (feature since removed)
│       ├── 003_content.sql        # Site banner & page content
│       ├── 004_banner_type.sql    # Banner types (sitewide, alpha, etc.)
│       ├── 006_hire_enquiries.sql # Venue hire form submissions
│       ├── 007_alpha_events.sql   # Alpha course events
│       ├── 008_alpha_events_online.sql # Online/hybrid Alpha support
│       ├── 009_alpha_events_frequency.sql # Event recurrence
│       ├── 010_alpha_events_recovery_type.sql # Recovery program
│       ├── 20260329175837_add_subject_to_contact_messages.sql # Contact form subject field
│       ├── 20260502_create_site_popup.sql # Modal pop-ups
│       ├── 20260507_create_builder_media_bucket.sql # AI page builder media (builder since removed)
│       ├── 20260514_studio_v2_schema.sql # Page builder schema (removed by 20260711_06_remove_page_builder.sql)
│       ├── 20260531_hr.sql        # HR staff, leave, reviews, documents
│       ├── 20260606_jobs.sql      # Job listings & applications
│       ├── 20260608_service_status.sql # Feature flags
│       ├── 20260614_staff_logins.sql # Staff login audit trail
│       ├── 20260616_training.sql, 20260616_0{2,3,4}_*.sql # Training categories/subgroups/folders/posts
│       ├── 20260618_posts.sql     # Standalone posts (`/[slug]` catch-all)
│       ├── 20260708_shop.sql      # Shop: products, variants, orders, items
│       ├── 20260708_shop_product_fit.sql # products.fit (male/female/unisex/kids)
│       ├── 20260710_shop_hero.sql # Editable auto-rotating /shop hero slides
│       ├── 20261020_01_shop_free_item_limit.sql # Free items: one per customer (shop_free_item_claims)
│       ├── 20260711_02..07_*.sql  # RLS/security-advisor fixes; shop product_type; page builder + sermon hiding removed
│       ├── 20260711_rls_harden_base_tables.sql # RLS hardening pass across base tables
│       ├── 20260712_alpha_events_bible_course_type.sql # The Bible Course
│       ├── 20260712_02_featured_course.sql # Featured course (What's On)
│       ├── 20260728_featured_event.sql   # Featured ChurchSuite event + its popup
│       ├── 20260807_alpha_events_cap_type.sql # CAP Money Course
│       ├── 20260821_admin_onboarding.sql # Per-admin onboarding progress (admin_onboarding)
│       ├── 20260822_hr_admin_role.sql  # `hr_admin` access level on admin_roles
│       ├── 20260824_hr_review_reminders.sql # hr_reviews.reminder_sent_at for the daily digest
│       ├── 20260825_hr_checklists.sql  # Onboarding/offboarding checklists (hr_checklist_* tables)
│       ├── 20260826_audit_log.sql       # Admin audit log + weekly AI reports (audit_log, audit_reports)
│       ├── 20260827_engagement_events.sql # Click analytics table + rollup/anonymise RPCs (storage layer)
│       ├── 20260828_ip_reputation.sql   # VPN/Tor/datacenter/Private-Relay tags on engagement_events
│       ├── 20260828_02_ip_reputation_advisor_fixes.sql # Advisor cleanup: revoke anon/authenticated
│       │                                  # EXECUTE on the three engagement RPCs (see §24b), add
│       │                                  # search_path to the ip_category trigger, relocate btree_gist
│       ├── 20260902_remove_media_boards.sql # Drops the media_boards/media_photos tables (Media Boards feature removed)
│       ├── 20260912_01_sermon_admin_role.sql # `sermon_admin` access level on admin_roles (/admin/sermons)
│       ├── 20260912_02_speaker_overrides.sql # speaker_overrides table — AI/human speaker corrections for the sermon archive
│       ├── 20260920_01_sermon_series.sql  # sermon_series table — playlist ids curated as sermon series
│       ├── 20260926_01_destiny_one.sql    # Destiny One messaging (d1_* tables, safeguarding triggers,
│       │                                  # Realtime policy) + admin_roles.safeguarding_admin — see §29
│       ├── 20260928_04_destiny_one_role_tags.sql # Destiny One part 8: roles become admin / cg_leader /
│       │                                  # senior_leader (different chat tag; see 20261223_02 for what each manages)
│       ├── 20261223_02_destiny_one_cg_leader_scope.sql # CG Leaders manage only groups they are an admin of
│       ├── 20260927_04_destiny_one_invite_members.sql # Destiny One part 5: staff invites create the
│       │                                   # member up front (groups before sign-in); d1_sign_in_status
│       ├── 20261004_01_destiny_one_message_encryption.sql # Destiny One part 10: message text
│       │                                   # encrypted at rest; blind search index (d1_message_terms)
│       ├── 20261004_02_destiny_one_message_encryption_required.sql # part 10b: refuse plaintext
│       ├── 20261006_01_destiny_one_message_edits.sql # part 11 (v0.8): edit your own message for 15
│       │                                   # minutes; old text kept in d1_message_edits for review
│       ├── 20261006_02_destiny_one_mentions.sql # part 12 (v0.8): @mentions (d1_messages.mentions,
│       │                                   # d1_valid_mentions; d1_post_message gains p_mentions)
│       ├── 20261006_03_destiny_one_pins.sql # part 13 (v0.8): pinned messages (d1_pins, up to 3)
│       ├── 20261006_04_destiny_one_read_receipts.sql # part 14 (v0.8): "Seen by" (d1_members.read_receipts,
│       │                                   # d1_read_receipts)
│       ├── 20261006_05_destiny_one_link_previews.sql # part 15 (v0.8): sealed link previews
│       ├── 20261006_06_destiny_one_forwarding.sql # part 16 (v0.8): forwarded_from; d1_post_message gains
│       │                                   # p_forwarded_from (refuses messages you can't see)
│       ├── 20261006_07_destiny_one_voice_notes.sql # part 17 (v0.8): audio/mp4 attachments + duration_ms
│       ├── 20261009_02_destiny_one_destinyai.sql # part 18 (v0.10): DestinyAI member + 'assistant' chats
│       │                                   # (apply after scripts/destiny-one/encrypt-messages.ts)
│       ├── 20260927_03_destiny_one_message_search.sql # Destiny One part 4: message search
│       ├── 20260927_02_destiny_one_leader_invites.sql # Destiny One part 3: leader invites
│       │                                   # (needs_approval → access request; groups joined on approval)
│       ├── 20260927_01_destiny_one_admin.sql # Destiny One part 2: staff verification, d1_invites,
│       │                                  # d1_settings, d1_admin_* functions, destiny_one_admin role
│       ├── 20261010_01_destiny_one_archived_chats.sql # d1_group_members.archived_at: per-person chat archive
│       ├── 20261011_01..03_destiny_one_restriction*.sql # timed posting restrictions + report escalation
│       ├── 20261017_01_bug_fixes.sql      # Repo-wide bug sweep (incl. enforce_last_super_admin firing again)
│       ├── 20261019_01_status_incidents.sql # Notices for status.destinytees.uk (posted from /admin/status)
│       ├── 20261020_02..04_posts_*.sql    # Posts admin: view counts, revisions, editing locks, templates
│       ├── 20261020_05_destiny_one_update_prompt.sql # Optional "update available" prompt (latest version + notes)
│       ├── 20261027_01_talent_show_voting.sql, 20261028_01_talent_show_judge_xs.sql # /talent-show (§31)
│       ├── 20261031_01_hire_enquiries_church_member.sql # Hire form: "are you a church member?"
│       ├── 20261104_01_admin_two_factor.sql # Admin two-factor backup codes + lockouts (§10d)
│       ├── 20261105_01_admin_destinyai.sql # admin_agent_plans/actions — the feature was removed in #189;
│       │                                  # the tables are left in place, unused (see §10c note)
│
├── utils/                         # Utility modules
│   ├── supabase/                  # Supabase client factories
│   │   ├── service.ts             # Service role client
│   │   └── ...
│   └── ...
│
├── contexts/                      # React context definitions
├── docs/                          # Additional documentation, incl. mobile-app-scope.md (+ .pdf export)
│   └── content/                   # Source copy for policy/partner text — the live pages render
│                                   # an edited subset, so these are the fuller source. See its README.
├── apps/                          # Standalone companion apps that live in this repo but ship
│   ├── destiny-one/               # Destiny One — the members' messaging app (Expo SDK 58, React
│   │                               # Native, iOS + Android, Liquid Glass via expo-glass-effect).
│   │                               # Its own npm project (NOT a root workspace, so the website build
│   │                               # never installs React Native); imports @destiny/shared through a
│   │                               # file: link + metro.config.js. Backend: /api/app/v1/one/*.
│   │                               # Every screen built (design variants 1B + 1F). See "Destiny One" below.
│   ├── d1-admin/                  # D1 Admin — Destiny One on the Mac for leaders and admins (Tauri 2 +
│   │                               # React/Vite). Chat plus the admin queues (reports, access requests,
│   │                               # paused groups, people, invites, communities, feedback, audit log,
│   │                               # app settings), menu bar popover, notifications, Touch ID, session
│   │                               # in the Keychain. Own npm project; Rust shell in src-tauri/. Uses the
│   │                               # same APIs as the phone app and the web admin. See "D1 Admin" below.
│   ├── status/                    # status.destinytees.uk — public status of the website and Destiny One
│   │                               # (Next.js, own npm project AND own Vercel project, no Supabase client,
│   │                               # so it stays up when the site or Supabase is down). See "Status page" below.
│   ├── campaign-videos/           # Remotion project: the two launch films (website, then Destiny One;
│   │                               # "Coming in 2027" and "Download today" endings), plus the 1-minute
│   │                               # Destiny One film shown on /app. Own npm project,
│   │                               # excluded from the root tsconfig/eslint. See "Campaign videos" below.
│   ├── d1-production/             # D1 Production — the booth app for services (macOS + Windows, Rust +
│   │                               # Tauri + React/Vite). Stands alone: no website, Supabase or Destiny One.
│   │                               # crates/engine holds the rules; own npm project. See "D1 Production" below.
│   ├── destiny-subtitles/         # Rust + Tauri macOS app: NDI audio in, live AI captions, NDI video out
│   ├── talent-buzzer/             # Talent show judge buzzers — one app on both machines: hub (LED) / Avolites
│   │                               # agent (Titan PC). Android tablets press -> Titan Web API cue +
│   │                               # X / golden takeover + sound on the LED screen. LAN only, own
│   │                               # package.json (dep: ws). See "Talent Show Buzzers" below.
│   └── live-caption/              # separately from the website. Currently:
│                                   # Live Caption — a macOS app (SwiftUI, Swift 6, XcodeGen) that
│                                   # captions live audio in real time with a local whisper.cpp model
│                                   # (Metal) for Destiny's AVL setup, displaying on a connected screen
│                                   # and/or publishing an NDI source. Audio never leaves the machine.
│                                   # whisper.cpp is a git submodule under Vendor/; the NDI SDK is
│                                   # license-gated and not committed. Build via `make` (see its README).
│                                   # Settings > NDI Network sets the interface, discovery servers and
│                                   # multicast (written to an app-owned ndi-config.v1.json via
│                                   # NDI_CONFIG_DIR). A Silero VAD gate keeps applause/music/noise
│                                   # away from whisper (needs ggml-silero-*.bin in the Models folder).
├── mobile/                        # Native SwiftUI iOS app (Swift 6, strict concurrency). Five tabs —
│                                   # Home/Sermons/Events/Give/More. XcodeGen project (project.yml is
│                                   # the source of truth; the .xcodeproj is generated, not committed).
│                                   # Talks only to the /api/app/v1/* BFF — no @destiny/shared import,
│                                   # the BFF does all normalising. Build via `make` (see mobile/Makefile).
│                                   # Asset catalog is generated from brand tokens: `npm run gen:ios-assets`.
├── packages/                      # npm workspaces (root package.json `workspaces: ["packages/*"]`)
│   └── shared/                    # @destiny/shared — framework-agnostic types/logic shared by the web
│                                   # app and the app BFF (the Swift app can't import TS). Ships raw TS
│                                   # (Next transpiles it via `transpilePackages`). Modules under src/:
│                                   # churchsuite/{events,dates,series,sanitize,ics}, design/tokens.ts,
│                                   # and destinyOne/{types,policy,client} (Destiny One wire types,
│                                   # safeguarding rules and the typed API client)
│                                   # (canonical DC brand palette/typography matching app/globals.css).
├── tests/                         # Playwright E2E specs (contact, cookies, give,
│                                   # navigation, sermons) — run via `npx playwright test`
├── public/                        # Static files
│   ├── img/                       # Church logos, backgrounds
│   ├── og/                        # Open Graph images (social share)
│   ├── fonts/                     # Custom fonts
│   └── ...
│
├── .github/                       # GitHub workflows
│   └── workflows/                 # ci.yml (every PR), playwright.yml (manual e2e), talent-buzzer-release.yml, and two schedules that call the site with CRON_SECRET: status-outage-alerts.yml (every 10 min) and smart-search-health.yml (hourly)
│
├── .claude/                       # Claude Code settings
│   └── skills/                    # Project skills: vibe-security, real-motion (symlink to plugins/real-motion), remotion-* (Remotion video skills from remotion-dev/skills)
├── .claude-plugin/                # marketplace.json: lists plugins/ for `/plugin marketplace add`
├── plugins/
│   └── real-motion/               # Claude Code plugin: the Real Motion video skill (any video: promos, social, explainers, tutorials) and its kit
├── .vscode/                       # VS Code workspace settings
├── next.config.ts                 # Next.js configuration
├── playwright.config.ts           # E2E test configuration
├── eslint.config.mjs              # ESLint rules (React Compiler hints from react-hooks 7.1 are warnings, not errors)
├── postcss.config.mjs             # PostCSS plugins
├── tsconfig.json                  # TypeScript compiler options
├── package.json                   # Node dependencies and scripts
├── package-lock.json              # Locked versions
├── .gitignore                     # Git exclusions
├── CLAUDE.md                      # Project instructions
├── README.md                      # Public project README
└── REPOSITORY_DOCUMENTATION.md    # This file
```

---

## Database Schema

### Overview

The database uses Supabase (managed PostgreSQL) with Row-Level Security (RLS) for sensitive data. Public tables are readable via the anonymous key; member-only and admin tables use the service role key (server-to-database communication).

### Tables

#### 1. **redirects**
**Purpose:** Admin-managed short/vanity URLs (`destinytees.uk/<slug>` → anywhere), separate
from the three hardcoded, build-time redirects in `next.config.ts` (e.g. `/prayer-request` →
`/connect-card`).

```sql
CREATE TABLE redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,            -- /short-path
  target_url text NOT NULL,             -- https://example.com or /absolute/path
  label text,                           -- Display name — shown as a pill on
                                         -- /admin/redirects and used as a Fuse.js
                                         -- search key; not unused
  active boolean DEFAULT true,          -- Toggle visibility
  created_at timestamptz DEFAULT now()
);

-- RLS, current: one policy — "Public can read active redirects" (select,
-- active = true). There is deliberately NO public/anon write policy: an
-- earlier "service role has full access" policy allowed anon to INSERT and
-- turn any slug into an open redirect, and was removed in
-- 20260711_02_fix_public_write_policies.sql. All writes go through
-- createServiceClient() (RLS-bypassing), never through a table policy.
```

**Used by:**
- `app/[slug]/page.tsx` — resolved at request time (`force-dynamic`), as the
  fallback once a same-slug `posts` row doesn't match. Not build-time, and not
  `next.config.ts` — that file only holds three unrelated hardcoded redirects.
- `app/admin/redirects/page.tsx` + `app/api/admin/redirects/*` — CRUD, plus a
  30-day click count (from `engagement_events`, see §24) and a downloadable QR
  code per row (`components/admin/redirects/RedirectQrModal.tsx`) encoding
  `?s=qr` so printed scans are distinguishable from links clicked online.

---

#### 3. **site_banner**
**Purpose:** Sitewide announcement banners (top of every page)

```sql
CREATE TABLE site_banner (
  id uuid PRIMARY KEY,
  message text NOT NULL,               -- Banner text (HTML allowed)
  active boolean DEFAULT false,        -- Toggle on/off
  type text,                           -- 'sitewide', 'alpha', 'youth_alpha', 'recovery', 'bible_course'
  link text,                           -- Optional URL for banner
  link_text text,                      -- CTA button text
  starts_at timestamptz,               -- optional: hidden until then (20261105_01_admin_destinyai.sql)
  ends_at timestamptz,                 -- optional: hidden from then (check: ends_at > starts_at)
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz
);

-- Types reference alpha_events for dynamic data (e.g., next Alpha start date)
-- RLS: Service role only
```

**Scheduling:** `active` is the switch; `starts_at` / `ends_at` are an optional
window inside it. `getActiveBanner()` in `app/layout.tsx` drops rows outside
their window with `isWithinWindow()` (`lib/schedule.ts`). The layout is
`noStore()`, so "live in 2 hours, gone at 3pm" needs no cron job. It selects `*`
rather than naming the window columns so the banner keeps working on a database
that hasn't had the migration yet.

**Used By:**
- `app/layout.tsx` fetches active banner on every request
- Admin dashboard to edit banners (`/admin/banner` has Show from / Hide after fields)

---

#### 4. **page_content**
**Purpose:** Key-value store for editable site content

```sql
CREATE TABLE page_content (
  page text NOT NULL,                  -- 'give', 'general', etc.
  key text NOT NULL,                   -- 'account_name', 'service_time'
  value text DEFAULT '',               -- Content value
  updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (page, key)
);

-- Example rows:
-- ('give', 'account_name', 'Destiny Church Tees Valley')
-- ('give', 'sort_code', '08-92-99')
-- ('general', 'service_time', '11am')
-- RLS: Service role only
```

**Used By:**
- `lib/pageContent.ts` to fetch dynamic content
- Admin dashboard to edit giving details, service times, etc.

---

#### 5. **contact_messages**
**Purpose:** Messages from the public contact form

```sql
CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  subject text,                        -- Added later (migration 20260329)
  message text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- RLS: Public insert (form submission); service role read
```

**Used By:**
- `app/contact/actions.ts` (server action) inserts submissions
- Admin dashboard to view inquiries

**Accessibility subject:** Selecting "Accessibility" in `ContactForm` reveals
a checkbox group (step-free access, BSL, hearing loop, large print) plus a
free-text "anything else" field. There's no dedicated column for these —
`submitContactForm` folds the selected items into the `message` body as a
labelled "Accessibility requirements:" block before insert/email, so no
migration was needed.

---

#### 6. **hire_enquiries**
**Purpose:** Venue hire request submissions

```sql
CREATE TABLE hire_enquiries (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL,
  email         text NOT NULL,
  phone         text NOT NULL,
  organisation  text,
  event_type    text NOT NULL,   -- "Other — <description>" when the visitor picked Other
  space         text NOT NULL,
  date          text NOT NULL,   -- YYYY-MM-DD from the form
  start_time    text NOT NULL,
  end_time      text NOT NULL,
  attendance    text NOT NULL,
  requirements  text,
  message       text,
  church_member text,            -- "Yes" / "No", asked for weddings (20261031_01 migration)
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- RLS: "service only" — the server action writes with the service role
```

There is no `event_type_other` column: the "Please describe your event" answer
is folded into `event_type`. Sending a column the table doesn't have makes
PostgREST reject the whole insert, which is how every enquiry failed between
9 and 31 October 2026.

**Used By:**
- `app/hire/actions.ts` (server action) inserts submissions and emails techteam@destinytees.uk
- No admin page reads it yet — enquiries are handled from that email

---

#### 7. **alpha_events**
**Purpose:** Alpha course event scheduling and details

```sql
CREATE TABLE alpha_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,                  -- 'alpha', 'youth_alpha', 'recovery', 'bible_course'
  active boolean DEFAULT true,
  start_date date NOT NULL,
  signup_url text,                     -- External booking link
  format text,                         -- 'in_person', 'online', 'hybrid'
  location text,                       -- 'Destiny Centre', etc.
  meeting_platform text,               -- 'Zoom', 'Teams', etc. (if online)
  frequency text DEFAULT 'weekly',     -- 'weekly', 'fortnightly'
  custom_interval_days integer,        -- Override frequency
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz
);

-- RLS: Public read; service role write
```

**Used By:**
- `app/layout.tsx` fetches to populate site-wide banner
- `/alpha`, `/twelvetwo`, `/bible-course` and `/cap-money` pages display their next upcoming event
- Admin (`/admin/alpha`, `/admin/recovery`, `/admin/bible-course`, `/admin/cap-money`) to manage event dates and URLs

> The `bible_course` and `cap` types are shared infrastructure for The Bible Course (Bible
> Society) and the CAP Money Course (Christians Against Poverty) — they reuse this table and
> the `/api/admin/alpha-events` routes rather than adding new ones. Added by migrations
> `20260712_alpha_events_bible_course_type.sql` and `20260807_alpha_events_cap_type.sql`.
>
> The type list lives in **`lib/courseEvents.ts`** (`COURSE_EVENT_TYPES`) and drives every
> banner surface *and* all four admin pages. Adding a type there without the matching
> `alpha_events_type_check` migration means inserts fail with a check-constraint error.
>
> **Adding a course is now three steps:** the migration, a `COURSE_EVENT_META` entry, and a
> `COURSE_ADMIN_PAGES` entry plus a four-line route file. See *Course admin pages* under
> Components. Its public landing page reuses `CourseEventCard` and `useCourseEvents` (see
> *Course pages* under Components) for the "when and where" card and the event fetch, but
> is otherwise its own page — see that section for why it isn't a fifth thin wrapper.

---

#### 7b. **featured_course**
**Purpose:** Singleton setting for which course headlines the What's On "Courses" section.

```sql
CREATE TABLE featured_course (
  id integer PRIMARY KEY DEFAULT 1,        -- always 1 (singleton)
  course_id text NOT NULL DEFAULT 'bible_course'
    CHECK (course_id IN ('bible_course','cap','alpha','recovery')),
  updated_at timestamptz DEFAULT now()
);
-- RLS: enabled, deny-all ("service only"); server routes use the service key.
```

The four courses are defined in `lib/courses.ts` (each with a grid-card and a full-width
"featured" config). The featured course renders as the wide banner; the other three render as
cards, so all four are always visible. Chosen at `/admin/featured-course`.

**Used By:**
- `app/whats-on/page.tsx` reads it and passes `featuredId` to `CoursesSection`
- `app/api/admin/featured-course` (GET/PUT) — PUT revalidates `/whats-on`
- Migration `20260712_02_featured_course.sql`

---

#### 7b. **featured_event**
**Purpose:** The one ChurchSuite event promoted across the site — banner on What's On, first card on the homepage, and a site-wide popup.

Events are **not stored in this database** (they come live from the ChurchSuite calendar feed), so this
holds a *pointer* to a feed event plus the copy that overrides it. `lib/events.server.ts` merges the
overrides over live feed data at render time; anything left blank falls back to ChurchSuite.

```sql
CREATE TABLE featured_event (
  id integer PRIMARY KEY DEFAULT 1,          -- singleton, CHECK (id = 1)
  -- target
  event_identifier text,                     -- ChurchSuite occurrence id — the lookup key
  event_sequence   integer,                  -- series key (null for one-offs)
  event_id         integer,
  event_name       text,                     -- snapshots, for admin display and
  event_slug       text,                     --   the feed-outage fallback
  event_ends_at    timestamptz,
  active        boolean NOT NULL DEFAULT false,
  promote_from  timestamptz,                 -- optional scheduling window
  promote_until timestamptz,
  -- hero overrides (all nullable → fall back to the feed)
  headline text, blurb text, image_url text, image_path text,
  cta_text text, cta_link text,
  -- event popup
  popup_active boolean NOT NULL DEFAULT false,
  popup_title text, popup_body text,
  popup_image_url text, popup_image_path text,
  popup_cta_text text, popup_cta_link text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- RLS: enabled, deny-all ("service only"); server routes use the service key.
```

**Why the hero and popup share one row** rather than living in two tables: the popup must always
advertise the same event as the hero. Two tables means either a duplicated `event_identifier` that
drifts, or a foreign key that reduces to one row anyway — and auto-expiry plus the promote window
have to apply identically to both surfaces. Two admin pages write to the one row, which is why
`/api/admin/featured-event/popup` issues a **partial** update of `popup_*` only: a full-row upsert
from that page would blank every hero override.

**Constraints worth knowing:** `active` requires an `event_identifier`; `popup_active` requires
`active` (the event-popup admin page catches this and explains it rather than surfacing a raw
Postgres error); `promote_until > promote_from`.

**Expiry** is computed in code, not SQL. The feed is forward-only, so a finished event simply stops
appearing and the promotion ends. `event_ends_at` exists for the outage case: `fetchChurchSuiteEvents`
returns `[]` on *any* error, which would otherwise silently un-feature the event for five minutes —
so when the feed is empty but the stored copy is complete and the event has not ended, the hero
renders from the snapshot.

**Images** reuse the existing public `popup-images` bucket with a `featured-event-` / `event-popup-`
filename prefix, so there is no new bucket or storage policy.

**Used By:**
- `lib/events.server.ts` — `getFeaturedEvent()`, `getActiveEventPopup()`
- `components/events/FeaturedEventHero.tsx` (What's On), `components/home/WhatsOnSection.tsx` (carousel pin)
- `components/events/EventPopup.tsx`, wired in `app/layout.tsx`
- `app/api/admin/featured-event` (GET/PUT, revalidates `/whats-on` and `/`) and `.../popup` (PUT)
- Migration `20260728_featured_event.sql`

---

#### 8. **site_popup**
**Purpose:** Modal pop-ups that appear once per session/visitor

```sql
CREATE TABLE site_popup (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  active boolean DEFAULT false,
  title text,
  body text,                           -- Supports markdown/HTML
  cta_text text,                       -- Button label
  cta_link text,                       -- Button URL
  image_url text,                      -- Popup image
  show_once boolean DEFAULT true,      -- Show only once per browser session
  starts_at timestamptz,               -- optional window, same rules as site_banner
  ends_at timestamptz,
  updated_at timestamptz DEFAULT now()
);

-- RLS: Service role only
```

**Used By:**
- `app/layout.tsx` fetches active pop-up (outside its window it reads as off)
- Displayed by `SitePopup.tsx` component
- Admin dashboard to manage pop-ups

---

#### 9. **nfc_tiles**
**Purpose:** The admin-managed tiles on `/nfc`, the "digital back of seats" page

```sql
CREATE TABLE nfc_tiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  title text NOT NULL,                 -- ≤ 60 chars (DB check)
  subtitle text,                       -- ≤ 90 chars, the line under the title on the card
  icon text NOT NULL DEFAULT 'star',   -- Material Symbols Rounded ligature
  mode text NOT NULL DEFAULT 'info'    -- 'embed' = ChurchSuite form, 'info' = copy + CTA,
    CHECK (mode IN ('embed','info','event')),  -- 'event' = a ChurchSuite event's signup
  embed_url text,                      -- Required when mode = 'embed'; the signup URL when 'event'
  embed_size text NOT NULL DEFAULT 'md' CHECK (embed_size IN ('md','lg')),
  body text,                           -- ≤ 600 chars, mode = 'info'
  image_url text, image_path text,     -- Shared `popup-images` bucket, `nfc-` prefix
  cta_text text, cta_link text,        -- Link through to a full page on the site
  -- mode = 'event': a pointer into the ChurchSuite feed plus snapshots
  event_identifier text,               -- Occurrence identifier — the feed lookup key
  event_sequence integer,              -- Series key (null for one-offs); durable fallback lookup
  event_slug text,                     -- Resolved /whats-on slug
  event_name text,                     -- For the admin list without hitting the feed
  event_ends_at timestamptz,           -- End of the last occurrence — drives auto-expiry
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- CHECK (mode <> 'event' OR (event_identifier IS NOT NULL AND embed_url IS NOT NULL))
-- RLS: public read of active rows; writes service-role only
```

**Why the two fixtures aren't rows:** Connect Card and Giving are hardcoded as `PINNED_TILES` in
`lib/nfcTiles.ts` and always render first. They have to survive an empty table, an unrun migration,
or a Supabase blip ten minutes into a service — and a row with a delete button next to it is a row
that eventually gets deleted. `/admin/nfc` shows them as read-only "Always shown" entries so it's
obvious why they can't be edited there.

**Why event tiles reuse `embed_url`:** an event tile *is* an embed tile once resolved — the popup
frames the event's ChurchSuite signup form the same way the Connect Card tile frames its form. So
the resolved signup URL lands in `embed_url` rather than a column of its own: the renderer needs one
widened condition instead of a second code path, and the row stays renderable when the feed is
unreachable. `event_ends_at` is what hides the tile once the event has run; the row itself stays, so
`/admin/nfc` can show an "Ended" pill and offer a repoint instead of leaving a mystery gap.

**Used By:**
- `lib/nfcTiles.server.ts` → `getNfcTiles()`, read by `app/nfc/page.tsx`
- `app/api/admin/nfc/route.ts` + `app/admin/nfc/page.tsx` for CRUD
- `app/api/admin/events/route.ts` supplies the event picker (shared with `/admin/featured-event`)

---

#### 9a. **link_pages / link_blocks / link_form_submissions**
**Purpose:** The Linktree-style pages at `/links` (slug `main`) and `/links/<slug>`, built in `/admin/links`.
Migration: `supabase/migrations/20260922_01_link_pages.sql`.

```sql
CREATE TABLE link_pages (
  id uuid PRIMARY KEY, slug text UNIQUE,          -- 'main' renders at /links itself
  title text, bio text, avatar_url text,
  theme jsonb DEFAULT '{}',                       -- parsed by ThemeSchema; '{}' = Destiny Light
  socials jsonb DEFAULT '[]',                     -- [{ platform, url }]
  socials_position text,                          -- 'top' | 'bottom'
  seo_title text, seo_description text, og_image_url text,
  noindex boolean, published boolean,
  created_at timestamptz, updated_at timestamptz
);
CREATE TABLE link_blocks (
  id uuid PRIMARY KEY,                            -- generated in the browser, stable across saves
  page_id uuid REFERENCES link_pages ON DELETE CASCADE,
  sort_order int, active boolean,
  type text,                                      -- link|header|text|image|divider|event|embed|form
  data jsonb,                                     -- per-type shape, zod-checked (lib/linkPages/types.ts)
  starts_at timestamptz, ends_at timestamptz      -- optional schedule
);
CREATE TABLE link_form_submissions (
  id uuid PRIMARY KEY, page_id uuid ON DELETE CASCADE,
  block_id uuid ON DELETE SET NULL, block_label text,  -- responses outlive the form block
  email text, data jsonb,                         -- [{ id, label, value }] in field order
  created_at timestamptz
);
```

**Why `data` is jsonb rather than columns:** eight block types with mostly disjoint settings. The
shape is enforced where it matters — `LinkBlockSchema` parses every block in the admin API before
anything is written, and the renderer safeParses on the way out and skips anything that fails, so a
bad row is a missing block rather than a broken page. It's the same split post content blocks use.

**Why a save RPC:** `link_page_save(page_id, page, blocks)` updates the page, deletes removed blocks
and upserts the rest (array position = sort order) in one transaction. The editor saves a page as a
unit; doing that as separate PostgREST calls could leave a page half-saved. The upsert's `WHERE
page_id = …` stops a request from moving another page's block by naming its id. Execute is granted to
`service_role` only.

**Why the main page is seeded:** the migration creates `main` with the six Next Steps that `/links`
used to hardcode, so the switch-over changes the look and loses nothing. Those six also stay in
`lib/linksSteps.ts` as the fallback `/links` renders if the database can't answer.

**RLS:** public select on published pages and on active blocks of published pages; submissions are
service-only (deny-all), since they hold personal data. All writes go through `/api/admin/links/*`.

**Used By:**
- `lib/linkPages/linkPages.server.ts` → `getLinkPage()`, read by `components/links/LinkPageRoute.tsx`
- `app/api/admin/links/*` + `components/admin/links/*` for the editor
- `app/api/links/submit/route.ts` writes submissions; `app/api/track/route.ts` validates clicks

---

#### 10. **hr_staff**
**Purpose:** Employee/volunteer directory

```sql
CREATE TABLE hr_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text,
  phone text,
  job_title text,
  department text,
  employment_type text NOT NULL DEFAULT 'full_time'
    CHECK (employment_type IN ('full_time','part_time','volunteer','contractor')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','on_leave','left')),
  start_date date,
  end_date date,
  annual_leave_entitlement numeric DEFAULT 0,
  notes text,
  -- Public URL into the `staff-avatars` storage bucket. Set from /portal's
  -- account settings (POST /api/portal/me/avatar), never from the admin HR
  -- forms — a staff member's own picture, self-managed.
  avatar_url text,
  -- The staff record's backend login. Mandatory from creation onward:
  -- unique (no two staff share a login) and NOT NULL (there is no "no login"
  -- or "revoke access" state any more). References auth.users on delete set
  -- null so deleting the auth user never deletes the HR record.
  auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Trigger: hr_staff_updated_at auto-updates `updated_at` on every change
-- RLS: Service role only (accessed via proxy requiring auth)
```

**Backend access is mandatory.** Every staff record is linked to exactly one
Supabase Auth login — the old optional `grant_access` toggle and the "no login"
state are gone (`auth_user_id` is `unique` + `not null`, per migrations
`20260902182649`/`20260902182651`). The staff form (`lib/staffLogins.ts`,
`/api/admin/hr/staff/available-admins`) can either **create a brand-new
staff-only login** or **link an existing admin's login**, so an admin added as
staff reuses their identity rather than getting a duplicate one. Deleting a staff
record that shares an admin identity leaves that admin's auth user and
`admin_roles` row intact — only a staff-only login is torn down with the record.
The linked login is what powers `/portal`: a person is "staff" for the portal by
having a linked `hr_staff` row, not by an `admin_roles` flag.

**Used By:**
- HR admin to manage staff directory
- `/admin/hr` dashboard
- `/portal` + `/api/portal/*` — staff self-service, gated by the linked login
  (`lib/staffPortalAuth.ts`). Closed until Summer 2027 (`lib/portalStatus.ts`)

---

#### 10b. **admin_onboarding**
**Purpose:** Per-admin onboarding progress for `/admin` — one row per admin, read/written only by `app/api/admin/onboarding`

```sql
CREATE TABLE admin_onboarding (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  completed_steps text[] NOT NULL DEFAULT '{}',  -- launcher tasks done: videos, sandbox, finish (older rows also hold retired tour section ids; ignored)
  gate_seen boolean NOT NULL DEFAULT false,      -- welcome answered (started or skipped)
  dismissed boolean NOT NULL DEFAULT false,      -- launcher hidden (Finish, or "Hide checklist")
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: Service role only (deny-all "service only" policy, mirroring admin_roles)
```

Created lazily by the API's upsert — there is no backfill. Every admin, super
admins included, is now offered the welcome on their first visit. See
[`lib/adminOnboarding.ts`](#libadminonboardingts--libonboardingprogressts--libdemomodets).

**Used By:**
- `app/api/admin/onboarding` — the only reader/writer, keyed off the caller's
  own cookie session
- `lib/onboardingProgress.ts` — the client cache read by the onboarding dialog,
  the launcher and the sandbox bar

> **Not yet applied.** This migration
> (`supabase/migrations/20260821_admin_onboarding.sql`) has not been run against
> the project — `CLAUDE.local.md` has no Supabase PAT to apply it with. Until it
> is, `GET /api/admin/onboarding` 500s and the client fails open (gate already
> seen, checklist already dismissed) rather than blocking anyone. Apply the
> migration and run `get_advisors` once a PAT is added.

---

#### 10c. **admin_roles**
**Purpose:** Access levels for `/admin` — eleven independent booleans per admin login, checked by `middleware.ts` on every `/admin/*` and `/api/admin/*` request

```sql
CREATE TABLE admin_roles (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text,
  training_admin boolean NOT NULL DEFAULT false,
  event_admin boolean NOT NULL DEFAULT false,
  store_admin boolean NOT NULL DEFAULT false,
  site_admin boolean NOT NULL DEFAULT false,
  hr_admin boolean NOT NULL DEFAULT false,  -- /admin/hr
  design_admin boolean NOT NULL DEFAULT false,  -- /admin/design — the design ticket queue
  sermon_admin boolean NOT NULL DEFAULT false,  -- /admin/sermons — publishing audio to Buzzsprout
  safeguarding_admin boolean NOT NULL DEFAULT false,  -- /admin/destiny-one/safeguarding — reports, paused groups, audited transcripts
  destiny_one_admin boolean NOT NULL DEFAULT false,   -- /admin/destiny-one — invites, approvals, members, communities (no messages)
  super_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: Service role only (deny-all "service only" policy, same as every other table)
```

A trigger, `enforce_last_super_admin()`, refuses any change that would leave no Super Admin (including a
single UPDATE that demotes everyone); `20261017_01_bug_fixes.sql` fixed it so it actually fires.

**Removed tables:** `admin_agent_plans` / `admin_agent_actions` (`20261105_01_admin_destinyai.sql`) belonged
to the admin DestinyAI assistant, which was removed (#189). `20261216_03_drop_admin_agent_tables.sql` drops
them (both were empty); the banner/popup `starts_at` / `ends_at` columns from the same migration stay. Destiny One's member DestinyAI (§29, part 18) is separate and still live.

Distinct from the legacy, unused `admin_users` table in `supabase/schema.sql`
(username/password_hash — predates the Supabase Auth migration; not read by
any app code). Managed by Super Admins at `/admin/users`. See
[Authorization Layers](#authorization-layers) for the role → route mapping
and `lib/adminRoles.ts` for the enforcement logic.

**Used By:**
- `middleware.ts` — role check on every admin request
- `/admin/users` + `app/api/admin/users/**` — role management UI
- `app/api/admin/me` — the caller's own email + role flags, shared by the sidebar, header and
  ⌘K palette via `lib/useAdminSession.ts`; `app/api/admin/me/roles` remains for existing callers
- `app/api/admin/dashboard` — the admin home's summary numbers in one request (counts done in the
  database, not by downloading whole tables). Open to any admin; each section is only queried if the
  caller's roles (from the `x-dc-actor-roles` header middleware sets) cover it
- Performance: `vercel.json` pins functions to `lhr1` (next to Supabase `eu-west-1`), and
  `middleware.ts` caches each user's roles for 15s per instance, so a role change can take up to
  15s to take effect
- `app/api/admin/search` — cross-section record search for the ⌘K palette. Open to any signed-in
  admin, but it re-reads the caller's roles and only queries the sections that role can open

---

#### 10d. **admin_mfa_recovery_codes / admin_mfa_lockouts**
**Purpose:** Backup codes for admin two-factor sign-in, and the wrong-guess counter that locks them (migration `20261104_01_admin_two_factor.sql`). The authenticator app itself is a Supabase Auth TOTP factor, stored by Supabase, not here.

```sql
CREATE TABLE admin_mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,   -- SHA-256 of the normalised code; the code itself is never stored
  used_at timestamptz,              -- set once, by an update that only matches an unused code
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_mfa_lockouts (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  failed_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz          -- 5 wrong backup codes in 15 minutes locks them for 15 minutes
);

-- admin_mfa_record_failure(p_user uuid) → timestamptz: counts one wrong code in
-- a single statement and returns locked_until (null while not locked).
```

**Access:** service role only. RLS on with no policies, every grant revoked from `anon` and `authenticated`, and the function's `EXECUTE` revoked too, so the publishable key in the browser can't read a hash or reset a lockout. Tested by `tests/sql/admin-two-factor.sql` (`scripts/test-sql.sh admin-two-factor`).

**Used by:** `lib/twoFactor.server.ts` (issue, spend, count, remove) through `app/api/auth/mfa/*`, `app/api/admin/me/two-factor` and `app/api/admin/users/[id]/two-factor`.

---

#### 11. **hr_leave_requests**
**Purpose:** Time-off and leave requests

```sql
CREATE TABLE hr_leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES hr_staff(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'holiday'
    CHECK (type IN ('holiday','sick','other')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  days numeric DEFAULT 0,              -- Calculated number of working days
  reason text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  reviewed_by text,                    -- Name of approver
  reviewed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- RLS: Service role only
-- Indexes: staff_id, status
```

**Used By:**
- HR staff to request/approve leave
- Admin dashboard for leave tracking

---

#### 12. **hr_documents**
**Purpose:** HR document library (contracts, policies, payslips)

```sql
CREATE TABLE hr_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid REFERENCES hr_staff(id) ON DELETE CASCADE,  -- NULL = org-wide
  title text NOT NULL,
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('contract','policy','payslip','other')),
  file_path text NOT NULL,             -- Supabase Storage path
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint,
  uploaded_by text,
  created_at timestamptz DEFAULT now()
);

-- RLS: Service role only
-- Indexes: staff_id
-- Files stored in 'hr-documents' private bucket (signed URLs only)
```

**Used By:**
- Admin to upload and organize HR documents
- Staff to download their documents via signed URLs

---

#### 13. **hr_reviews**
**Purpose:** Appraisals and 1-to-1 meeting records

```sql
CREATE TABLE hr_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES hr_staff(id) ON DELETE CASCADE,
  review_date date NOT NULL,
  type text NOT NULL DEFAULT 'one_to_one'
    CHECK (type IN ('appraisal','one_to_one')),
  reviewer text,                       -- Legacy free-text reviewer name; kept for old rows and non-admin reviewers
  reviewer_auth_user_id uuid           -- 20260922: the auth user who owns this review (references auth.users)
    REFERENCES auth.users(id),
  summary text,                        -- Notes/outcomes
  next_review_date date,               -- Scheduled follow-up
  reminder_sent_at timestamptz,        -- 20260824: set once the digest has flagged this review, so it isn't re-sent daily
  created_at timestamptz DEFAULT now()
);

-- RLS: service role full access, PLUS a "reviewer can read own reviews" SELECT
--      policy (reviewer_auth_user_id = auth.uid()) — the first non-deny-all
--      policy in this codebase (20260922_hr_review_reviewer_scoping.sql)
-- Indexes: staff_id; reviewer_auth_user_id; a partial index on next_review_date WHERE reminder_sent_at IS NULL
```

**Reviewer scoping (20260922).** `reviewer_auth_user_id` links a review to the
admin who actually ran it, so a reviewer can self-serve "my reviews" without a
service-role fetch of the whole table. The admin UI's reviewer field is now a
picker sourced from the existing `available-admins` endpoint (writing both the
free-text `reviewer` label and `reviewer_auth_user_id`) rather than free text.
`GET /api/admin/hr/reviews?mine=1` filters to the caller's own reviews,
enforced server-side from the same actor headers `lib/audit.server.ts` reads
(`AUDIT_ACTOR_HEADERS`) — no actor on the request yields an empty list, never
everyone's reviews. The select-own RLS policy is defense-in-depth for any
future user-context client; today's admin UI still goes through the service
role and filters explicitly in the route.

**Used By:**
- Admin to log reviews
- HR dashboard to track review schedule
- `GET /api/admin/hr/reviews?mine=1` — the reviewer's own reviews (self-service)
- `GET /api/cron/hr-review-reminders` — daily digest of reviews due within 14 days (see API Routes)

---

#### 13b. **hr_checklist_templates / hr_checklist_template_items / hr_checklist_items**
**Purpose:** New-hire onboarding and leaver offboarding paperwork (contract, DBS/safeguarding checks, induction, equipment return) — **distinct from and unrelated to** admin onboarding (`admin_onboarding`, `lib/demoMode.ts`), the videos and sandbox. The `hr_checklist_*` naming keeps that separation explicit. Migration: `supabase/migrations/20260825_hr_checklists.sql`.

```sql
CREATE TABLE hr_checklist_templates (       -- reusable named lists
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('onboarding','offboarding')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()   -- hr_set_updated_at() trigger
);

CREATE TABLE hr_checklist_template_items (  -- the items on a template
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES hr_checklist_templates(id) ON DELETE CASCADE,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hr_checklist_items (           -- a staff member's own live checklist
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES hr_staff(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('onboarding','offboarding')),
  label text NOT NULL,
  is_done boolean NOT NULL DEFAULT false,
  done_at timestamptz,
  due_date date,
  sort_order integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()   -- hr_set_updated_at() trigger
);

-- RLS: all three service-role only ("service only" deny-all policy)
-- Indexes: template_items(template_id); items(staff_id) and items(staff_id, kind)
```

**Semantics:** *starting* a checklist on a staff member **copies** the template's
items into that person's own `hr_checklist_items` rows. Editing the template
afterward never retroactively changes an already-started checklist, and HR can
add one-off items to an individual's list freely.

**Used By:**
- `/admin/hr/checklists` — template management (HR Admin)
- `/admin/hr/staff/[id]` — a staff member's live checklists
- `components/admin/hr/ChecklistUI.tsx`, `app/api/admin/hr/checklists`, `app/api/admin/hr/checklist-templates`

---

#### 14. **jobs**
**Purpose:** Job listings and applications

```sql
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,                 -- Job title
  slug text UNIQUE NOT NULL,           -- URL slug
  description text NOT NULL,           -- Full job description (markdown)
  department text,                     -- 'Worship', 'Admin', etc.
  employment_type text,                -- 'full_time', 'part_time'
  salary_range text,                   -- Free text (e.g., "£25,000-£30,000")
  closing_date date,                   -- Application deadline
  active boolean DEFAULT true,         -- Hide expired jobs
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- RLS: Public read (active only); service role write
-- Indexes: slug, active
```

**Used By:**
- `/jobs` page to list open positions
- `/jobs/[slug]` for job detail pages
- Admin to create/edit job postings

---

#### 15. **job_applications**
**Purpose:** Submitted job applications

```sql
CREATE TABLE job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  cv_url text,                         -- Uploaded CV (signed URL)
  cover_letter text,                   -- Freeform text
  status text DEFAULT 'pending'
    CHECK (status IN ('pending','reviewing','rejected','offered')),
  created_at timestamptz DEFAULT now()
);

-- RLS: Public insert (application form); service role read
-- Indexes: job_id, status
```

**Used By:**
- Job application form (`app/jobs/ApplyForm.tsx`)
- Admin dashboard to review applications

---

#### 16. **service_status**
**Purpose:** Runtime health / kill-switch state for backend services (currently only `smart_search`). The self-healing health check (`GET /api/health/smart-search`) writes this row; the site reads `enabled` to decide whether to render Smart Search.

```sql
CREATE TABLE service_status (
  service               text PRIMARY KEY,   -- 'smart_search'
  enabled               boolean NOT NULL DEFAULT true,
  reason                text,               -- why it was last disabled (OpenAI error, etc.)
  last_check_at         timestamptz,
  next_check_at         timestamptz,        -- daily when healthy, hourly while down
  consecutive_failures  int NOT NULL DEFAULT 0,
  updated_at            timestamptz NOT NULL DEFAULT now()
);

-- RLS enabled with NO policies: only the service-role client (which bypasses
-- RLS) touches this table; anon/authenticated get no access.
```
Migration: `supabase/migrations/20260608_service_status.sql`.

**Used By:**
- `lib/serviceStatus.ts` — `getSmartSearchStatus()` / `isSmartSearchEnabled()` (reads **fail open**: a status-store blip never disables the feature) and `setSmartSearchStatus()`
- `app/layout.tsx` — reads `isSmartSearchEnabled()` to decide whether to mount `FloatingSmartSearch`
- `GET /api/health/smart-search` — the cron health check that flips `enabled` and schedules the next check

---

#### 17. **posts**
**Purpose:** Generic published pages served by the `/[slug]` catch-all route (freeform site pages outside the main nav)

```sql
CREATE TABLE posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  body text,
  is_published boolean NOT NULL DEFAULT false,
  -- Page settings (20260927_04_posts_page_settings.sql)
  hero_style text NOT NULL DEFAULT 'plain',   -- plain | image | banner (CHECK)
  hero_image_url text,
  subtitle text,
  description text,                            -- meta description + social card
  og_image_url text,                           -- share image; falls back to hero_image_url
  show_rails boolean NOT NULL DEFAULT true,    -- promo rails beside the page at 1600px+
  -- Admin quick wins (20261020_02_posts_quick_wins.sql)
  hide_from_search boolean NOT NULL DEFAULT false, -- out of the sitemap + noindex
  tags text[] NOT NULL DEFAULT '{}',           -- admin-only labels for the list's filter
  deleted_at timestamptz,                      -- the Bin; purged after 30 days
  updated_by text,                             -- admin name (or email) of the last save
  review_link_version integer NOT NULL DEFAULT 0, -- in every preview token; bump = revoke all
  -- Safety (20261020_03_posts_safety.sql)
  draft jsonb,                                 -- unpublished edits to a live page (DRAFT_FIELDS)
  publish_from timestamptz,                    -- served only from here, when set
  publish_until timestamptz,                   -- taken down here, when set (CHECK until > from)
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- RLS: Service role only; public read happens server-side via lib/posts.server.ts
```

**Why presets, not styling:** the page settings are deliberately page-level choices (how the page
opens, what it says when shared, whether the rails show) rather than per-element colours, spacing
or layout. That's what keeps the Posts editor a page builder that non-designers can use without
producing off-brand pages. Columns/sections and per-block styling were considered and left out
on purpose. (Revisions and scheduling were too, at first; they were added in October 2026 once
Posts was being used for campaign pages that need to come down on time and edits that need a way
back. See below.) `lib/posts-fields.ts` validates these fields for both the
POST and PATCH routes.

**The Bin, not a delete:** `DELETE /api/admin/posts/[id]` sets `deleted_at`, which takes the page
off the public site at once (`getPostForView` ignores binned rows). The list's Bin view restores or
deletes for good (`?permanent=1`, only for a binned post). Binned posts older than 30 days are
purged by the list endpoint itself rather than a cron (Vercel Hobby allows only daily crons, and
the Bin only matters to someone looking at the list). A binned post keeps its slug, so restoring
can't collide.

**Drafts of live pages:** the editor's buttons are *Save draft* and *Publish* (*Publish changes*
once live); there's no published switch in the form any more. On a live page, Save draft (and
Preview, and Ctrl/Cmd+S) PATCHes with `mode: "draft"`, which stores the content fields
(`DRAFT_FIELDS` in `lib/posts.ts`: title, slug, body, header, subtitle, description, share image,
rails) in `posts.draft`, keeping only what differs from the live columns, so the public page doesn't
change. `mode: "publish"` writes everything, publishes and clears the draft; `mode: "discard_draft"`
drops it. Tags, search visibility and the schedule are settings about the page and apply on any
save. Previews and review links show the draft laid over the live page. A page that has never been
published doesn't use `draft`: it is all draft.

**Old URLs keep working:** publishing a live page with a new slug inserts a `redirects` row from
the old slug to `/<new>` (unless the editor's "send people from the old link" box is unticked),
repoints existing redirects that targeted the old slug (so nothing chains), and audits it.
`checkSlug` lets a post take back a slug held by a redirect that points at itself
(`reclaimsRedirectId`), and the publish deletes that redirect.

**Scheduling:** `postState()` (`lib/posts.ts`) is draft / scheduled / live / ended from
`is_published`, `publish_from` and `publish_until`. `getPostForView` serves only `live`; the
sitemap likewise. The page is `force-dynamic`, so a page comes down on time with no cron.

**History:** `post_revisions` (post_id, kind draft|published, snapshot of the content fields,
created_by, created_at; service-role only) gets a row on every create, draft save and publish;
`recordRevision` keeps the newest 30 per post. `GET /api/admin/posts/[id]/revisions` lists them
without content, `…/revisions/[revisionId]` returns one. "Bring back" in the editor's History tab
loads the snapshot into the form unsaved, so restoring goes through the normal save or publish.

**Block widths and the Landing template:** Gallery, Card grid and Video have a `size` prop
(`components/blocks/size.ts`: normal | wide | full, default normal so old content parses
unchanged). It's honoured only where `RichContent` gets `allowWide`, which only
`app/[slug]/page.tsx` passes: Wide reaches ~1100px on large screens, Full goes edge to edge
(`.dc-bleed` in globals.css). A page with any wide or full block (`hasWideBlocks`) drops its promo
rails, because full-bleed needs the article centred. Training, jobs and shop never show the Width
field (`BlockInspector`/`BlockTools` `allowWide`). The built-in "Landing page" template uses them.

**Editor extras (migration `20261020_04_posts_editor.sql`):**
- *Saved templates:* `post_templates` (label, description, fields jsonb, created_by). "Save as
  template" in Page settings stores the content and page settings (not URL, schedule or tags);
  they show above the built-in starters in the New post picker, with delete.
- *Ready for review:* `posts.review_requested_at/_by`. "Ask for review" saves the page and
  notifies Posts admins (bell, `roles: ["site_admin"]`); the list shows "Needs review";
  publishing (PATCH `mode: "publish"`) or "Withdraw" clears it.
- *Who's editing:* `post_editing` (post_id, auth_user_id, name, seen_at). The open editor POSTs a
  heartbeat every 20s while visible (`usePostPresence`) and DELETEs on close; anyone seen in the
  last minute shows as "Sam is also editing this page". Polled, not Realtime.
- *"/" menu:* typing `/` on an empty line opens `SlashMenu` to insert a block by keyboard.
- *Image library:* `GET /api/admin/posts/media` lists the `post-media` bucket; `MediaLibraryModal`
  is offered from `ImageField` (where the uploader is the posts one) and the editor toolbar.
- *Device preview:* Preview saves a draft and shows the signed preview link in a frame at phone,
  tablet and computer widths (`DevicePreview`), with "Open in a new tab".
- *Writing help:* `POST /api/admin/posts/suggest` (OpenAI, `SMART_SEARCH_MODEL`) suggests a
  description from the page, or alt text for the selected image. Always put in front of the admin
  to edit; 503 when no key is set.
- *Link check:* `POST /api/admin/posts/check-links` checks up to 25 links in the body: internal
  ones against posts and redirects, external ones by HEAD/GET with redirects followed by hand and
  every hop's host checked with `isPrivateHost` (`lib/postLinks.ts`).
- *Promote:* the Share panel links to `/admin/popup` and `/admin/banner` with `?promote=1…`
  (`lib/promote.ts`); those pages lay the page's title, description, image and link over the
  loaded settings, unsaved, with a note, and clear the params from the URL.

**Edit conflicts:** the editor sends the `updated_at` it loaded as `expected_updated_at`; PATCH
returns 409 with the current row if someone saved since, and the editor names who and offers to
replace their changes. Bulk publish/unpublish don't send it, since they don't touch content.

**Views:** published post visits log a `post_view` engagement event keyed by post id (so a slug
change keeps its history). `post_view_counts(p_since)` aggregates non-bot views in Postgres for
the list's 30-day Views column.

**Used By:**
- `lib/posts.server.ts` (`getPostForView`) for the public `/[slug]` catch-all
- `app/api/admin/posts` CRUD, admin dashboard to write pages
- `app/sitemap.ts` (`listIndexablePosts`) — published, not hidden, not binned

---

#### 17b. **training_categories / training_subgroups / training_folders / training_posts**
**Purpose:** The `/training` member resource library — a category → sub-group (optionally password-protected) → folder → post hierarchy.

```sql
CREATE TABLE training_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, slug text UNIQUE NOT NULL, description text, icon text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);

CREATE TABLE training_subgroups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES training_categories(id),
  name text NOT NULL, slug text NOT NULL, description text,
  password_hash text,                   -- NULL = no password gate; never returned to clients, only has_password
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);

CREATE TABLE training_folders (
  id uuid PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  subgroup_id uuid NOT NULL REFERENCES training_subgroups(id),
  name text NOT NULL, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);

CREATE TABLE training_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subgroup_id uuid NOT NULL REFERENCES training_subgroups(id),
  folder_id uuid REFERENCES training_folders(id),   -- NULL = ungrouped within the subgroup
  title text NOT NULL, slug text NOT NULL, summary text, body text,
  min_read_seconds integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);

-- RLS: Service role only. Public read of published rows happens server-side
-- via lib/training.server.ts; password_hash is never selected into client-facing shapes.
```

**Used By:**
- `lib/training.server.ts` (`getTrainingTree`) for the public `/training` tree
- `app/api/training/unlock` to verify a sub-group password
- `app/api/training/posts/[id]/timer` to enforce `min_read_seconds` before a post can be marked complete (HMAC-signed read timer; see Training API)
- `app/api/admin/training/{categories,subgroups,folders,posts}` CRUD, admin dashboard

---

### Row-Level Security (RLS) Strategy

#### 18. **products / product_variants / orders / order_items** (Shop)
**Purpose:** The Stripe-powered store (`/shop`), replacing the old WooCommerce site. Physical apparel with size + colour variants and per-variant stock; collection-only fulfilment. Prices are integer **pennies** (GBP). Migration: `supabase/migrations/20260708_shop.sql`, extended by `20260708_shop_product_fit.sql` (`fit`) and `20260711_05_shop_product_type.sql` (`product_type`).

```sql
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text,
  base_price_pennies integer NOT NULL DEFAULT 0,
  category text,
  fit text NOT NULL DEFAULT 'unisex'          -- 'male'|'female'|'unisex'|'kids' — drives size chart + storefront label
    CHECK (fit IN ('male','female','unisex','kids')),
  product_type text NOT NULL DEFAULT 'clothing'  -- 'clothing'|'books'|'other' — colour/size matrix vs. format vs. free-form
    CHECK (product_type IN ('clothing','books','other')),
  images jsonb NOT NULL DEFAULT '[]',   -- [{ url, path, alt }]
  is_published boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,
  size text, color text, color_hex text, sku text,
  price_pennies integer,                -- null → inherit product base price
  stock integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (product_id, size, color)
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE NOT NULL,    -- human-friendly, e.g. DT-7F3K9Q2X
  stripe_payment_intent_id text UNIQUE,
  customer_name text NOT NULL, customer_email text NOT NULL, customer_phone text,
  notes text,
  status text NOT NULL DEFAULT 'pending',  -- pending|paid|fulfilled|cancelled|refunded
  fulfillment_method text NOT NULL DEFAULT 'collection',
  subtotal_pennies integer, total_pennies integer, currency text DEFAULT 'gbp',
  paid_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid, variant_id uuid,     -- snapshot fields survive product deletion
  product_name text NOT NULL, size text, color text,
  unit_price_pennies integer NOT NULL, quantity integer NOT NULL DEFAULT 1
);
-- RLS: single "service only" policy on all four (like jobs). Public storefront
-- reads via lib/shop.server.ts; checkout/webhook write via the service role.
-- Storage: public `product-images` bucket for product photos (WebP).
```

> **Storage writes are service-role only** (migration `20261017_01_bug_fixes`).
> `builder-media`, `post-media`, `product-images` and `shop-hero-images` used to
> let any `authenticated` user insert/update/delete, on the old assumption that
> "authenticated = staff". Destiny One sign-in creates Auth users for members,
> so those policies were dropped; every upload already goes through an admin
> API route using the service client. Public read policies are unchanged.

> **Free items: one per person** (migration `20261020_01_shop_free_item_limit`).
> A product or variant priced at 0 is a free item, and each customer gets one,
> ever. The shop is guest checkout, so "customer" means the lower-cased email.
> `shop_free_item_claims` (email primary key, `order_id`, service-only RLS) holds
> the claims. `buildPendingOrder` turns away a basket with more than one free
> unit or an email that already has a claim. A basket of only the free item has
> nothing to pay, and nothing would otherwise stop the same person using a new
> made-up address each time. So `POST /api/store/checkout` leaves that order
> pending, emails a 6-digit code to the address (`startFreeItemCheck`) and
> returns `{ verifyEmail, orderNumber, ticket }`; the checkout page asks for the
> code and `POST /api/store/checkout/confirm` takes the claim (the unique key
> stops two racing checkouts) and completes the order (`completeFreeOrder`). The
> ticket is the sealed, stateless kind from `lib/destinyOne/emailChange.ts`:
> one order, one address, 15 minutes. A paid
> order carrying a free item takes the claim in `finalizeOrderPaid`. The basket
> (`lib/cart-store.ts`) caps free units at one for display. To let someone have
> another free item, delete their row from `shop_free_item_claims`.

**Used By:** `/shop` storefront, `/admin/store` CRUD, `POST /api/store/checkout`, `POST /api/webhooks/stripe`. `description` is HTML written via the shared `RichTextEditor` (same component used for posts/training) — the admin editor no longer has a markdown Write/Preview toggle, and the public product page renders it with `dangerouslySetInnerHTML` (no markdown fallback).

---

#### 19. **shop_hero_slides** (Shop hero)
**Purpose:** Dynamic, admin-editable hero at the top of `/shop`. Multiple active slides auto-rotate (crossfade) on the storefront; with no active slides the shop shows its static "The Destiny Store" masthead. Migration: `supabase/migrations/20260710_shop_hero.sql`.

```sql
CREATE TABLE shop_hero_slides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  active boolean NOT NULL DEFAULT true,
  heading text, subheading text,
  cta_text text, cta_link text,
  image_url text, image_path text,      -- storage path in shop-hero-images bucket
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
-- RLS: single "service only" policy (like the shop tables). Public storefront
-- reads active slides via lib/shop.server.ts → getActiveShopHeroSlides().
-- Storage: public `shop-hero-images` bucket for hero backgrounds (WebP).
```

**Used By:** `/shop` storefront (`components/shop/ShopHero.tsx`), `/admin/store/hero` CRUD.

---

#### 20. Base-schema & legacy tables (`supabase/schema.sql`)

`supabase/schema.sql` defines the original **base-schema** tables that predate the migration-per-feature workflow. They still exist in the live database (and are recreated by a fresh rebuild), but are **not read by the current Next.js app** — the live site serves sermons directly from the YouTube Data API (`lib/youtube.ts`), so these DB tables are effectively legacy/service-only and are populated (if at all) by external tooling rather than the web app:

| Table | Shape (key columns) | Status |
|-------|---------------------|--------|
| `sermons` | `id`, `title`, `date`, `podcast_*`, `youtube_video_id`, `summary`, `summary_points` (jsonb), `transcript` | Legacy sermon catalogue — app now reads from YouTube API, not this table |
| `sermon_transcripts` | `sermon_id` (→ sermons), `segments` (jsonb), `status` | Legacy per-sermon transcript segments |
| `sermon_link_suggestions` | `podcast_guid`, `youtube_video_id`, `status` | Legacy podcast↔YouTube link matching |
| `ai_reports` | `sermon_id`, `issue_type`, `name`, `email`, `description` | Legacy "report an issue" submissions |
| `auth_users` | `email` (unique), `last_login` | Legacy auth bookkeeping (current auth is Supabase Auth) |
| `admin_users` | `username`, `password_hash` | Legacy admin credentials (current admin auth is Supabase Auth) |

All base-schema tables have RLS enabled with a deny-all `"service only"` policy (see the `do $$ … $$` block at the foot of `schema.sql`, codified for rebuilds by `supabase/migrations/20260711_rls_harden_base_tables.sql`). The service/secret key bypasses RLS; the public anon key gets nothing.

**Orphaned Studio tables:** `studio_assets` and `studio_components` were created by `supabase/migrations/20260514_studio_v2_schema.sql` for an experimental page/Studio builder. The builder was later removed, but `20260711_06_remove_page_builder.sql` only drops `builder_pages` / `builder_templates` / `builder_media` — the two `studio_*` tables were **never dropped**, so they still exist in the database (RLS service-only) as dead schema. They are unused by the app.

---

All tables have RLS enabled. Access rules:

| Table | Public Read | Authenticated Read | Service Role | Purpose |
|-------|-------------|-------------------|--------------|---------|
| redirects | Yes | - | Yes | Public navigation |
| site_banner | Yes | - | Yes | Show on every page |
| page_content | - | - | Yes | Protect sensitive values |
| contact_messages | - | - | Yes | Protect submissions |
| hire_enquiries | - | - | Yes | Protect submissions |
| alpha_events | Yes | - | Yes | Public event dates |
| featured_course | - | - | Yes | Featured course setting (read via server component) |
| site_popup | - | - | Yes | Protect pop-up content |
| nfc_tiles | Yes | - | Yes | Public tiles on /nfc (read via server component) |
| link_pages / link_blocks | Yes | - | Yes | Published pages and their active blocks (read via server component) |
| link_form_submissions | - | - | Yes | Form responses — personal data, deny-all "service only" |
| hr_* (staff, leave, reviews, docs) | - | - | Yes | Sensitive HR data |
| jobs | Yes | - | Yes | Public listings |
| job_applications | - | - | Yes | Protect applications |
| service_status | - | - | Yes | Service health / Smart Search kill-switch (service-role only) |
| status_incidents | - | - | Yes | Status page incidents: outage / amber alert (`degraded`) / maintenance, affected component ids, resolved_at, long_outage_alerted_at, author_name (poster's admin profile name, shown as the notice heading). Public SELECT (published on the status page), service-role writes |
| status_incident_updates | - | - | Yes | Timeline updates per status incident, each with author_name (public SELECT, service-role writes) |
| posts | - | - | Yes | Freeform pages (public read via server components) |
| training_categories / training_subgroups / training_folders / training_posts | - | - | Yes | /training resource library (public read via server components; sub-group passwords hashed) |
| products / product_variants | - | - | Yes | Shop catalogue (public read via server components) |
| orders / order_items | - | - | Yes | Store orders (written by Stripe webhook) |
| shop_free_item_claims | - | - | Yes | One free item per customer email (written by checkout) |
| shop_hero_slides | - | - | Yes | Editable /shop hero (public read via server components) |
| sermons / sermon_transcripts / sermon_link_suggestions / ai_reports / auth_users / admin_users | - | - | Yes | Base-schema legacy tables (deny-all "service only"; not read by the app) |
| studio_assets / studio_components | - | - | Yes | Orphaned Studio-builder tables (never dropped; unused) |
| engagement_events | - | - | Yes | Click analytics across shortlinks / nfc / links (deny-all "service only"; read via `security definer` rollup RPCs) |
| ip_reputation_ranges | - | - | Yes | VPN/Tor/datacenter/Apple-Private-Relay CIDR ranges (deny-all "service only"; read only by the `before insert` trigger on `engagement_events`) |

#### 23. **audit_log / audit_reports**

**Purpose:** One row for every change an admin makes, and the weekly AI report
written over them. This is the record behind `/admin/audit` — "who added that to
the store", "who gave them Super Admin", "what did we delete last month".

```sql
create table audit_log (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),

  actor_id     uuid,                          -- deliberately NOT an FK (see below)
  actor_email  text,
  actor_roles  text[] not null default '{}',  -- what they held *at the time*

  action       text not null,                 -- create | update | delete | upload |
                                              -- approve | reject | moderate |
                                              -- revalidate | login | logout
  section      text not null,                 -- store | hr | posts | training | …
  entity       text not null,                 -- "product", "leave request"
  entity_id    text,
  entity_label text,                          -- "Faith Hoodie", captured at the time

  summary      text not null,                 -- one plain-English sentence
  changes      jsonb,                         -- { field: { from, to } }
  metadata     jsonb,                         -- anything that isn't a field change

  method       text,  path text,  ip text,  user_agent text
);

create table audit_reports (
  id           uuid primary key default gen_random_uuid(),
  period_start timestamptz not null,
  period_end   timestamptz not null,
  headline     text,
  body         text not null,                 -- markdown, written by the model
  stats        jsonb not null default '{}',   -- counted in code, not by the model
  entry_count  integer not null default 0,
  emailed_to   text[] not null default '{}',
  created_at   timestamptz not null default now()
);
```

**Why a table rather than server logs.** The question people ask names a *thing*
("who added the Faith Hoodie"), and answering it needs the actor as a person, the
entity by its name, and the fields that moved. None of that survives in a request
log, and Supabase's own logs are short-retention anyway.

**No foreign key on `actor_id`.** Removing someone's admin login is itself one of
the things this table exists to record; `on delete cascade`/`set null` would erase
their history at exactly the moment it matters. The email is denormalised for the
same reason, and the roles are a snapshot so "they were a Store Admin when they
did this" stays true after their access changes.

**Every entry is a sentence first.** `summary` is what the search box matches and
the only thing the AI reads; the structured columns exist for filtering and for
the detail view. Call sites write that sentence by hand — see the entity/label
conventions in `lib/audit.server.ts`.

**Secrets never get in.** Everything routes through `sanitiseValue()` in
`lib/audit.ts`, which redacts any field whose name contains password/token/secret
(so `password_hash` is caught as well as `password`), clips long values, and
summarises big nested arrays. HR call sites additionally pass `redactFields` for
free text like leave reasons and one-to-one notes: *that* they changed is
recorded, what they say is not — the same instinct that keeps HR out of the ⌘K
search.

**Append-only in practice.** Nothing in the app updates or deletes a row except
the retention purge at the end of the weekly cron (`AUDIT_RETENTION_DAYS`,
default 365).

**Used By:**
- `lib/audit.server.ts` — `recordAudit()`, the only writer
- `app/api/admin/audit/*` — list, ask, reports (Super Admin only)
- `app/api/cron/audit-weekly-report` — writes `audit_reports`, runs the `audit_log` purge and `purge_old_notifications()`
- `app/admin/audit/page.tsx` — the console

---

#### 24. **engagement_events** (click analytics — storage layer)

**Purpose:** One row every time someone follows something the church published,
across three surfaces that are really the same act arriving by three routes: a
shortlink redirect (`destinytees.uk/<slug>`), a tap on a `/nfc` seat-back tile,
and a press on a `/links` Next Steps card. It answers the question print has
never been able to answer — "did the Alpha flyer work?" — because a redirect
renders no HTML, so Vercel Analytics never sees the hop.

> **Status: live.** Every consumer named below now exists: `app/[slug]/page.tsx`
> records a redirect hit via `after()`, `POST /api/track` records `/nfc` and
> `/links`, `/admin/analytics` (Site Admin + Super Admin) reads it through
> `GET /api/admin/analytics`, and `/api/cron/analytics-anonymise` runs nightly
> at 03:00 via `vercel.json`. The table was landed a few commits ahead of the
> pages that read/write it so the schema was stable before anything was built
> against it — see the migration's own header comment for the full reasoning.

```sql
create table engagement_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),

  source       text not null,          -- 'redirect' | 'nfc' | 'links' (text, not
                                        -- an enum: a 4th surface is an app change)
  target_key   text not null,          -- the slug / nfc_tiles id / /links href
  target_label text,                   -- human name captured at click time, so a
                                        -- rename or delete doesn't rewrite history
  redirect_id  uuid references redirects(id) on delete set null,  -- NOT cascade

  -- Where from (Vercel x-vercel-ip-* headers, read in the handler)
  country text, region text, city text,
  referrer_host text, referrer_url text,
  utm_source text, utm_medium text, utm_campaign text,
  src_tag text,                         -- ?s= — qr | nfc | print | social

  -- What on (parsed from the UA in lib/botDetect.ts)
  device text, os text, browser text, user_agent text,

  is_bot boolean not null default false,-- flagged, never dropped (link-preview crawlers)

  -- Who (pseudonymous)
  ip               text,                -- nulled in place after 90 days
  ip_anonymised_at timestamptz,
  visitor_hash     text                 -- sha256(ip|ua|salt), OUTLIVES the raw IP
);
```

**One table for three surfaces, aggregated in Postgres.** Same act, same index
strategy, one purge job, one query. Reads go through two `security definer`
functions — `engagement_rollup()` returns the whole `/admin/analytics` page in
one RPC (totals, daily timeseries bucketed in `Europe/London`, and top-N
breakdowns by source/target/country/referrer/device/browser/src-tag), and
`engagement_top()` does one dimension. `engagement_top` checks `p_column`
against a **fixed allowlist** before interpolating it — the function is
`security definer`, so an unchecked identifier would be an injection point
reachable from the admin API. Both are `revoke`d from `public` and granted only
to `service_role`. Aggregating in SQL (not the JS facet-scan the audit log uses)
because here the numbers *are* the product — an approximate click count is a
wrong click count.

**`visitor_hash` deliberately outlives the raw IP.** Uniques are counted from
the hash, so `engagement_anonymise_ips()` (a nightly job that `UPDATE`s `ip` to
null after `ANALYTICS_IP_RETENTION_DAYS`, default 90) ages out the only
personal-data column without retroactively collapsing last quarter's visitor
numbers — which counting `distinct ip` would have done. The row keeps counting;
it just stops being personal data. Caveat baked into the design: on a Sunday the
whole congregation shares the church WiFi's single NAT IP, so this under-counts
`/nfc` uniques — taps are the honest metric there.

**Bots flagged, never dropped.** A shortlink posted in a WhatsApp group is
fetched once per member by the preview crawler; deleting those rows would make a
popular link look broken with nothing to explain why, so they are written with
`is_bot = true` and the page hides them by default.

**Indexes** are all `(column, created_at desc)` — filter and ordering served by
one scan, same shape as `audit_log` — plus a partial `where is_bot = false`
index for the default bots-excluded view.

**RLS:** deny-all `"service only"` policy, same as `audit_log`. Note `redirects`
itself is publicly readable; this log of who followed them is not.

**Used by:**
- `lib/engagement.server.ts` — `recordEngagement()`, the only writer
- `app/[slug]/page.tsx` (redirects, via `after()`) and `app/api/track/route.ts` (nfc/links beacon)
- `app/api/admin/analytics/route.ts` (`engagement_rollup` RPC) + `app/admin/analytics/page.tsx` — Site Admin / Super Admin
- `app/api/cron/analytics-anonymise/route.ts` — the nightly IP-anonymise job, `0 3 * * *`

**`ip_category` column** (added by `20260828_ip_reputation.sql`, see §24b below) — a second,
independent signal from `is_bot`: not "is this a machine", but "is this connection routed
through something that isn't the visitor's own network". Set once, at write time, by a
`before insert` trigger, so it's correct regardless of which of the two write paths inserts
the row.

---

#### 24b. **ip_reputation_ranges** (VPN / Tor / datacenter / Apple Private Relay)

**Purpose:** The CIDR range lists behind `engagement_events.ip_category`. Four public sources,
refreshed weekly:

| Category | Rows (approx.) | Source |
|---|---|---|
| `tor` | ~1,400 | torproject.org's official bulk exit list |
| `vpn` | ~11,000 CIDRs | X4BNet `lists_vpn` — known commercial VPN netblocks |
| `datacenter` | ~43,000 CIDRs | X4BNet `lists_vpn` — cloud/hosting, "not an eyeball network" |
| `apple_private_relay` | ~290,000 CIDRs | Apple's own published iCloud Private Relay egress ranges |

```sql
create table ip_reputation_ranges (
  cidr       cidr not null,
  category   text not null check (category in ('tor','vpn','datacenter','apple_private_relay')),
  source     text not null,
  batch_id   uuid not null,          -- every refresh writes one batch_id, then
                                      -- deletes anything from the same source
                                      -- left over from the previous batch
  created_at timestamptz not null default now(),
  primary key (category, source, cidr)
);
-- GiST index (via the bundled btree_gist extension) for "which range contains
-- this IP" containment lookups — a btree can't do that efficiently.
```

**~345,000 rows sounds large as a download; it's trivial as a Postgres table** — a few MB with
its index. Deliberately not collapsed to parent supernets, which would throw away Apple's
published precision for no real storage or query-time saving.

**License note:** X4BNet's `lists_vpn` repository has no `LICENSE` file. Its README invites
contribution and the list exists for exactly this kind of defensive/detection use, but nothing
formalises reuse terms. Used here for internal tagging only — the ranges are never
re-published or served back out.

**The tagging trigger** (`engagement_events_tag_ip_category()`, `before insert` on
`engagement_events`) picks, in order: **Apple Private Relay wins over a coincidental
VPN/datacenter match** — it's the benign, extremely common explanation (default-on for
iCloud+ subscribers), and "Private Relay" is a far more useful label than "VPN" for a click
that's almost certainly a real congregation member's phone. Otherwise the **most specific
(smallest) matching CIDR** wins. A lookup failure falls back to `null` rather than failing the
insert — same "never break the thing the visitor was doing" rule `recordEngagement()` follows.

**Flag, never block.** Same instinct as `is_bot`, applied to a different axis: a VPN or Tor
connection with an ordinary browser UA is very likely still a real person, just a
privacy-conscious one, so this never rejects a click or reclassifies `is_bot`. A datacenter IP
with an ordinary UA is a stronger automation signal than the UA alone, but even that is
surfaced as a tag on `/admin/analytics`'s "Connection" card, not acted on automatically.

**Refresh** — `app/api/cron/ip-reputation-refresh/route.ts`, weekly (`0 5 * * 1`, Monday
05:00). Same `CRON_SECRET` fail-closed pattern as every other cron here. Fetches all four
lists, chunks them (~10,000 rows), and `upsert`s through the existing service-role Supabase
client — no new dependency, at the cost of ~35 round trips for the largest list rather than
one bulk load; irrelevant at once-a-week cadence. Each source is fetched and loaded
independently, so one being temporarily unreachable doesn't stop the other three refreshing.
`maxDuration = 300`.

**RLS:** deny-all `"service only"`, same as every other table in this feature. Only the
`security definer`-free trigger function (running as the inserting role, i.e. the service
role via `recordEngagement()`) and the refresh cron's service client ever touch it.

**Advisor follow-up** (`20260828_02_ip_reputation_advisor_fixes.sql`) — `get_advisors` found
three issues after `20260828_ip_reputation.sql` shipped, all fixed in this second migration:
1. **The real one.** `revoke all on function ... from public` in the first migration did
   *not* revoke `anon`/`authenticated`'s EXECUTE on `engagement_rollup`, `engagement_top` and
   `engagement_anonymise_ips` — Supabase grants EXECUTE on a newly created function directly
   to those two roles at creation time, not via the `PUBLIC` pseudo-role, so revoking from
   `PUBLIC` is a no-op against them. This left all three callable by anyone unauthenticated
   via `/rest/v1/rpc/<name>`, `engagement_anonymise_ips` included — a data-mutating RPC.
   Fixed with an explicit `revoke execute on function ... from anon, authenticated`.
2. `engagement_events_tag_ip_category()` was missing `set search_path`, unlike every other
   function in this feature.
3. `btree_gist` was installed into `public` instead of this project's `extensions` schema.
   Relocated in place with `alter extension btree_gist set schema extensions` — not
   drop-and-recreate, which would have cascade-dropped `ip_reputation_ranges_cidr_idx`.

Both migrations are applied to production; `get_advisors` is clean on all of them.

---

#### 25. **design_tickets / design_ticket_deliverables / design_ticket_events**

The design request queue (`/portal/design/request` → `/admin/design`). Someone asks the design
team for a poster, a designer claims it, works it, uploads the finished file, and the
requester downloads it or asks for changes.

**Intake is closed until Summer 2027** along with the rest of the staff portal
(`lib/portalStatus.ts`): `submitDesignRequest` refuses every submission and the
admin queue's "Request form" button reads "Request form coming Summer 2027". Tickets
already in the queue, and requesters' `/design-request/[token]` tracking links, keep working.

```sql
-- A uuid pk so tickets aren't enumerable, plus a separate sequence for the
-- human reference: "DT-0007" is what gets said out loud and put in a subject line.
create sequence design_ticket_ref_seq start 1;

create table design_tickets (
  id                     uuid primary key default gen_random_uuid(),
  ref                    integer not null unique default nextval('design_ticket_ref_seq'),
  title                  text not null,
  brief                  text not null,
  category               text not null default 'other'
                           check (category in ('social','print','apparel','signage','web','video','other')),
  needed_by              date,
  specs                  text,
  -- Never anonymous: the public form always collects both.
  requester_name         text not null,
  requester_email        text not null,
  requester_phone        text,
  -- Set from the session, never from the form.
  requester_auth_user_id uuid,
  requester_staff_id     uuid references hr_staff (id) on delete set null,
  requester_verified     boolean not null default false,
  priority               text not null default 'normal'
                           check (priority in ('normal','fast_track')),
  status                 text not null default 'open'
                           check (status in ('open','claimed','in_progress','delivered',
                                             'changes_requested','closed','cancelled')),
  revision               integer not null default 1,
  assignee_email         text,
  assignee_name          text,
  assignee_auth_user_id  uuid,
  assigned_at            timestamptz,
  share_token            text not null unique default encode(gen_random_bytes(16), 'hex'),
  playbook_board_token   text,
  delivered_at           timestamptz,
  closed_at              timestamptz,
  resolution_note        text,
  requester_ip_hash      text,          -- sha256(ip + salt), throttling only
  last_activity_at       timestamptz not null default now(),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Metadata only — the bytes live elsewhere, keyed by storage_kind:
--   'supabase' → a file in the private design-deliverables bucket (file_path)
--   'link'     → a Drive/Playbook share URL the designer pasted (link_url); we
--                own no bytes at all
--   'playbook' → a legacy Playbook asset (playbook_asset_token); the original
--                delivery mechanism, kept working for existing rows only
create table design_ticket_deliverables (
  id                   uuid primary key default gen_random_uuid(),
  ticket_id            uuid not null references design_tickets (id) on delete cascade,
  revision             integer not null default 1,
  storage_kind         text not null default 'playbook'
                         check (storage_kind in ('playbook','supabase','link')),
  playbook_asset_token text,               -- 'playbook' rows only
  file_path            text,               -- 'supabase' rows: object key in the bucket
  link_url             text,               -- 'link' rows: the pasted share URL
  link_provider        text check (link_provider is null
                         or link_provider in ('drive','playbook','other')),
  file_name            text not null,
  mime_type            text,
  size_bytes           bigint,
  uploaded_by_email    text,
  -- Requester-confirmed deletion: set once by the requester's own confirm
  -- action, read by the purge cron. Never set by an admin.
  confirmed_at         timestamptz,
  confirmed_by_email   text,
  created_at           timestamptz not null default now(),
  -- Exactly one storage backing is populated per row.
  constraint design_ticket_deliverables_storage_shape check (
    (storage_kind = 'playbook' and playbook_asset_token is not null and file_path is null and link_url is null) or
    (storage_kind = 'supabase' and file_path is not null and playbook_asset_token is null and link_url is null) or
    (storage_kind = 'link'     and link_url is not null and playbook_asset_token is null and file_path is null)
  )
);

-- Private Supabase Storage bucket for image/PDF deliverables (50MB cap,
-- image/* + application/pdf only). Private: reached only through server-minted
-- signed URLs, no storage.objects policies (the service role bypasses RLS),
-- matching hr-documents and every other private bucket here.
--   bucket: design-deliverables
--
-- Partial index on confirmed_at (where confirmed_at is not null) so the daily
-- purge cron sweeps only confirmed rows.

-- Status history and messages in ONE append-only table, not two.
create table design_ticket_events (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references design_tickets (id) on delete cascade,
  kind        text not null check (kind in ('status','note','change_request')),
  actor_type  text not null default 'system'
                check (actor_type in ('requester','designer','system')),
  actor_name  text,
  actor_email text,
  from_status text,
  to_status   text,
  body        text,
  is_internal boolean not null default false,
  created_at  timestamptz not null default now()
);
```

**RLS:** all three are deny-all (`using (false) with check (false)`), reached only through
service-role routes. `design_set_updated_at()` pins `search_path = ''`, matching
`hr_set_updated_at` and `shop_set_updated_at`.

**Why one events table rather than a comments table and a status-history table.** It lets
the admin panel and the requester's page render from a single ordered query, and it makes
"changes requested" one row that is simultaneously the note and the transition — rather than
a comment that has to be correlated with a status change by timestamp. `is_internal`
defaults to `false` so forgetting the flag over-shares nothing the requester couldn't
already see on their own ticket.

**Why `revision` is on the ticket and stamped onto deliverables.** A change request bumps
`design_tickets.revision`; the next upload is stamped with the new number and gets its own
row (a distinct file or link). Nothing is ever overwritten, so "what did I approve in round
1" stays answerable — which is the entire point of having a revisions workflow.

**Why requester-confirmed deletion.** A deliverable the requester has downloaded and
confirmed ("I have this, you can delete it") doesn't need to sit in storage forever. The
confirm action stamps `confirmed_at`; the daily purge cron
(`/api/cron/design-deliverables-purge`) deletes the underlying file and the row once it has
sat for at least 48 hours — a floor, not an exact deadline, since the cron runs once a day
(real-world 48–72h). The floor gives the requester room to notice a corrupt download or
grab it again on another device. `'link'` deliverables are excluded: they own no bytes of
ours, so there is nothing to schedule.

**Why the assignee is an email, not a foreign key.** A designer is an `admin_roles` row, and
`admin_roles` has no target worth pointing at from here. Same reasoning as the old
`media_photos.reviewed_by`.

**Used by:** `app/design-request/[token]` (public tokenised tracker), `app/portal/design/request`
(staff-only form), `app/admin/design/*` (queue and detail), `app/portal/design` (staff),
`app/api/admin/design/**`, `app/api/design-request/**`, `app/api/portal/design`,
`lib/designTickets.ts`, `lib/designTickets.server.ts`, `lib/designEmail.ts`.

---

#### 26. **speaker_overrides** (sermon speaker corrections)
**Purpose:** An AI/human-corrected speaker per YouTube video id, overriding the regex parse in `lib/sermonTitle.ts`. The sermons feature is otherwise deliberately "no DB" (it reads straight from the YouTube Data API); this table is the one small, deliberate exception — same pattern as `admin_roles`. Migration: `supabase/migrations/20260912_02_speaker_overrides.sql`.

```sql
CREATE TABLE speaker_overrides (
  video_id text PRIMARY KEY,
  speaker text,                                   -- NULL = *confirmed* "no individual speaker"
  reviewed_by text NOT NULL DEFAULT 'ai',
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: Service role only (deny-all "service only" policy, same as every other table)
```

**Why it exists.** `lib/sermonTitle.ts` parses a speaker out of the YouTube title by regex, which is right for today's well-formatted titles but produces noise on years of inconsistent older ones (`"22.03.20"`, `"FULL SERVICE"`, `"DESTINY CHURCH LIVE!"`). An AI review (`lib/speakerReview.server.ts`, triggered from `/admin/sermons`) reads each video's title + description and stores a correction here when it disagrees — without ever touching YouTube itself.

**The null distinction is load-bearing.** A row with `speaker = NULL` is a *confirmed* "no individual speaker" (e.g. a child-dedication service, a worship-only clip). That is different from **no row at all**, which means nobody has reviewed this video yet. So an override only ever replaces a value, never silently blanks a perfectly good regex-parsed speaker that just hasn't been looked at.

**Read it through the wrapper.** Every video-serving path reads through `lib/speakerOverrides.server.ts` rather than `lib/youtube.ts` directly, so a correction takes effect everywhere at once; `lib/youtube.ts` itself stays a pure YouTube API client with no Supabase dependency.

**Used By:** `lib/speakerOverrides.server.ts` (read wrappers), `lib/speakerReview.server.ts` (writes), `app/api/admin/sermons/review-speakers`, `components/admin/SpeakerReviewPanel.tsx`.

---

#### 27. **sermon_series** (playlist-backed sermon series)
**Purpose:** A YouTube playlist id curated as a sermon "series", filterable on `/sermons`. Same "no DB" exception as `speaker_overrides` above — only the playlist id is stored; title, description and video membership are always read live from YouTube through `lib/sermonSeries.server.ts`. Migration: `supabase/migrations/20260920_01_sermon_series.sql`.

```sql
CREATE TABLE sermon_series (
  playlist_id text PRIMARY KEY,
  added_by text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: Service role only (deny-all "service only" policy, same as every other table)
```

**Why it exists.** Speaker sorting/filtering was removed from `/sermons` in favour of series, sourced from YouTube playlists an admin curates in `/admin/sermons`. Rather than duplicate a playlist's title/description into Postgres (which would drift from YouTube), only the id is persisted — `lib/sermonSeries.server.ts` resolves it against the YouTube Data API (`playlists.list` for the snippet, `playlistItems.list` for membership) on every read, the same live-fetch philosophy the rest of the sermons feature uses.

**Used By:** `lib/sermonSeries.server.ts` (reads), `app/api/admin/sermons/series` and `app/api/admin/sermons/series/[id]` (writes), `components/admin/SeriesManager.tsx`, `app/sermons/page.tsx` → `components/sermons/SermonGrid.tsx` (the public Series filter).

---

#### 28. **notifications / notification_reads** (admin notification center)
**Purpose:** The data behind the admin **notification bell** — one row per inbound event a section's admins should see (new order, new job application, new design ticket, prayer request, contact message, leave request). Migration: `supabase/migrations/20260922_02_notifications.sql`.

```sql
CREATE TABLE notifications (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at   timestamptz NOT NULL DEFAULT now(),
  section      text NOT NULL,               -- e.g. "store", "hr", "design"
  kind         text NOT NULL,               -- e.g. "order", "application", "ticket"
  entity_id    text,                         -- the source row's id, as text
  entity_label text,
  summary      text NOT NULL,                -- one plain sentence: "New order #1042 from Jane Doe"
  href         text NOT NULL,                -- admin deep link, e.g. /admin/store/orders?open=<id>
  roles        text[] NOT NULL,              -- AdminRole values this notification is relevant to
  metadata     jsonb
);

CREATE TABLE notification_reads (             -- per-admin read state (several admins share one notification)
  notification_id bigint NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  auth_user_id    uuid   NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, auth_user_id)
);

-- RLS: both tables are deny-all ("service only") — the API routes always go
--      through createServiceClient(). Indexes: notifications(created_at desc),
--      GIN(roles); notification_reads(auth_user_id).
```

**Read state is per-viewer, not per-notification.** Several admins share the same
source tables, so "read" is a fact about `(notification, viewer)`, which is why it
lives in its own `notification_reads` table rather than a column on `notifications`.

**Delivery uses Realtime Broadcast, not Postgres Changes.**
Opening Postgres Changes on `notifications` would need an authenticated SELECT
policy straight on the table — exactly the class of mistake to avoid. Instead the service-role insert path calls
`admin_notify_emit(topic, event, payload)` (a `SECURITY DEFINER` wrapper over
`realtime.send`) to push the row onto a **private Broadcast topic** named
`admin-notifications:<role>`, one per `AdminRole`. A notification for
`['store_admin']` is broadcast to `admin-notifications:store_admin` **and always**
`admin-notifications:super_admin` — mirroring how a Super Admin's route access
bypasses every `ROUTE_RULES` entry. A `realtime.messages` SELECT policy
(`admin_notifications_receive`) only lets a signed-in admin receive a topic for a
role they actually hold, gated by `admin_has_role(text)` (also `SECURITY DEFINER`,
because `admin_roles` is deny-all). There is no insert policy — the browser never
posts to the topic, only the service key does.

**Retention.** `purge_old_notifications()` deletes notifications (and, via cascade,
their read-receipts) older than **60 days**, called from the weekly audit cron
(`/api/cron/audit-weekly-report`) alongside the existing `audit_log` purge.

**Used By:** `lib/notify.server.ts` (`recordNotification()`, the one writer — called
alongside, never in place of, each submission's existing insert/email logic, and
never throws), `lib/useNotifications.ts` (the client Realtime hook),
`components/admin/AdminNotificationBell.tsx` (the bell in `AdminHeader`),
`app/api/admin/notifications` + `/[id]/read` + `/read-all` (feed and read state).
Call sites: new order (`lib/checkout.server.ts`), job application (`app/jobs/actions.ts`),
design ticket (`app/portal/design/request/actions.ts`), contact message (`app/contact/actions.ts`), leave
request (`app/api/portal/leave`).

---

#### 29. **d1_*** (Destiny One — members' group messaging)
**Purpose:** The data behind Destiny One, the Expo app (`apps/destiny-one`): WhatsApp-Communities-style
messaging — a **community** holds an **Announcements** group everyone is in (admins post) plus
department **sub-groups**. Migration: `supabase/migrations/20260926_01_destiny_one.sql`.

| Table | Holds |
|---|---|
| `d1_members` | One row per app account. `auth_user_id` (nullable — set null when the account is deleted), `first_name` / `last_name` (the member can change these themselves via `PATCH /me`; `name_edited_at` records that; `name_change_log` holds the timestamps that the 2-per-30-days limit counts) and `display_name` (always `first last` — the `d1_members_sync_names` trigger derives it from first/last, or splits it into first/last when older code such as the ChurchSuite sync, invites, erasure or staff edits write only `display_name`). Once a member edits their name, the ChurchSuite re-sync no longer overwrites it, `churchsuite_contact_id` / `churchsuite_child_id` / `churchsuite_user_id`, **`adult_on`** (the 18th birthday — the full date of birth is never stored), `status` (`pending`/`active`/`suspended`/`deleted`), `roles` (`admin`, `cg_leader`, `senior_leader` — see part 8) |
| `d1_consents` | Which version of `privacy` / `terms` / `chat_review_notice` a member accepted, when |
| `d1_communities`, `d1_community_members` | Communities and who is in them (`admin`/`member`) |
| `d1_groups` | `kind` (`announcements`/`group`/`assistant`, see part 18), `owner_id` (assistant chats only), `department`, `state` (`active`/`frozen`/`archived`), `freeze_kind` (`auto`/`manual`), `frozen_reason` |
| `d1_ministries` | The ministries a chat can be linked to (Production, Worship...), changed in the database: there is no admin page for it. `active = false` hides one from the picker; never deleted |
| `d1_group_members` | Membership incl. history (`left_at` kept, so a review can see who was present when), `last_read_message_id`, `muted_until`, `archived_at` (per-person chat archive: hides + silences the chat for that member only), `locked_at` (per-person Lock chat: Face ID to open in the app, and that member's pushes for it say "New message" with no sender or text) |
| `d1_messages` | `body` (sealed ciphertext, see part 10; 4000 characters before sealing), `reply_to`, `attachment_id`, `content` (jsonb: a poll, whose question and option labels are sealed, or an event snapshot taken at send time), soft-delete `deleted_at`/`deleted_by`. Immutable except the delete stamp |
| `d1_message_terms` | The blind search index (part 10): keyed hashes of every prefix of every word in a body, per group. No plaintext |
| `d1_message_edits` | Part 11: the text an edit replaced (sealed), one row per edit, for the safeguarding transcript. Deny-all RLS; removed with its message by the purge |
| `d1_composed_layout_prefs` | DestinyAI composed layouts (V2, migration 20261219_01): per member, `adult_opted_out` (18+ is opt-out) and `minor_opt_in_by` self/guardian (under-18s are opt-in). Deny-all RLS |
| `d1_composed_layouts` | Every layout DestinyAI composed, accepted or rejected (spec sealed, reasons), per message, for the safeguarding transcript. Deny-all RLS; removed with its message. `d1_settings` gains `composed_layouts_enabled` (off) and `composed_layouts_minor_consent` (default self; guardian/either/null possible) |
| `d1_pins` | Part 13: pinned messages per group (who pinned, when). At most 3; deny-all RLS |
| `d1_poll_votes` | One row per (poll message, member, option). Written only by `d1_vote()`, which enforces single choice and current membership and broadcasts `poll_vote` (with `groupId`) |
| Bible: `d1_bible_passages`, `d1_bible_versions`, `d1_bible_votd`, `d1_messages.verse_ref`, `d1_settings.bible_id` | The Bible connection (1.1, migration `20261113_01_destiny_one_bible.sql`). `bible_id` is the church's default version (YouVersion Platform id, **113 = NIV UK**, changed at Admin → Destiny One → Settings). `verse_ref` is a message's verse card: sealed `{"passageId","bibleId"}` of its first reference (constraint `d1_messages_verse_ref_sealed`); only the reference is stored with the message, never the words. The three `d1_bible_*` tables are caches (deny-all RLS, service role only): passage words for everyone (kept `D1_BIBLE_CACHE_HOURS`, 24 by default, **to be set from the publisher's licence**), each version's name and copyright line (a week), and which passage is the verse of the day per UK date. Bible text is reference material, not member data, so it isn't sealed. **Apply before deploying**: message reads select `verse_ref` |
| `d1_join_requests`, Discover columns on `d1_groups` | Discover groups (1.3, migration `20261112_02_destiny_one_discover_groups.sql`). `d1_groups` gains `discoverable`, `discover_blurb` (140), `meeting_day` (1 = Monday), `meeting_area`, and **`u18_suitable`** (+ `u18_marked_by/at`), which only a safeguarding admin sets (`d1_set_u18_suitable`, service role; no leader-facing function can). `d1_join_requests` (deny-all RLS): one pending per member per group, sealed note, status pending/approved/declined/withdrawn. **`d1_can_discover(member, group)` is the one test**: active member, in the group's community, an ordinary active discoverable group, and an adult unless `u18_suitable`. It gates the list (`d1_discover_groups`), asking (`d1_request_join`: 3 pending at a time, 30 days after a decline, "isn't open to join" for anything they shouldn't know about) and **approval again** (`d1_decide_join_request`, which adds them through `d1__join_group` so the 2-adult rule and auto-pause still apply). Taking the u18 mark away withdraws under-18s' waiting requests |
| `d1_prayer_requests`, `d1_prayer_taps` | Prayer requests (1.2, migration `20261112_01_destiny_one_prayer_requests.sql`). A request is a **message** with content `{"kind":"prayer","prayer":{"text": <sealed>}}` (constraint `d1_messages_prayer_sealed`), so it is sealed, reported, deleted and purged like any message. An insert trigger gives it a `d1_prayer_requests` row (`answered_at`, sealed `answer_update`); `d1_prayer_taps` is who tapped "I prayed". Both deny-all RLS, both cascade with the message. `d1_pray` (not your own request, current members, broadcasts `prayer_tap` with the **count only**), `d1_answer_prayer` (author only, once), `d1_prayer_summary_due` (opted-in authors and how many people prayed in 24 hours). `d1_members.prayer_summary` is the opt-in, off by default |
| `d1_messages` poll and schedule columns | `poll_closes_at` (deadline), `poll_closed_at` (when voting actually stopped), `scheduled_job_id` (the job that sent it; unique, so a repeated run never sends twice). Migration `20261110_03_destiny_one_poll_deadlines.sql`, which also replaces `d1_vote` (refuses a vote once a poll is closed or past its deadline: enforced in the database, not just hidden in the app), adds `d1_start_poll_deadline` (stamps the deadline and queues the `close_poll` job, one open job per poll), `d1_close_poll` (idempotent; returns who won; cancels a waiting deadline job; broadcasts `poll_closed`), `d1_post_scheduled_message` (`d1_post_message` tagged with its job; a repeat returns the same message with `created: false`) and `d1_cancel_job` (cancelled with a reason, never retried). **Apply before deploying**: message reads select the new columns |
| `d1_scheduled_jobs` | The scheduled jobs queue (1.2 foundation): things that happen at a set time, one row each (`kind`, `run_at`, `payload`, `status` pending/running/done/failed/cancelled, `attempts`). Deny-all RLS. `d1_claim_due_jobs()` hands out what is due once each (`FOR UPDATE SKIP LOCKED`; a job left running over 5 minutes is handed out again, up to 3 attempts), `d1_finish_job()` records done, a retry a minute or two later, or failed. Payloads that hold message text are sealed by the handler, never stored plain |
| `d1_reactions`, `d1_attachments` | Reactions; files in the private `d1-chat-media` bucket (images/PDF, 20 MB) |
| `d1_reports`, `d1_safeguarding_events` | The safeguarding queue |
| `d1_push_tokens` | Expo push tokens |
| `d1_sent_keys` | The app's own id for each message it sent (`member_id`, `client_id` → `message_id`), so "Try again" after a lost reply can't post twice. Written by `d1_post_message_once`, which wraps `d1_post_message` (migration `20261215_01_destiny_one_send_once.sql`). Service role only; rows go with their message |
| `d1_blocks` | Who has blocked whom (part 6). Hides the blocked person's messages and notifications for the blocker only |

**There is no phone column anywhere, by rule** (the safeguarding policy forbids phone numbers), and
`tests/sql/destiny-one.sql` fails if one is ever added.

**The rules are enforced in the database**, not the API, so no client and no route bug can get round
them:
1. **No 1:1 chats.** A group with fewer than 3 people is paused (read-only), never usable. `d1_create_group` still
   accepts any size (even just the creator, migration `20260929_05`; `d1_admin_create_group` likewise, `_06`): it inserts the group already `frozen`/`auto`
   with no safeguarding event, and it opens itself once it has 3 people including 2 adults.
2. **Only leaders create groups and communities** (any of `admin` / `cg_leader` / `senior_leader`,
   adults only). **Managing one you don't run** is narrower: Admins and Senior Leaders manage every
   group and community, a CG Leader only those they are an admin of (which includes any they create).
   `d1_manages_everything()` decides, through `d1_can_manage_group` / `d1_can_manage_community`
   (`20261223_02`; `managesEverything()` in the shared policy mirrors it).
3. **At least 2 verified adults in every group, always.** Evaluated at creation (paused if unmet), then by a *deferred*
   constraint trigger on `d1_group_members` (and on `d1_members` status/`adult_on` changes) that calls
   `d1_evaluate_group`: below 3 members or 2 adults → `frozen` (read-only) + a `d1_safeguarding_events`
   row; back above → unfrozen automatically. Leaving is never blocked (scoping doc D1: freeze + notify).
   "Adult" is `adult_on <= current_date`, so turning 18 needs no job; no `adult_on` = minor (fail safe).
   Group/community admins and leader roles must be adults.
4. **No E2EE, reviewable.** Deleted messages keep their body until the retention purge; messages
   can't be edited in place.
5. An account whose `auth.users.phone` is set can't be made `active`.

Safeguarding events are written into `notifications` for the `safeguarding_admin` role by a trigger and
broadcast on `admin-notifications:safeguarding_admin`, so they ring the existing admin bell.

**Functions** (all `SECURITY DEFINER`, `EXECUTE` revoked from `anon`/`authenticated` — service role
only; each takes the acting member explicitly): `d1_create_community`, `d1_add_community_members`,
`d1_remove_community_member`, `d1_create_group`, `d1_add_group_members`, `d1_remove_group_member`,
`d1_post_message`, `d1_delete_message`, `d1_react`, `d1_report_message`, `d1_set_manual_freeze`,
`d1_erase_member` (GDPR erasure: leave everything, anonymise to "Former member"), `d1_purge_expired`,
`d1_reconcile_all`, `d1_group_overview` (the chat list with unread counts in one query), plus
`d1_emit` (wraps `realtime.send`). Writes emit on private Broadcast topics `d1-group:<id>` and
`d1-member:<id>`; the `d1_receive` policy on `realtime.messages` (via `d1_can_receive`, the only
functions granted to `authenticated`) lets only current, active members receive them.

Also adds `admin_roles.safeguarding_admin` and redefines `admin_has_role()` to know it.

**Part 2 — `20260927_01_destiny_one_admin.sql`: staff verify people, not ChurchSuite.** Destiny wants
minimal reliance on ChurchSuite, so identity now comes from Destiny's own staff:
- **`d1_members`** gains `verified_at`, `verified_by`, `verification_source` (`invite` / `admin` /
  `churchsuite`), `declared_adult_on`, `request_note`, `request_submitted_at`. **New rule: nobody
  becomes `active` without a verification record.** `adult_on` is still the one field the 2-adult
  rule reads; staff set it — adult without a DOB → the verification date; under-18 with a DOB →
  their 18th birthday; under-18 without → null. `declared_adult_on` is what a person said about
  themselves in an access request: shown to the reviewer, **never read by any rule**.
- **`d1_invites`** — email, name, `is_adult`, optional `adult_on`, leader `roles`, `community_ids`,
  `status` (`pending`/`accepted`/`revoked`/`expired`), `expires_at`. One open invite per email.
  `d1_accept_invite(auth_user, email)` activates the member on sign-in with that email (the email
  one-time code proves ownership — no invite token) and joins the listed communities.
- **`d1_event_rsvps`** (`20261130_02`) — Going / Maybe on church events, keyed by ChurchSuite
  `series_key` + the occurrence's `starts_at` + `member_id`; `event_name` is a copy for the leader view and
  export. "Not going" is no row. Service role only. Removed when the member is erased (trigger on
  `d1_members.status` → `deleted`) and 30 days after the event (`d1_purge_past_rsvps`, run by the API).
- **Chat links** (`20261223_01`, 0.23.1): a chat is linked to one ministry (`d1_groups.ministry_id`), or one
  ChurchSuite Connect Group (`connect_group_id`, with its name kept in `connect_group_name`), or nothing, never both
  (`d1_groups_one_link`). A Connect Group has at most one chat that isn't archived. A ministry is only a label.
  People who are `active` in the Connect Group on ChurchSuite can join its chat themselves: the API checks
  ChurchSuite, then `d1_join_linked_chat` checks the rest. `d1_linked_chat_state` answers `in`, `join`, `ask` (a
  leader must add them: not in the community, under 18 and the group isn't marked suitable, or taken out by a
  leader) or null (no chat, or paused by Safeguarding). A chat paused only for too few people can be joined, since
  that's what reopens it. `d1_group_members.removed` records being taken out rather than leaving; being added back
  clears it. Nobody is ever added or removed by a sync. `department` stays as the ministry's name, kept in step by
  triggers, because apps before 0.23.1 read and write it.
- **Team checklists** (`20261217_01`) — `d1_serving_teams` (Tech Team, Kids Church, Host Team; `email_to`
  = who gets each sent checklist), `d1_checklists` (per role: `phases` jsonb `[{ name, items[] }]`,
  `counts` jsonb of numbers to ask for, `rota_match` = ChurchSuite rota role / rota / ministry names,
  `active`), and `d1_checklist_submissions` (what was ticked and not, numbers, answers, who served,
  copies of the names so later edits never change them). Seeded from the old Render checklists site
  (destinytees.uk/checklists, 2026-12-17), minus its "fill out and send" tasks and the unfinished
  Hospitality page. Service role only. An erased member's submissions lose their name and
  `served_with`; submissions over 2 years old go (`d1_purge_old_checklist_submissions`, run by the API).
- **`d1_settings`** (one row) — `allow_access_requests` (off = invite-only), `invite_expiry_days`,
  `min_build_ios` / `min_build_android` (builds below see the app's "update" screen),
  `force_update_message`, `maintenance_message` (set = the whole app shows it instead of working),
  `latest_version` ("0.13"; apps on an older X.X get a dismissible "update available" prompt once)
  `latest_version_notes` (one feature per line, shown on that prompt) and `assistant_enabled`
  (DestinyAI on or off for everyone, default off for V1; `20261130_01`). While off, `GET /one/assistant`
  returns null, its chat refuses messages and `@DestinyAI` in a group gets no answer.
  All but the first two are served publicly by `GET /api/app/v1/one/config` (`assistant_enabled` as `destinyAI`).
- **Admin-path functions** with no acting member (website staff may have no app account):
  `d1_admin_create_community`, `_add_community_members`, `_set_community_role`,
  `_remove_community_member`, `_create_group`, `_add_group_members`, `_remove_group_member`,
  `_set_group_role`, (group creation no longer uses `d1__check_composition`; small groups are created paused). Every part-1 trigger
  still applies. Plus reads `d1_admin_members` (joins the sign-in email from `auth.users` in one
  query) and `d1_admin_groups` (live counts).
- **Notifications re-routed:** an automatic pause → `destiny_one_admin` + `safeguarding_admin`; a
  report → `safeguarding_admin` only.
- **`admin_roles.destiny_one_admin`**, and `admin_has_role()` redefined to include it.

**Part 6 — `20260928_01_destiny_one_safeguarding.sql`: fixes from the production readiness audit**
(`apps/destiny-one/todo.md`):
- **Retention keeps evidence.** `d1_purge_expired` never deletes a message (or its attachment) that
  is linked to a report whose status isn't `closed`, however old it is.
- **Complete erasure.** `d1_erase_member` also deletes `d1_consents`, the member's `d1_blocks` rows
  and the `avatar_url` reference; `eraseMember()` (`lib/destinyOne/identity.server.ts`) deletes the
  picture file from Storage, which SQL can't reach. All three erase paths use it (self-delete,
  admin delete, revoking an unused invite).
- **Private profile pictures.** The `d1-avatars` bucket is no longer public and its public-read
  policy is dropped. `d1_members.avatar_url` now holds the storage path; `toMe()` returns a 7-day
  signed URL (the app re-fetches `me` on every cold start).
- **Blocking.** `d1_blocks` + `d1_set_block(actor, target, block)` (no self-blocks). Nobody leaves a
  group, so the 2-adult rule is untouched. `d1_group_overview` (preview, unread count) and
  `d1_search_messages` ignore blocked senders; the API filters message pages and push. Each block /
  unblock writes a `d1_safeguarding_events` row (new kinds `block`, `unblock`, created resolved so
  they don't queue or ring the bell) and emits `blocks_changed` on `d1-member:<blocker>`.
- **Safeguarding takedown.** `d1_messages.deleted_by_admin` + `d1_admin_delete_message(message,
  admin)`: a soft delete like any other (content kept for review), live `message_deleted` event.

Applied to the live project on 2026-09-28. The same day, the migration history was backfilled with
rows for parts 1 and 2 (`20260926_01`, `20260927_01`), which had been run outside it.

**Part 7 — `20260928_03_destiny_one_rate_limits.sql`: rate limits every server instance shares.**
`d1_rate_limits` (one row per key per minute, deny-all RLS) and `d1_rate_limit(key, max)`, which
counts atomically and returns whether the hit is allowed, pruning rows older than an hour now and
then. `limit()` in `lib/destinyOne/http.ts` checks the in-memory limiter first (free, with escalating
cooldowns), then this; if the database can't be reached the request is let through and logged.

**Part 8 — `20260928_04_destiny_one_role_tags.sql`: Admin, CG Leader, Senior Leader.** Replaces
`group_leader` / `senior_leadership`. All three roles can create groups and communities; since
`20261223_02` only Admins and Senior Leaders manage ones they don't run, or search everyone in the
directory (a CG Leader searches within their communities). Each has its own tag beside the name. Existing
data is migrated (`group_leader` → `cg_leader`, `senior_leadership` → `senior_leader`), the check
constraints on `d1_members.roles` and `d1_invites.roles` are replaced, and `d1_is_leader()` /
`d1_is_senior()` both mean "holds any of the three". A person holding several roles shows the highest
(`topRole()` in `packages/shared/src/destinyOne/policy.ts`: Admin, then Senior Leader, then CG
Leader). `D1GroupMember.tag` carries it to the chat screen, which draws it via `MemberTag`; someone
with no role who administers the group shows "Group admin" instead. The Profile tab shows the same
label. **Deploy order:** old app builds only know the retired role names, so a leader on one loses
the leader UI until they update; apply the migration when the API change ships.

**Part 9 — `20260929_01_destiny_one_feedback.sql`: "Report a problem" and "Send feedback".**
`d1_feedback` (member, `kind` problem/idea, `body` up to 2000, optional app version / platform / OS
version / phone model / crash-report id, `status` new/done; deny-all RLS). Kept in the database, not
as GitHub issues, because the repository is public and many members are young people. An insert rings
the Destiny One Admin bell (`d1_feedback_notify`; the notification never includes the text).
`d1_erase_member` deletes a member's feedback and `d1_purge_expired` removes feedback older than the
retention period. Staff read it at `/admin/destiny-one/feedback`. Applied to the live project on
2026-09-29, together with `20260922_02_notifications.sql` (the admin bell's tables), which had never
been applied there. Until then, every Destiny One report and group pause would have failed at its bell
notification.

**Part 10 — `20261004_01_destiny_one_message_encryption.sql` (+ `_02`): message text encrypted at rest.**
See "Message encryption" under `lib/destinyOne/*` for the design and threat model. In the database:
`d1_messages.search` (the tsvector) is dropped and search moves to `d1_message_terms` (group, term,
message; deny-all RLS, service role only), matched by `d1_search_messages(actor, terms jsonb, limit)`
with the same visibility rules as before. `d1_post_message` gains `p_terms text[]` and **no longer
broadcasts**: `realtime.send` keeps every payload in `realtime.messages` for three days, which would
have kept a readable copy, so the API broadcasts the opened message over Realtime's REST endpoint
instead, which stores nothing (the stored copies are deleted). Length checks are widened for
ciphertext (the API enforces 4000 / 1000). `d1_messages_immutable` allows exactly one change: a
plaintext body to its sealed form, for the backfill. `_02` then adds `d1_messages_body_sealed`,
`d1_messages_poll_sealed` and `d1_reports_reason_sealed`, so the database refuses plaintext from then
on (and the backfill exception can never fire again).

**Part 11 — `20261006_01_destiny_one_message_edits.sql`: editing (D1 v0.8).** `d1_messages.edited_at`
and `d1_message_edits` (message, group, the replaced body still sealed, when). `d1_edit_message(actor,
message, body, terms)` only lets the sender edit a message that has text and isn't deleted, within
15 minutes of sending, at most 10 times, while they're a current member of an active group. It saves
the old text first, then swaps the body (still sealed: `_02`'s check applies) and replaces the search
terms. `d1_messages_immutable` lets the body and `edited_at` change only while `d1.editing` is set,
which `d1_edit_message` does for its own transaction (`set_config(..., true)`), so a direct UPDATE is
still refused. Members see only the latest text, marked "Edited"; the safeguarding transcript shows
every version.

**Part 12 — `20261006_02_destiny_one_mentions.sql`: @mentions.** `d1_messages.mentions uuid[]` (up to
50) holds who a message "@names". The text stays sealed; the ids are plain because the server needs them
to notify people, and they say no more than the member list does. `d1_valid_mentions(group, actor, ids)`
keeps only current members of the group, never the sender, so a mention can't reach anyone outside it.
`d1_post_message` gains `p_mentions` (the 7-argument version is dropped), `d1_edit_message` gains
`p_mentions` (null leaves them alone), and the immutability trigger lets `mentions` change only during an
edit. Push (`lib/destinyOne/push.server.ts`): a mentioned member gets "Sender mentioned you: …", even if
they muted the group; blocking still wins. The app parses "@Name" with `findMentions` /
`mentionSegments` / `mentionQuery` / `mentionSuggestions` in `@destiny/shared` (longest name first, never
inside an email address); the composer suggests members as you type "@", and bubbles draw mentions in
bold, highlighting your own name.

**Part 13 — `20261006_03_destiny_one_pins.sql`: pinned messages.** `d1_pins (group, message, pinned_by,
pinned_at)`. `d1_pin_message(actor, message, pin)` is for people who manage the group
(`d1_can_manage_group`) and are in it; a deleted message can't be pinned, and pinning a fourth unpins the
oldest. It emits `pins_changed` (no text, so `d1_emit` is fine). `GET groups/[id]` returns `pinned`:
the pinned messages the caller can see (since they joined, not deleted, not from someone they've blocked),
newest pin first. In the app a glass bar under the chat header shows the newest pin; tapping it scrolls to
that message (`jumpTo`) and moves on to the next, with a small indicator when there are several. Pin /
Unpin is in the message menu for managers.

**Ticks — `20261215_02_destiny_one_read_ticks.sql`.** Same marker and same reciprocal rule as part 14 below,
summed up per sender. `d1_read_mark(actor, group)` returns a range (`read_from`–`read_to`): each of my messages in
it has been read by everyone. `d1_mark_read` moves a reader's marker and returns the senders whose range that moved;
`d1_read_news` does the same after a post (posting moves the marker too). The API tells each of those senders on
their own `d1-member:<id>` topic (`read_mark`, REST broadcast, so nothing is stored), never the group, and never
says who read it. Safe to apply before or after deploying: until then the API moves the marker as before and ticks
stay grey. Tested by the `destiny-one-read-ticks` SQL suite.

**Part 14 — `20261006_04_destiny_one_read_receipts.sql`: "Seen by".** Read state used to be private; now
`d1_read_receipts(actor, message)` lists who (of the members who were there when it was sent) has read a
message, from the existing `last_read_message_id`. No read time exists or is shown. Only the sender, or
someone who manages the group, can ask. `d1_members.read_receipts` (default on) is reciprocal as in
WhatsApp: off means you show as hidden (counted, not named) and you can't see anyone's. The API reads that
column on its own (`loadReadReceipts`), not through `MEMBER_COLUMNS`, so an API deployed before the
migration still works. The peek preview never moves the read marker. The draft notice in
`docs/content/destiny-one-notices-draft.md` has a Read receipts paragraph to publish with it.

**Part 15 — `20261006_05_destiny_one_link_previews.sql`: link previews.** `d1_messages.link_preview` holds
the first link's preview as sealed JSON (`D1LinkPreview`: url, title, description, siteName, https
imageUrl), written only by `d1_set_link_preview` (the immutability trigger allows it only while that runs,
via `d1.previewing`). The API builds it **after** sending, in `after()`
(`lib/destinyOne/linkPreview.server.ts`), and broadcasts `link_preview` over the REST broadcast. So sending
never waits for another website, and members' phones never contact the site to build it (only the
preview picture is loaded by the phone, https only). The fetch is locked down against SSRF: http(s) on
ports 80/443, at most 3 redirects, 5 s, 512 KB, HTML only, and every connection must reach a public
address. The check runs inside the connection's own DNS lookup, so there's no rebinding gap, and bare
IP links, which skip DNS, are checked before connecting (`isPublicAddress` refuses loopback, private,
link-local/cloud-metadata, CGNAT, multicast and their IPv6 forms). Parsing (`firstUrl`, `parsePreview`)
is in `lib/destinyOne/linkPreview.ts`, unit-tested. An edit that changes the link rebuilds or clears the
preview. In the app, links in message text are underlined and open in the in-app browser, and the
preview shows as a card under the text.

**Part 16 — `20261006_06_destiny_one_forwarding.sql`: forwarding.** `d1_messages.forwarded_from` links a
copy to its original (shown as "forwarded from message #…" in the safeguarding transcript). Members only see
"Forwarded"; the original author isn't carried across. `d1_post_message` gains `p_forwarded_from` (the
8-argument version is dropped) and refuses it unless the forwarder is in the original's group now, was
when it was sent, and it isn't deleted. `POST messages/[id]/forward { groupIds }` (up to 5, 20 a minute,
never polls) opens the text and seals it again for each target group, copies any photo or PDF into that
group's own folder with its own `d1_attachments` row, then posts, broadcasts and pushes like any message.

**Part 17 — `20261006_07_destiny_one_voice_notes.sql`: voice notes.** `audio/mp4` joins the
`d1_attachments` mime check and the `d1-chat-media` bucket's allowed types, and `duration_ms` (up to 5
minutes) is kept so the app can show a voice note's length before it downloads. A voice note is an
ordinary attachment: kept, deleted, purged and shown in the safeguarding transcript like a photo, and
pushed as "Sender: Voice message". In the app (`src/components/VoiceNote.tsx`) the microphone sits next to
the text field when the box is empty. It works like WhatsApp: hold to record and let go to send, slide left to
cancel, slide up to lock it hands-free (then the bin and Send appear); a quick tap just shows a hint. The gesture
is a `PanResponder` in `Composer.tsx`; the field shows a recording readout (time, "Slide to cancel") and it stops
by itself at 5 minutes, recording mono AAC at 64 kbps (`expo-audio`). The camera is no longer in the text field;
it is under the + menu. On iPhone that is Apple's own menu (`src/components/AttachMenu.ios.tsx`, SwiftUI `Menu`
from `@expo/ui`) and Camera opens Apple's own camera (`launchCameraAsync`). The drawn panel it replaced was a
React Native `Modal`, and iOS won't open a picker while one is still closing, so on iOS 17 Photos, Video and
Document did nothing. Android has no SwiftUI and keeps the drawn panel and its camera card
(`src/components/AttachSheet.tsx`). Under a second is
dropped. In a bubble, nothing loads until Play, and only one voice note plays at a time. Voice notes can't
be searched (there's no text).

**Part 19 — `20261026_01_destiny_one_video.sql`: videos (v0.13).** `video/mp4`, `video/quicktime` and
`video/x-m4v` join the `d1_attachments` mime check and the `d1-chat-media` bucket, which now allows 150 MB. Size
and length limits are per type: videos up to 150 MB and 3 minutes, everything else as before (20 MB, voice
5 minutes). The bucket can't hold a different limit per type, so the 20 MB cap on photos and PDFs is enforced by
`POST groups/[id]/attachments` on the size the app declares (`uploadSchema`). A video is deleted from storage
**28 days after it is sent**: a before-insert trigger sets `d1_attachments.expires_at`, `d1_expire_videos()`
marks the ones past it `expired_at` and returns their paths, and `/api/cron/destiny-one-video-expiry` removes
the objects. The message and attachment row stay, so the chat shows "Video expired". A video is skipped (kept)
while a message carrying it is under a report that isn't closed, or `held` is set on the attachment. A
forwarded video copies the original's `expires_at`, so forwarding can't extend it; an expired one can't be
forwarded. `D1_VIDEO_DISABLED=true` makes the upload endpoint refuse videos without a release. In the app the
+ sheet's Video option uses the picker's `videoExportPreset` (iOS) to export 720p on Standard upload quality or
1080p on HD, capped at 100 MB / 150 MB and 3 minutes (`Composer.tsx` `pickVideo`); Android can't transcode in
the picker, so an oversized video is refused. Bubbles show the length and days left
(`MessageBubble.tsx` `VideoAttachment`); `src/app/video.tsx` plays it (`expo-video`) with **Keep** (saves to
Photos) and Share. ⚠️ Supabase's project-wide upload limit (Storage settings, 50 MB by default on Pro) must be
raised to 150 MB or larger uploads are refused.

**Part 18 — `20261009_02_destiny_one_destinyai.sql`: DestinyAI (v0.10).** The website's Smart Search,
as a chat member. One `d1_members` row has `is_assistant` (fixed id `DESTINY_AI_ID` in `@destiny/shared`,
no auth user, no ChurchSuite record; hidden from the directory and `d1_admin_members`). Two ways in:
- **Its one-to-one chat**, the only one-to-one chat in Destiny One: a `d1_groups` row of kind
  `assistant`, outside every community (`community_id` null, `owner_id` set; a check constraint ties the
  two together, one per member), holding just its owner and DestinyAI. `d1_assistant_group(member)` makes
  it on first use (and puts them back if they'd left). Being a group, it gets the chat screen,
  encryption, Realtime, push, read state and reporting for free. The 3-members/2-adults rule doesn't apply
  (`d1_evaluate_group` skips it); nobody can join it or manage it, not even senior leaders
  (`d1_group_members_guard`, `d1_can_manage_group`); `d1_admin_groups` leaves it out. A reported
  DestinyAI message still reaches the safeguarding queue and transcript like any other.
- **"@DestinyAI" in a group.** DestinyAI is never a member and can't read the group. The API hands it the
  asking message, plus the message that one replies to and that one's reply chain (up to 6, only what the
  asker can see: since they joined, not deleted, not from someone they blocked), and nothing else. So
  "reply to a message, then tag @DestinyAI" is how to give it context. Its answer is posted as a reply to
  the question (`d1_messages_guard` lets DestinyAI post in a group only as a reply, never with an
  attachment), mentioning the asker so they're notified even if the group is muted.
`d1_post_assistant_message` (service_role only) is the only way to post as DestinyAI. The answering itself
is `lib/destinyOne/assistant.server.ts`, run from `after()` in `POST groups/[id]/messages`: the same model
and tools as Smart Search (`lib/smartSearch/tools.ts`, `CHURCH_FACTS` — including its `find_events`, the live
ChurchSuite calendar), plus `share_event` (attaches one event card to the answer, taking the `slug` +
`seriesKey` from a `find_events` result). It broadcasts "DestinyAI is typing…" while it works, is limited to
5 questions a minute per member across their own chat and every group (`tooManyQuestions`, `lib/rateLimit.ts`) and
100 a day (`DAILY_QUESTIONS`, reset at midnight UTC; suggested questions stop at 200 a day), has a safeguarding section in its prompt (999, Childline, Samaritans,
the Safeguarding Lead), and says sorry in the chat rather than going quiet if anything fails. In its own
chat it re-reads the last 16 messages for follow-ups, and only reads text (the composer is text-only there).

**Composed layouts (V2, built, master switch OFF).** `packages/shared/src/destinyOne/composedLayout.ts`
is the contract for DestinyAI composing its own layouts (plan: `docs/destiny-ai-v2-plan.md`): the parts schema,
`validateLayout()` (drops, never repairs; unknown parts or fields, hidden characters, link-like text, nudging and
reserved-look wording all reject the whole layout), the action allow-list `ACTIONS` (id plus the labels it may carry,
never a URL), the link allow-list (`destinytees.uk` paths; `checkOpenUrl()` re-checks at tap time; giving opens in
Safari and only via `give.open` when asked) and `layoutAccess()` (master flag, DestinyAI on, 18+ opt-out, under-18 opt-in
with a setting for whose consent counts, default the young person, restricted subset with no buttons or tables for
under-18s and group answers). `lib/destinyOne/composedLayout.server.ts` reads the flag and the member's choice
(`d1_composed_layout_prefs`, `GET/PUT /api/app/v1/one/composed-layouts`), stores every attempt sealed in
`d1_composed_layouts` and feeds the audited transcript (`composedLayouts` per message). In `assistant.server.ts` the model
gets a `compose_layout` tool only when access allows; the spec is validated against the event and sermon ids the tools
returned in that answer, the cards are built server-side and stored with it, and rejected attempts go back to the model
with the reasons (up to 3). `chat.server.ts` attaches `layout` to DestinyAI's messages, and attaches nothing while the
switch is off (instant kill switch). The app draws it in `components/ComposedLayout.tsx` (own components only; buttons
act only on tap, RSVP through the normal API) and members choose in Profile > DestinyAI layouts. Admin: Settings >
DestinyAI composed layouts. Tests: `tests/unit/destiny-one-composed-layout.spec.ts`.

**Live answers (streaming).** While DestinyAI works, `liveUpdates()` in `assistant.server.ts` sends
`assistant_status` (what it's doing: "Checking the calendar", "Searching the web", or "Thinking") and
`assistant_delta` (the whole text so far, throttled to every 150 ms) over the REST broadcast, so nothing
is stored. Each model turn streams (`streamTurn`). The app shows them through `state/assistantStream.ts`
as a bubble at the bottom of the chat (`components/AssistantStreaming.tsx`: animated dots, then the text
with a blinking cursor). The finished message (the normal `message` event from DestinyAI) clears the
bubble. A bubble with no update for 60 s is dropped, in case that message was lost. `liveUpdates().done()`
waits for in-flight updates before posting, so a stale update can't land after the answer.

**Church cards.** DestinyAI uses the same four card tools as the website (`find_person`, `find_ministry`,
`church_info`, `find_jobs`). The first tool in an answer that has a card attaches it automatically from its
tool result (`cardsFromToolResult` in `lib/churchCards.ts`, one card per answer, so no `share_*` tool is needed per
card): the weather, directions and shop results the app used to answer in text only now arrive as cards too.
The snapshot is stored as `D1CardContent` (`kind: "card"`, `cards: ChurchCardSet`) with every link and photo made
absolute by `absolutizeCards`, because the app has no site origin (`SITE_ORIGIN` from `lib/appApi.ts`, not destinytees.uk, which is still the old website). `ChurchCards.tsx` renders `PersonCard` and
`InfoCard` inside the bubble; links open in the in-app browser (mail and phone links go to their apps) and Copy
uses `expo-clipboard`. The team emails on a person card are the public work emails already on /about, never a
member's details. No migration is needed (`content` is unconstrained jsonb for non-poll kinds).

**Connectors (`lib/connectors/`).** DestinyAI's direct lines to a source, so it looks things up instead of
answering from memory. A connector (`types.ts`) is one file with its tools, the prompt guidance for them, the
status labels and `run()`; `index.ts` lists them, and one with no key isn't offered. Only DestinyAI has them,
not the website's Smart Search.
- **YouVersion** (`youversion.server.ts`): `show_verse`, `search_bible` (`GET /search-verses`, which returns
  references only) and `verse_of_the_day`. The model is **never given Bible text**: it names a passage,
  YouVersion confirms it exists, and the answer carries a verse card with the real words (`setAnswerVerse`).
  This stops misquotes and keeps licensed text away from the AI provider. `searchTheme` cuts a search to four
  plain words, so a member's own message never reaches YouVersion whole. Being told not to quote isn't
  enough, so `checkScripture` checks every answer: one that names a verse it didn't look up gets the card
  anyway, and `withoutVerseWords` removes any sentence sharing four words in a row with the passage.
- **YouTube** (`youtube.server.ts`): `latest_sermons` and `get_sermon` (title, speaker, date, description), only
  from the church's channel. Most videos carry the same welcome text, so `ownDescription` passes on
  only lines no other video has, and every sermon result (`find_sermons` too, which this connector runs for
  DestinyAI) says UNKNOWN when there are none. Transcripts aren't available, so it's told not to say what was preached beyond that.
- **ChurchSuite** is next. Its calendar is still Smart Search's `find_events`.

**Scope, beta, sermons (0.11.x).** DestinyAI answers only about Destiny (its services, events, groups,
beliefs, giving, shop, sermons, charity and company records, visiting). Everything else gets one line
saying so, and no tool call; safeguarding replies still apply. Its label says **beta** (`BetaTag` in
`components/ui.tsx`). `share_sermon` attaches one sermon from the YouTube archive (`getFullSermonArchive`,
checked by id) as a `D1SermonContent` (`kind: "sermon"`). `SermonCard` (in `MessageBubble.tsx`) renders the
video through `SermonPlayer` (`components/SermonPlayer.tsx`), which plays it inline with `react-native-webview`
on `youtube-nocookie.com` when the build has that native module, and nothing loads until it's tapped. Adding
`react-native-webview` is a native change, so a build made before it was added (anything before 0.11.2) doesn't
have the module. Rather than crash on those builds, `SermonPlayer` checks for the module with
`TurboModuleRegistry.get("RNCWebViewModule")` (returns `null` instead of throwing the way `getEnforcing` does)
and wraps the player in an error boundary; on an older build — or if the player fails to render — the card
falls back to the sermon thumbnail with a play button that opens the video in the in-app browser, instead of
the throw taking the whole chat list down (fixed in 0.11.3, #120).

**Tested by:** `scripts/test-sql.sh` (`npm run test:sql`, and the "Database rules" CI job) — applies
Supabase stubs + every Destiny One migration (parts 1–9, plus the profile-picture, min-build and
group-icon migrations) to a throwaway local Postgres and runs `tests/sql/destiny-one.sql`. A second
suite, `destiny-one-encryption`, adds part 10 and runs `tests/sql/destiny-one-encryption.sql`
(plaintext refused, search on terms, no realtime copy, privileges).

**Timed restrictions and escalation** (`20261011_01_destiny_one_restrictions_escalation.sql`, used by the
D1 Admin desktop app):
- `d1_members.posting_restricted_until` — while `now()` is before it, the member can read but not post or
  react. Enforced by `d1_enforce_posting_restriction()` as BEFORE INSERT triggers on `d1_messages` and
  `d1_reactions`, so every write path (posting, forwarding, voice notes) is covered; raises a P0001 the API
  shows as written. Lifts itself (no job). Unlike suspension, a restricted member still counts towards the
  group rules, so restricting never pauses a group.
- `d1_reports.escalated_at` / `escalated_by` — the report went to the Designated Safeguarding Lead. Status
  stays `reviewing` (the web admin's set is unchanged).
- Tested by the `destiny-one-restrictions` SQL suite (`tests/sql/destiny-one-restrictions.sql`).

**Used By:** `lib/destinyOne/*`, `app/api/app/v1/one/**`, `app/api/admin/destiny-one/**`,
`app/api/cron/destiny-one-{sync,purge}`, `apps/d1-admin`.

#### 30. **song_request_settings / song_request_spotify / song_requests** (Event song requests)
**Purpose:** `/song-requests`. Migration: `supabase/migrations/20260930_01_song_requests.sql`. All three are
RLS-on with a deny-all policy; every read/write goes through API routes using the service client.

| Table | Holds |
|---|---|
| `song_request_settings` | One row: `open`, `event_name`, `max_queue`, `per_device_limit` |
| `song_request_spotify` | One row: the church account's `refresh_token` (never sent to a client), `account_name` |
| `song_requests` | `spotify_track_id`, `title`, `artist`, `artwork_url`, `status` (`queued`/`played`/`removed`), `device_hash`, `ip_hash` (hashed, not raw). Unique index: a track can be queued once at a time |

#### 31. **talent_show_settings / talent_show_acts / talent_show_votes** (Talent show audience voting)
**Purpose:** `/talent-show`. Migrations: `supabase/migrations/20261027_01_talent_show_voting.sql`, plus `20261028_01_talent_show_judge_xs.sql` (`judge_xs`). Separate from the
judges' buzzers (`apps/talent-buzzer`). RLS-on with a deny-all policy; everything goes through API routes using the
service client.

| Table | Holds |
|---|---|
| `talent_show_settings` | One row: `show_name`, `voting_open`, `results_revealed`, `round` (bumped by "Clear votes") |
| `talent_show_acts` | `name`, `performers`, `description`, `sort_order` (running order), `hidden`, `judge_xs` (0-4, X's lit by the judges' buzzers, typed in by an admin; each counts as 2 votes, `JUDGE_X_POINTS` in `lib/talentShow.server.ts`; reset to 0 by "Clear votes") |
| `talent_show_votes` | `round`, `act_id`, `device_hash`, `ip_hash` (hashed). Unique `(round, device_hash)`: one vote per device per round, re-voting moves it |
| `talent_show_vote_totals` (view, `security_invoker`) | `round`, `act_id`, `votes`, so totals never page through every vote |

---

**Key Point:** Member-facing features use API proxy routes that enforce
authentication in application code, then access the database with the service
role key — this gives finer control and better error messages. Two authenticated
SELECT policies now exist as **defense-in-depth** alongside that model (they are
not the primary boundary): `hr_reviews`' "reviewer can read own reviews"
(`reviewer_auth_user_id = auth.uid()`) and the `realtime.messages`
`admin_notifications_receive` policy for the notification Broadcast topics, and
`d1_receive` for Destiny One's `d1-group:*` / `d1-member:*` topics. Every
base data table is still deny-all to the anon/authenticated roles.

---

## Core Application Layers

### Layer 1: Root Layout (`app/layout.tsx`)

The root layout wraps every page in the application. It:

1. **Defines metadata & SEO** — Title templates, description, Open Graph images for social share
2. **Fetches server data** — Banner, pop-up, feature flags (called on every request)
3. **Renders custom SVG filter** — A sophisticated glass refraction effect used for visual polish
4. **Wraps in providers** — Context providers for auth, theme, analytics
5. **Loads fonts** — Roboto, Anton, Playfair Display from Google Fonts
6. **Sets up structure** — Header, main content area, footer

**Key Code:**

```typescript
// Fetch active banner (shown at top of site)
async function getActiveBanner() {
  const supabase = createServiceClient();
  const { data: rows } = await supabase
    .from("site_banner")
    .select("active, message, type, link, link_text")
    .eq("active", true);
  
  // If multiple banners, prioritize sitewide > event banners
  const sitewide = banners.find((b) => b.type === "sitewide");
  if (sitewide) return sitewide;
  
  // Otherwise return first active event banner (Alpha, Youth Alpha, Recovery)
  // ...
}

// Fetch active pop-up (modal overlay)
async function getActivePopup() {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("site_popup")
    .select("active, title, body, cta_text, cta_link, image_url, show_once")
    .eq("active", true)
    .limit(1)
    .maybeSingle();  // Returns null if no results
  return data ?? null;
}

// Render root HTML (simplified — the real tree also renders LiveBanner,
// GlassBloomTracker, the PerformanceGate wrapper, and passes a
// server-seeded `live` status into Providers; see components/ for each)
export default async function RootLayout({ children }) {
  const banner = await getActiveBanner();
  const popup = await getActivePopup();
  const smartSearchEnabled = await isSmartSearchEnabled();
  
  return (
    <html>
      <body className="...">
        <svg aria-hidden>
          {/* Glass refraction filter (SVG filters for visual effects) */}
        </svg>
        
        <Providers banner={banner}>
          <CookieBanner />
          <div className="flex flex-col">
            <ChurchHeader />
            <main>{children}</main>
            <ChurchFooter />
          </div>
          <AnalyticsGate />        {/* Conditionally load Vercel Analytics */}
          <SitePopup popup={popup} />
          <FloatingSmartSearch searchEnabled={smartSearchEnabled} />  {/* AI Smart Search widget */}
        </Providers>
        
        <SpeedInsights />             {/* Vercel performance monitoring */}
      </body>
    </html>
  );
}
```

**SVG Glass Refraction Filter Explanation:**

The `<filter id="glass-refract">` is a sophisticated visual effect:

1. **feGaussianBlur** — Blur the alpha channel to create a soft edge ramp
2. **feOffset** — Offset the blurred version left/right and up/down to detect edges
3. **feComposite** — Subtract offsets to create signed X/Y displacement vectors
4. **feDisplacementMap** — Apply the displacement at three scales (42/48/54) to separate color channels slightly
5. **feBlend** — Recombine RGB channels; the offset makes colors separate at edges (chromatic dispersion)

**Result:** Elements with `.glass-refract` backdrop-filter get a thick glass effect with color separation at edges.

---

### Layer 2: Providers (`components/Providers.tsx`)

Wraps children with React context providers:

- **Supabase Client Provider** — Browser auth token management
- **Theme Provider** — Dark/light mode
- **Query Client** (if using) — API caching
- **Toast Provider** (`components/ToastProvider.tsx`) — Passive notifications via `useToast()` (`success`/`error`/`info`/`push`). Rendered by [sonner](https://github.com/emilkowalski/sonner) in `unstyled` mode for stacking, swipe-to-dismiss and exit animation; the look is the glass `.dc-toast*` classes in `app/globals.css`. `push({ actions })` maps one `primary` action and one other action onto sonner's action/cancel buttons. The bottom offset reads `--cookie-banner-clearance` (falls back to 1.5rem / 1rem mobile) so the stack lifts above the cookie banner.
- **Dialog Provider** (`components/DialogProvider.tsx`) — Styled, promise-based modal dialogs via `useDialog()`. The modal itself lives in `components/DialogLayer.tsx` and is lazy-loaded on first use (and warmed by any `useDialog()` caller), so public pages don't ship it or the `motion` library; its button/input classes come from `components/admin/adminTokens.ts`, which `AdminUI.tsx` re-exports

#### Dialogs & notifications — no native browser dialogs

Native `alert()`, `confirm()`, and `window.prompt()` are **banned** in this codebase — they
look untrustworthy, can't be styled, and freeze the tab. Use the in-app equivalents instead:

- **Passive message** → `useToast()` from `components/ToastProvider.tsx`:
  `toast.error("…")`, `toast.success("…")`, `toast.info("…")`.
- **Yes/No decision** → `useDialog().confirm(opts)` → `Promise<boolean>`. Renders a centered,
  blocking styled modal. Options: `{ title?, message, confirmLabel?, cancelLabel?, tone? }`
  where `tone: "danger"` gives a red confirm button for destructive actions.
  Pattern: `if (!(await confirm({ message: "Delete this?", tone: "danger", confirmLabel: "Delete" }))) return;`
  (the enclosing handler must be `async`).
- **Free-text input** → `useDialog().prompt(opts)` → `Promise<string | null>` (`null` = cancelled,
  matching native `prompt`). Options: `{ title?, message?, placeholder?, defaultValue?, confirmLabel? }`.

Both dialog helpers reuse the visual conventions from `components/admin/hr/HrUI.tsx`
(backdrop + rounded card + shared button/input classes). Escape and backdrop-click cancel.

---

### Layer 3: Header & Navigation (`components/ChurchHeader.tsx`)

Rendered on the public site (client component). It self-suppresses (returns
`null`) on the chrome-free shells — `/admin`, `/nfc`, `/links` (and `/links/*`),
and `/portal` — so those areas render without site nav. `/links` is matched by
`isLinksPagePath()` (`lib/linkPages/paths.ts`) so `/linkshare`-style paths aren't
caught; the same helper gates the footer, banners, popups and Smart Search.

- **Logo** — Clickable link to home
- **Navigation menu** — Top-level links plus hover **dropdowns** ("About", "What's on") that fade in as white rounded cards with a staggered per-item reveal
- **Mobile menu** — Animated hamburger (bars morph into an X) opens a **full-screen brand-colour overlay** with drill-down submenus and a top-down reveal (see `ChurchHeader.tsx` below); no left-hand drawer. Top-level items and a submenu ("What's on"/"About") sit side by side in a double-width row that slides horizontally (`translateX`) between the two, rather than an instant swap — both panels stay mounted so the transition is a real slide in both directions, and the submenu panel keeps rendering the last-active submenu's items while sliding back out so it never flashes empty.
- **Scroll morph** — The header pill reshapes as you scroll (progress ramps over `MORPH_DISTANCE`). The pill is frosted `.glass` (blur only, deliberately no `glass-refract` and, via `glass-no-bloom`, no hover glow); its grey fill goes 0.6→0.78 on the home hero and 1→0.8 on inner pages so nav text stays legible once scrolled
- **Auth indicator** — Login/logout buttons

Site search is **not** in the header — it lives in the floating `FloatingSmartSearch` mark (Smart Search); see that component below.

---

### Layer 4: Main Content (Route-Specific Components)

Each page route (`app/*/page.tsx`) renders page-specific content. Examples:

#### `/app/sermons/page.tsx` — Sermons

Video-first. Structure, top to bottom: photo hero with podcast-platform chips
→ **featured message** → **video archive grid** (`components/sermons/SermonGrid.tsx`)
→ "Every sermon, on the big screen" YouTube band → `WorshipWithUsSection`. It
uses the same light bands, container widths and card shell as every other
content page — it was hard-coded dark until August 2026, which made it look
like a different site, and there is no dark mode here to opt into.

**The featured card** (`components/sermons/FeaturedSermon.tsx`) opens on
**Watch** — a privacy-enhanced `youtube-nocookie` embed behind
`VideoConsentGate` — with a **Listen** tab for the same message's podcast
audio, when the latest video pairs to an episode via `lib/sermonPairing.ts`
(video from `lib/youtube.ts`, audio from the Buzzsprout RSS feed in
`lib/podcast.ts`). Pairing tries, in order: an exact match via a YouTube video
id embedded on the Buzzsprout episode (see the admin upload flow below), then
a heuristic scoring publish-date proximity, title-word overlap and a matching
speaker name — falling back to the newest episode rather than disabling the
toggle. Only the active pane is mounted; unmounting the iframe is what stops
video playback on switch. The speaker's name (see below) is promoted to its
own kicker line above the title, sourced from whichever pane is active. The
Watch/Listen toggle itself (`components/sermons/podcast/ModeSwitch.tsx`) and
the audio pane (`.../podcast/ListenPane.tsx`) were extracted out of
`FeaturedSermon.tsx` in September 2026 so the sermon detail page can reuse
the exact same switch — nothing is duplicated between the two surfaces.

**Speaker parsing** (`lib/sermonTitle.ts`, added September 2026) — the
channel's videos are titled `"Sermon Title | Speaker Name | Destiny Church
LIVE"` in convention, but real titles vary: `"|"` and `"||"` are used
interchangeably, most speaker segments carry no honorific, multiple guest
speakers are joined by `"&"`/`","` and kept as one string, and a few titles
skip the pipe entirely in favour of `" - Ps Someone"` (gated on an honorific
so a title that legitimately contains `" - "` isn't misparsed).
`parseYouTubeTitle()` handles the YouTube side; `lib/podcast.ts`'s `splitTitle`
handles Buzzsprout's own (slightly different) convention and shares only the
`" - "` fallback via `splitOnDash()`, since a Buzzsprout episode title is often
the exact same raw text as its YouTube counterpart. `normalizeSpeakerName()`
(honorifics stripped, case/whitespace collapsed) is what lets "Ps John Smith"
and "Pastor John Smith" collapse to one filter chip or one pairing match. See
`tests/unit/sermon-title.spec.ts`, whose fixtures are titles pulled directly
from the channel's real RSS feed rather than invented.

**"Latest sermon"** — `getLatestVideo()` delegates to `getUploadedVideos()`
(below) and returns its first result, so the featured card can never disagree
with the top of its own archive grid. It previously ran an independent
`search.list?eventType=completed` query that could, in principle, answer
differently than the playlist-backed grid.

**Archive** (`components/sermons/SermonGrid.tsx` + `SermonCard.tsx`) — the
full back-catalogue as a searchable, filterable video grid. `lib/youtube.ts`'s
`getUploadedVideos()` pages the channel's **uploads playlist** (id =
`"UU" + CHANNEL_ID.slice(2)`, no extra API call to look up) via
`playlistItems.list` — 1 unit per 50 videos, vs. `search.list`'s ~100 — then
batches `videos.list` (adding `liveStreamingDetails` to `part=`) to filter out
anything that isn't an actual broadcast (shorts, trailers). `getFullSermonArchive()`
(added September 2026) pages this to exhaustion so the grid can filter/sort
across the *entire* archive rather than one page at a time — the whole thing
is fetched once server-side, cached via each page's own `next: { revalidate:
3600 }`, and handed to `SermonGrid` as a single in-memory array. The grid
itself is a pure client component: it derives speaker checkboxes and month
chips from that array, ranks free-text search via `lib/sermonSearch.ts`'s
`searchSermons()` (Fuse.js — the same shared function the sitewide Smart
Search chat's `find_sermons` tool uses, see below), and reveals more results
24 at a time with no further network calls. This replaced the September-2026
infinite-scroll design (`app/api/sermons/more/route.ts`, now deleted) once
filtering by speaker required knowing every video up front. The legacy
`getAllVideos()` (`search.list`-based) is still in `lib/youtube.ts`, used only
by `/api/youtube/videos` and the mobile app's sermons endpoint — do not wire
anything new to it.

The same `FilterPanel` is rendered twice: as a **persistent sidebar** at
desktop widths and as the original **dropdown** on mobile, where a standing
sidebar doesn't fit. Speaker filtering/sorting was removed in September 2026
(a sermon's speaker still shows on its card and title — it just isn't a
facet any more) in favour of a **Series** filter and a standalone
**"Guest speakers only"** toggle (and a per-card badge).

**Series** (added September 2026, single-select like Month) is backed by
admin-curated YouTube playlists — `lib/sermonSeries.server.ts`'s
`getSermonSeriesList()` reads the `sermon_series` table (Database Schema §27,
playlist ids only) and resolves each against the YouTube Data API for its
title/description (`lib/youtube.ts`'s new `getPlaylistSnippet()`) and video
membership (`getPlaylistVideoIds()`), server-side in `app/sermons/page.tsx`.
A playlist that fails to resolve (deleted/private) is silently dropped —
fail-open, same posture as guest speakers below — and the whole Series
section hides itself when nothing is configured. Series are managed from
`/admin/sermons` (`components/admin/SeriesManager.tsx`): an admin pastes a
playlist URL or bare id, the API validates it exists via `getPlaylistSnippet`
before inserting, and removing a series only ever deletes the pointer row —
the YouTube playlist itself is untouched.

Guest status is *not* inferred from parsed speaker names — it's backed by the
channel's curated "Guest Speakers" YouTube playlist: `lib/youtube.ts`'s
`getGuestSpeakerVideoIds()` (over the shared `getPlaylistVideoIds()`) returns
the set of video ids in `GUEST_SPEAKERS_PLAYLIST_ID`, fetched once
server-side and matched against the archive (45 of 288 sermons are
guest-preached as of that build). The fetch fails open to an empty set, so a
YouTube outage just hides the badge rather than breaking the page.

**Listen to any sermon** — every archive card whose video has a *confident*
audio pairing gets a **Listen** button, not just the featured card.
`lib/sermonPairing.ts`'s `pairArchiveWithEpisodes()` builds the id→episode map
for the grid; unlike `pairAudioForVideo()`'s single-video "always guess
something" fallback on the featured card, it keeps only confident matches, or
every one of a few hundred cards would be tagged with a guessed pairing.
`components/sermons/PodcastPlayerProvider.tsx` was moved out of the `/sermons`
route tree and into the **root layout** (`app/layout.tsx`, which already had a
player-height CSS variable wired up waiting for it) so audio survives
client-side navigation anywhere on the site — starting a message on a grid
card keeps it playing, uninterrupted, into that sermon's detail page.

**Publishing audio** (`/admin/sermons`, `sermon_admin` role, added September
2026) — an admin form that posts sermon audio straight to Buzzsprout via
`lib/buzzsprout.server.ts`'s `createBuzzsproutEpisode()` (`BUZZSPROUT_API_TOKEN`
+ `BUZZSPROUT_PODCAST_ID` env vars). The video still goes to YouTube the normal
way (YouTube Studio) — this only ever creates the audio episode, so no new
Supabase table or storage bucket is involved. When the admin also pastes the
matching YouTube video id, it's embedded as an HTML comment
(`<!--yt:VIDEO_ID-->`) in the episode's description — the only Buzzsprout field
confirmed to survive to the public RSS feed `lib/podcast.ts` reads, since
`tags` has no documented guarantee of reaching public RSS output.
`extractYouTubeIdHint()` reads it back out and `stripHtml()` strips it before
it's ever shown as show notes; `pairAudioForVideo()` treats a match as
deterministic, skipping the heuristic entirely.

**Manual speaker correction** (`components/admin/SpeakerEditor.tsx`, added
September 2026) — the hand-edit counterpart to the AI review above. Searches
the full archive (`useAdminList`, same fuzzy search every other admin list
uses) and lets an admin type a speaker directly per video, showing whether
the current value is AI-set, manually-set or unreviewed. Both paths write the
same `speaker_overrides` row (`reviewed_by: "admin"` vs `"ai"`); a **Revert**
button — enabled only when an override row exists — deletes it outright
rather than setting it to blank, falling back to `lib/sermonTitle.ts`'s
regex-parsed name (distinct from explicitly saving an empty speaker, which
records a *confirmed* "no individual speaker", same null-vs-no-row rule as
the AI path). `POST`/`DELETE /api/admin/sermons/speaker` are the two routes
behind it. Title and description are never editable anywhere in this admin
section — both always follow YouTube.

**AI-recommended sermons** — `find_sermons`, a tool on the sitewide Smart
Search chat (`lib/smartSearch/tools.ts`, same pattern as its `find_products`
tool), fuzzy-searches the full archive and answers with sermon cards in the
conversation from anywhere on the site. `SermonGrid`'s own search box uses the
same `lib/sermonSearch.ts` ranking function directly (no network route — the
full archive is already in the browser), deliberately without an LLM call:
higher-traffic public surface, no conversational context to extract filters
from beyond the query text itself.

#### `/app/[slug]/page.tsx` — Dynamic Catchall
- Looks up `slug` via `getPostForView()` (`lib/posts.server.ts`) against the `posts`
  table — there is no separate `dynamic_pages` table. Renders the post's hero (`PostHero`, from
  `hero_style`), then its `body` through `RichContent` (upgrades embedded content blocks into
  real components; falls back to the equivalent of raw HTML for a post with none), with the
  promo rails from `components/posts/PostRails.tsx` unless the post turns them off.
  `generateMetadata` emits the post's description and Open Graph image.
- **Draft previews:** `?preview=<token>` shows an unpublished post when the token is a valid
  signature for that post's id and `review_link_version` (`lib/postPreview.server.ts` —
  `<expiry>.<hmac>`, signed with the Supabase secret key like the training unlock cookies). Tokens
  come from `GET /api/admin/posts/[id]/preview`: one hour for the editor's Preview, 7 days with
  `?kind=review` for a link sent for sign-off. `DELETE` on the same route bumps the version, which
  revokes every outstanding link. The page shows a "Preview" bar and is `noindex`. Without a
  valid token a draft 404s exactly as before.
- **Views and search:** a published (non-preview) view records a `post_view` engagement event via
  `after()`. `hide_from_search` adds `noindex` and keeps the page out of `app/sitemap.ts`.
- If no post matches, falls back to an active `redirects` row for the same slug (see Database
  Schema §1) and `redirect()`s there. A hit is recorded via `after()` — read `headers()` during
  render (an `after()` callback in a Server Component can't call it), close over the values, and
  register the write before `redirect()` throws; see `lib/engagement.server.ts` and Database
  Schema §24. `force-dynamic`, so this and the redirect lookup are never cached.
- Falls back to 404 (`notFound()`) if neither a post nor a redirect matches.

---

### Layer 5: Footer (`components/ChurchFooter.tsx`)

Displayed on every page:

- **Contact info** — Address (tappable — opens the device's map app via `MapsLink`), phone, email
- **Social links** — YouTube, Facebook, Instagram
- **Quick links** — Common pages
- **Copyright** — Auto-updates year
- **Accessibility statement**

---

## Routing & Pages

### Development-only Routes

- `/dev/blocks` — Gallery of every registered content block, rendered through the
  real serialise → parse → render pipeline rather than by importing the
  components directly, so it exercises the same path a live post does. Useful
  when building a block: no need to create a draft post to look at it.
- `/dev/blocks/editor` — Harness that mounts the real editor with the real
  Blocks sidebar and inspector, with no auth, no database and no save. It exists
  because the real editor lives behind `/login` and a post record, which makes
  the editor UI hard to exercise otherwise. Shows the stored HTML and a live public render
  beneath the editor, so serialisation problems are visible as you type, and
  exposes the TipTap instance as `window.editor` for console work.

Both call `notFound()` when `NODE_ENV === "production"`. They mount admin UI
without an auth check, so they must never be reachable on the live site.

### Public Pages (No Auth Required)

| Route | File | Purpose |
|-------|------|---------|
| `/` | `app/page.tsx` | Home page — hero, featured sermon, CTAs |
| `/about` | `app/about/page.tsx` | About church, team, vision, mission |
| `/beliefs` | `app/beliefs/page.tsx` | Statement of faith, doctrine |
| `/sermons` | `app/sermons/page.tsx` | Latest message as video (with an audio switch), series/month filters, a guest-speakers toggle and free-text search over the full archive |
| `/sermons/[id]` | `app/sermons/[id]/page.tsx` | Individual sermon — a **Watch/Listen** switch (`components/sermons/SermonWatchListen.tsx`, the same `ModeSwitch`/`ListenPane` the featured card uses) when a confident audio pairing exists, otherwise the plain YouTube embed; plus skip-to-sermon and next steps. Title/meta rows stay server-rendered (no CLS); only the player area switches |
| `/contact` | `app/contact/page.tsx` | Contact form, address, hours |
| `/portal/design/request` | `app/portal/design/request/page.tsx` | Ask the design team for something. Staff-only — gated by the `/portal` middleware, which requires a linked `hr_staff` row. Name and email default from the staff record; every request is fast-tracked |
| `/design-request/[token]` | `app/design-request/[token]/page.tsx` | The requester's own tracker, reached by share token rather than a login — status, the brief as submitted, every revision's files, and buttons to ask for changes or close it. `robots: noindex` |
| `/give` | `app/give/page.tsx` | Giving info — bank details, online giving |
| `/shop` | `app/shop/page.tsx` | Store front — published products grid with category filter chips (`ShopProductGrid`), editorial `/links` style |
| `/shop/[slug]` | `app/shop/[slug]/page.tsx` | Product detail — gallery, size/colour variant picker, add to basket |
| `/shop/cart` | `app/shop/cart/page.tsx` | Basket (client, zustand + localStorage) |
| `/shop/checkout` | `app/shop/checkout/page.tsx` | Contact details + embedded Stripe Payment Element |
| `/shop/checkout/success` | `app/shop/checkout/success/page.tsx` | Order confirmation; clears the basket |
| Also served at `shop.destinytees.uk/*` | `next.config.ts` `rewrites()` | Legacy subdomain host-rewrites to `/shop/*` |
| `/visit` | `app/visit/page.tsx` | First-time visitor guide, parking, service times |
| `/new-here` | `app/new-here/page.tsx` | Onboarding for new members |
| `/hire` | `app/hire/page.tsx` | Venue hire enquiry form |
| `/serve` | `app/serve/page.tsx` | Volunteer opportunities |
| `/connect` | `app/connect/page.tsx` | Connect groups (small groups) |
| `/kids` | `app/kids/page.tsx` | Kids ministry (ages 0-11) |
| `/youth` | `app/youth/page.tsx` | Youth ministry (ages 11-18) |
| `/young-adults` | `app/young-adults/page.tsx` | Young adults (18-30s) |
| `/missions` | `app/missions/page.tsx` | Mission partners, outreach |
| `/alpha` | `app/alpha/page.tsx` | Alpha course info, next event |
| `/bible-course` | `app/bible-course/page.tsx` | The Bible Course (Bible Society), next event |
| `/cap-money` | `app/cap-money/page.tsx` | CAP Money Course (Christians Against Poverty), next event. CTAs fall back to `/contact` when nothing is scheduled |
| `/song-requests` | `app/song-requests/page.tsx` | Guests search Spotify and request clean songs at an event; shows now playing and up next. Not indexed. `components/song-requests/SongRequestsClient.tsx` |
| `/talent-show` | `app/talent-show/page.tsx` | Talent show audience vote, reached by QR code: tap an act to vote, one vote per phone, changeable while open. Not indexed. `components/talent-show/TalentVoteClient.tsx` |
| `/talent-show/screen` | `app/talent-show/screen/page.tsx` | Big-screen view: QR code and running vote count, then ranked results once an admin reveals them. Polls every 3s. `components/talent-show/TalentScreenClient.tsx` |
| `/whats-on` | `app/whats-on/page.tsx` | Events listing — featured-event banner, then upcoming events grouped by month |
| `/whats-on/[slug]` | `app/whats-on/[slug]/page.tsx` | On-site event page — one per ChurchSuite *series*, with all upcoming sessions, sanitised description, map link, signup and .ics |
| `/connect-card` | `app/connect-card/page.tsx` | Prayer requests, connection form |
| `/jobs` | `app/jobs/page.tsx` | Job listings |
| `/jobs/[slug]` | `app/jobs/[slug]/page.tsx` | Job detail page |
| `/training` | `app/training/page.tsx` | `/training` resource library — category → subgroup (optional password) → post |
| `/training/[categorySlug]` | `app/training/[categorySlug]/page.tsx` | A training category — its subgroups |
| `/training/[categorySlug]/[subgroupSlug]` | `app/training/[categorySlug]/[subgroupSlug]/page.tsx` | A subgroup's post list (may prompt for the subgroup password) |
| `/training/[categorySlug]/[subgroupSlug]/[postSlug]` | `app/training/[categorySlug]/[subgroupSlug]/[postSlug]/page.tsx` | A single training post — course material with progress tracking and timed modules |
| `/baptism` | `app/baptism/page.tsx` | Baptism sign-up |
| `/child-dedication` | `app/child-dedication/page.tsx` | Child dedication request |
| `/volunteer` | `app/volunteer/page.tsx` | Volunteer sign-up form |
| `/help` | `app/help/page.tsx` | Help centre / FAQ |
| `/links` | `app/links/page.tsx` | The main Linktree-style page (`link_pages` slug `main`), built in `/admin/links`. Chrome-free like `/nfc`. Rendered by `components/links/LinkPageRoute.tsx` → `LinkPageView`; falls back to the six hardcoded Next Steps in `lib/linksSteps.ts` if the database can't answer, so it is never blank |
| `/links/[slug]` | `app/links/[slug]/page.tsx` | Any other links page (youth, a course, a conference). Unpublished or unknown slugs are a 404; `/links/main` is a 404 (it would duplicate `/links`). Pages marked "hide from search" are `noindex` and left out of the sitemap |
| `/nfc` | `app/nfc/page.tsx` | "Digital back of seats" — what an NFC tag or QR code on a seat opens during a service. Standalone (no header, footer, site popup or smart search) and `noindex`. Connect Card and Giving are hardcoded fixtures; everything else comes from `nfc_tiles`, including event tiles that resolve against the live ChurchSuite feed and hide themselves once the event has run |
| `/twelvetwo` | `app/twelvetwo/page.tsx` | Destiny 12:2 recovery course info page |
| `/dckids` | `app/dckids/page.tsx` | Destiny Kids Camp 2026 campaign page |
| `/accessibility` | `app/accessibility/page.tsx` | Accessibility statement (conformance target, known issues, review date, feedback route) plus the reduced-motion / glass-FX preferences toggle (`app/accessibility/AccessibilityPreferences.tsx`, client component) |
| `/privacy` | `app/privacy/page.tsx` | Privacy policy |
| `/terms` | `app/terms/page.tsx` | Terms of use |
| `/safeguarding` | `app/safeguarding/page.tsx` | Safeguarding policy |
| `/data-gdpr` | `app/data-gdpr/page.tsx` | Data & GDPR policy |
| `/app` | `app/app/page.tsx` | Destiny One landing page: coming 2027, pre-order / pre-register buttons, a one-minute film (`public/img/destiny-one/film.mp4` in `VideoPlayer`, rendered from `apps/campaign-videos` `DestinyOneFilm`; the music credit under it is required by its CC BY licence), features, appearance, safeguarding rules, FAQ. Screens are the real app (web build, sample people) from `public/img/destiny-one/`, in Apple's iPhone 18 Pro frame (`components/devices/DeviceFrames.tsx`; licence note there). Store buttons come from `webStoreLinks()` and read "Coming soon" until `D1_IOS_STORE_URL` / `D1_ANDROID_STORE_URL` are set |
| `/discover` | `app/discover/page.tsx` | "Behind the build": before/after sliders of the old WordPress site vs the new one (home, visit, what's on, give, alpha, shop, plus the home page on a phone) inside Apple's MacBook Pro and iPhone frames, the Lighthouse numbers, what makes it fast and accessible, how Smart Search works, and the stack. Images in `public/img/discover/` |
| `/governance` | `app/governance/page.tsx` | Transparency page: charity + company registration details, trustees/directors, charitable objects, five-year financial history and filings. Data comes live from the Charity Commission and Companies House APIs via `lib/governance.server.ts`, cached weekly (`revalidate = 604800`), falling back to a stored snapshot per-regulator when a key is missing or an API is down |
| `/administration` | `app/administration/page.tsx` | Stale-bookmark redirect to `/admin` |
| `/auth/callback`, `/auth/confirm` | `app/auth/callback/route.ts`, `app/auth/confirm/route.ts` | Supabase OAuth callback and email-OTP verification route handlers |
| `/[slug]` | `app/[slug]/page.tsx` | Dynamic catchall — looks up a published row in the `posts` table. At ≥1600px viewport the layout becomes a three-track grid with a promo card in each margin (see `posts/PostRails.tsx`); the 768px article column is unchanged at every width |

### Admin Pages (Auth Required, Checked in `middleware.ts`)

All admin/staff features live under a single `/admin` prefix with one login at `/login`.
Each section requires a specific access-level role (see
[Authorization Layers](#authorization-layers)); Super Admins get everything.

| Route | File | Purpose |
|-------|------|---------|
| `/login` | `app/login/page.tsx` | Staff sign-in. On success (or on revisiting while already signed in), shows a "choose a system" screen — Admin (`/admin`) and Portal (`/portal`) cards, greyed out for whichever the account can't open (`getSystemAccess` in `lib/staffPortalAuth.ts`) |
| `/emergency` | `app/emergency/page.tsx` | Break-glass status page, opened only by the emergency sign-in during an outage (see `lib/outage.ts` in Libraries & Utilities). Not indexed |
| `/login/2fa` | `app/login/2fa/page.tsx` | Two-factor sign-in, the second step for every account with an admin role (middleware sends them here until the session is `aal2`). First time: set up an authenticator app (QR code or typed key), confirm a code, then the 8 backup codes are shown once and must be ticked as saved. After that: a 6-digit code each sign-in, or "Use a backup code". `?next=` goes through `safeNextPath()` (only `/admin…` or `/login`). Signed-out or non-admin visitors go to `/login` |
| `/admin/forgot-password` | `app/admin/forgot-password/page.tsx` | Password reset request |
| `/admin/reset-password` | `app/admin/reset-password/page.tsx` | Password reset form. A password Supabase refuses (found in a data breach, or too weak) gets an explanation panel from `passwordRejection()` instead of a raw error |
| `/admin` | `app/admin/page.tsx` | Admin dashboard home |
| `/admin/banner` | `app/admin/banner/page.tsx` | Manage site banners, with an optional Show from / Hide after window |
| `/admin/popup` | `app/admin/popup/page.tsx` | Manage pop-ups |
| `/admin/redirects` | `app/admin/redirects/page.tsx` | Manage URL redirects — click counts and a per-link QR code |
| `/admin/status` | `app/admin/status/page.tsx` | Status page incidents (Site Admin): post an outage, amber alert or maintenance for chosen parts of the website / Destiny One, add timeline updates, change, resolve, reopen. Shown on status.destinytees.uk |
| `/admin/analytics` | `app/admin/analytics/page.tsx` | Which links, QR codes and tiles people actually use, plus whole-site traffic. Three tabs: Short links, In person (`/nfc` + `/links`), Whole site (Vercel Web Analytics) |
| `/admin/cache` | `app/admin/cache/page.tsx` | Invalidate ISR cache |
| `/admin/posts` | `app/admin/posts/page.tsx` | Standalone content pages |
| `/admin/training` | `app/admin/training/page.tsx` | Training top level — manage categories |
| `/admin/training/[categoryId]` | `app/admin/training/[categoryId]/page.tsx` | A category's subgroups — add/edit/reorder the subgroups inside one training category |
| `/admin/training/[categoryId]/[subgroupId]` | `app/admin/training/[categoryId]/[subgroupId]/page.tsx` | A subgroup's folders and posts — the course-material editor, with fuzzy search over posts |
| `/admin/alpha` | `app/admin/alpha/page.tsx` | Manage Alpha **and Youth Alpha** events — wrapper over `CourseAdminPage` |
| `/admin/bible-course` | `app/admin/bible-course/page.tsx` | Manage The Bible Course events — wrapper over `CourseAdminPage` |
| `/admin/cap-money` | `app/admin/cap-money/page.tsx` | Manage CAP Money Course events — wrapper over `CourseAdminPage` |
| `/admin/recovery` | `app/admin/recovery/page.tsx` | Manage Recovery course events — wrapper over `CourseAdminPage` |
| `/admin/featured-course` | `app/admin/featured-course/page.tsx` | Choose the What's On featured course |
| `/admin/featured-event` | `app/admin/featured-event/page.tsx` | Promote one ChurchSuite event — picker plus headline/blurb/image/CTA overrides and a promote window |
| `/admin/event-popup` | `app/admin/event-popup/page.tsx` | Copy for the popup advertising the featured event (writes `popup_*` on the same row) |
| `/admin/nfc` | `app/admin/nfc/page.tsx` | Tiles on the `/nfc` page — add/edit/reorder/hide. A ChurchSuite form embed, artwork + copy + CTA, or an event picked from the live calendar (events without a framable signup are shown disabled with the reason) |
| `/admin/links` | `app/admin/links/page.tsx` | Links pages list — 30-day views/clicks per page, create from a theme preset or as a copy, delete (not `main`) (Event Admin) |
| `/admin/links/[id]` | `app/admin/links/[id]/page.tsx` | The links page editor (`components/admin/links/LinksEditor.tsx`): Blocks, Appearance, Profile, Settings, Responses and Stats tabs beside a live phone preview. `?tab=` deep-links a tab (Event Admin) |
| `/admin/song-requests` | `app/admin/song-requests/page.tsx` | Connect the church Spotify account, open/close requests, name the event, set limits, remove requests (Event Admin) |
| `/admin/talent-show` | `app/admin/talent-show/page.tsx` | Add, edit, reorder, hide and delete acts; open/close voting; reveal results on the screen; clear votes after a rehearsal; download the QR code; live totals; a Judges' X's stepper per act (each X adds 2 votes to the score) (Event Admin) |
| `/admin/hr` | `app/admin/hr/page.tsx` | HR dashboard (staff, leave, jobs, documents, reviews, checklists) (HR Admin) |
| `/admin/hr/staff` | `app/admin/hr/staff/page.tsx` | Staff directory — searchable list of every staff record, filterable by employment type and status (HR Admin) |
| `/admin/hr/staff/[id]` | `app/admin/hr/staff/[id]/page.tsx` | Staff record — profile, leave, reviews, documents, live checklists (HR Admin) |
| `/admin/hr/leave` | `app/admin/hr/leave/page.tsx` | Leave queue — pending/approved requests across all staff, approve/decline with remaining-balance context (HR Admin) |
| `/admin/hr/jobs` | `app/admin/hr/jobs/page.tsx` | Job board editor — create/edit/close listings that feed the public `/jobs` page (HR Admin) |
| `/admin/hr/applications` | `app/admin/hr/applications/page.tsx` | Job applications — review submissions and move each through its status pipeline (HR Admin) |
| `/admin/hr/documents` | `app/admin/hr/documents/page.tsx` | Documents — upload/categorise staff and org-wide files surfaced in `/portal` (HR Admin) |
| `/admin/hr/reviews` | `app/admin/hr/reviews/page.tsx` | Reviews — schedule and record staff performance/probation reviews (HR Admin) |
| `/admin/hr/checklists` | `app/admin/hr/checklists/page.tsx` | Onboarding/offboarding checklist templates (HR Admin) |
| `/portal` (closed) | `app/portal/layout.tsx` | **Closed, coming Summer 2027.** While `PORTAL_OPEN` in `lib/portalStatus.ts` is false, the layout shows a "Coming Summer 2027" panel to everyone (no sign-in needed), every other `/portal/*` path redirects to `/portal`, and `/api/portal/*` answers 404 before any auth. The pages below are kept intact for the relaunch: set the flag to `true` to reopen |
| `/portal` | `app/portal/page.tsx` | Staff self-service dashboard — holiday balance, onboarding progress, next review, open design requests and document count as cards linking into each section. Separate auth boundary from `/admin`; see [Authorization Layers](#authorization-layers) |
| `/portal/profile` | `app/portal/profile/page.tsx` | Own profile fields (department, employment, dates) plus account settings — profile picture, email, password |
| `/portal/team` | `app/portal/team/page.tsx` | Directory of colleagues with a portal login — name, role, department, work email, picture. Searchable client-side; never shows phone or anything else from `hr_staff` |
| `/portal/reviews` | `app/portal/reviews/page.tsx` | Own onboarding checklist (tick off items) and review history (dates/type only — see `GET /api/portal/reviews`, which never sends `hr_reviews.summary`) |
| `/portal/leave` | `app/portal/leave/page.tsx` | Staff self-service — request and withdraw own leave |
| `/portal/documents` | `app/portal/documents/page.tsx` | Staff self-service — download own + org-wide documents |
| `/portal/design` | `app/portal/design/page.tsx` | Staff self-service — own design requests, plus a link to `/portal/design/request` to file a new one. Matched by staff link *and* by email, so requests filed before this page existed still appear |
| `/admin/destiny-one` | `app/admin/destiny-one/page.tsx` | Destiny One overview: requests waiting, active members, open invites, paused groups (Destiny One Admin) |
| `/admin/destiny-one/requests` | `app/admin/destiny-one/requests/page.tsx` | Approve access requests as adult or under 18 (optional DOB, name fix, communities), or decline; optional ChurchSuite lookup (Destiny One Admin) |
| `/admin/destiny-one/invites` | `app/admin/destiny-one/invites/page.tsx` | Invite one or many people by email with age, leader role and communities; resend, revoke (Destiny One Admin) |
| `/admin/destiny-one/members` | `app/admin/destiny-one/members/page.tsx` | Everyone with an account; panel to fix name, age, leader roles, suspend, delete (Destiny One Admin) |
| `/admin/destiny-one/communities` (+ `/[id]`) | `app/admin/destiny-one/communities/**` | Communities, their Announcements and department groups with live people/adult counts and pause reasons; add/remove people, roles, create/archive groups with a live rule check. What a chat is linked to is picked with `components/admin/destinyOne/LinkSelect.tsx` (options from `/api/admin/destiny-one/link-options`). No message content (Destiny One Admin) |
| `/admin/destiny-one/safeguarding` | `app/admin/destiny-one/safeguarding/page.tsx` | Queue, reports, all groups, manual pause, and the reason-gated, audited transcript viewer (Safeguarding Admin) |
| `/admin/destiny-one/feedback` | `app/admin/destiny-one/feedback/page.tsx` | "Report a problem" and "Send feedback" from the app: New / Done / All, the text, who sent it, phone and app version, crash-report id; mark done or reopen (Destiny One Admin) |
| `/admin/destiny-one/checklists` | `app/admin/destiny-one/checklists/page.tsx` | Team checklists for the app's Church tab: per team, who gets sent checklists by email, and each checklist (edit parts and tasks, numbers to ask for, ChurchSuite rota names, show or hide); Sent tab with every checklist sent, what wasn't done, numbers and answers (Destiny One Admin). Also in D1 Admin (Mac) under Destiny One |
| `/admin/destiny-one/settings` | `app/admin/destiny-one/settings/page.tsx` | Invite-only vs open to requests, invite expiry, minimum app builds per platform + update message, maintenance switch, DestinyAI on/off; retention and ChurchSuite status read-only (Destiny One Admin) |
| `/admin/sermons` | `app/admin/sermons/page.tsx` | Publish sermon audio to Buzzsprout (video keeps going to YouTube separately); add/remove YouTube playlists as sermon series; run the AI speaker review or manually search-and-correct any sermon's speaker; a read-only recent-episodes list showing pairing status (Sermon Admin) |
| `/admin/design` | `app/admin/design/page.tsx` | Design ticket queue — search, status/priority/mine filters, inline Claim. Defaults to "Needs someone" rather than everything (Design Admin) |
| `/admin/design/[id]` | `app/admin/design/[id]/page.tsx` | Ticket detail — brief, requester, the thread, the deliverable uploader, and only the transition buttons `canTransition` allows from here (Design Admin) |
| `/admin/store` | `app/admin/store/page.tsx` | Store — product list |
| `/admin/store/products/new` | `app/admin/store/products/new/page.tsx` | Create a product (name → editor) |
| `/admin/store/products/[id]` | `app/admin/store/products/[id]/page.tsx` | Product editor — details, photos, size/colour variants, stock |
| `/admin/store/hero` | `app/admin/store/hero/page.tsx` | Shop hero slides — add/edit/reorder rotating hero |
| `/admin/store/orders` | `app/admin/store/orders/page.tsx` | Orders list |
| `/admin/store/orders/[id]` | `app/admin/store/orders/[id]/page.tsx` | Order detail — mark fulfilled/cancelled/refunded |
| `/admin/users` | `app/admin/users/page.tsx` | Manage admin logins and their access-level roles (Super Admin only) |
| `/admin/help` | `app/admin/help/page.tsx` | Help: the admin video series. The welcome video for everyone, then one how-to per role the viewer holds (Super Admin sees all; unfilmed ones read "Coming soon"), links to the sandbox and a full re-run of onboarding, and the music credit. The list is `lib/adminHelpVideos.ts`. Open to every admin (`OPEN_PATHS`) |
| `/admin/onboarding` | `app/admin/onboarding/page.tsx` | What each access level gets (welcome, videos, sandbox), open the sandbox or their videos as that role, and the admin previewed from their side (Super Admin only) |
| `/admin/schedule` | `app/admin/schedule/page.tsx` | Schedule (any admin): a week at a time, everything set to go live or come down at a set time: posts (`publish_from`/`publish_until`), the sitewide banner and popup (`starts_at`/`ends_at`), and `/links` blocks. Data from `GET /api/admin/schedule?from&to` (open path; reads only the sources the caller's roles cover, and lists any it couldn't read in `failed`). Logic in `lib/adminSchedule.ts`, tested in `tests/unit/admin-schedule.spec.ts` |
| `/admin/inbox` | `app/admin/inbox/page.tsx` | Inbox (any admin): the full-page view of the notification bell, filtered to the caller's roles. Unread, All and per-section filters, mark all as read, and a LoadFailed state when the list can't be fetched (`failed` from `lib/useNotifications.ts`) |
| `/admin/audit` | `app/admin/audit/page.tsx` | Audit log — everything anyone does in the admin. Ask it in plain English ("who added the Faith Hoodie to the store?") or read it: search, filter by person/area/kind/date, open any entry for the field-by-field before and after. Second tab holds the weekly AI reports (Super Admin only) |

#### Admin navigation, search and keyboard shortcuts

Everywhere you can go inside `/admin` is declared once, in
[`lib/adminNav.ts`](#libadminnavts). The sidebar, the header breadcrumbs, the
dashboard's "Manage" grid, the mobile tab bar and the ⌘K palette all render from
that one list, so adding a section means editing one file.

**The desktop sidebar is arranged by [`lib/adminSidebar.ts`](#libadminsidebarts)**
(December 2026 Apple-style refresh). Pages sit under always-open section
headings (Destiny One, Website, Store, Team, Admin) with no dropdowns. Three
families of pages are one sidebar row each and become a segmented row of tabs
in the toolbar instead: Announcements (Banner, Popup, Featured event, Event
popup), Courses (Featured, Alpha, Bible Course, CAP Money, 12:2) and People and
HR (its eight pages). The footer has the health light, fed by
`GET /api/admin/health` (open incidents on the status page, open to every
admin; "Status unknown" rather than "All systems working" when it can't tell),
and the account row linking to `/admin/profile`.

**On a phone the sidebar becomes a tab bar.** Below `md` the desktop `<aside>`
is replaced by `components/admin/AdminTabBar.tsx`, pinned to the bottom of the
viewport — the shape phones actually use, and one tap per section instead of the
hamburger drawer's two or three. A tab is a *group*, not a page: a super admin
can see around forty pages but only eleven groups, so `tabsFor(roles)`
projects `ADMIN_GROUPS` down to one tab per top-level entry. Ungrouped items
(Dashboard, Posts, Training) are their own tabs, a
group left with one visible item collapses to a plain link, and a group with
several opens a bottom `Sheet` listing its pages with their descriptions.

The row scrolls when it has to and centres itself when it doesn't — a store
admin's two tabs sit in the middle, a super admin's eleven overflow and swipe.
That is `justify-content: safe center` on `.admin-tabbar-scroll` in
`app/globals.css`, not a Tailwind utility: plain `center` would centre the
overflow as well, putting the first tabs off the left edge where scrolling can
never reach them. The bar auto-scrolls the active tab into view on every route
change, so arriving from a breadcrumb or the ⌘K palette still shows you where
you are.

The mobile top bar in `AdminSidebar.tsx` keeps the logo, ⌘K, the theme toggle
and an account button — the last opens a `Sheet` with your email, "View site"
and Sign out, which used to live at the foot of the drawer and would otherwise
have nowhere to go. It also renders `breadcrumbsFor(pathname)`; below `md`
`AdminHeader` is hidden, so before this there was nothing on a phone saying
which page you were on.

**Route transitions.** `app/admin/template.tsx` wraps admin pages in React's
`<ViewTransition name="admin-page">` (stable in React 19.3; Next 16.4 needs no
config flag — the old `experimental.viewTransition` option was removed). Pages cross-fade instead
of snapping, and the tab bar's active pill — the one element named
`admin-tab-pill` in the document at a time — morphs from the old tab's box to
the new one in the same frame, which is what makes switching tabs read as glass
moving rather than two highlights blinking. The keyframes and the
reduced-motion opt-out are at the foot of `app/globals.css`; the flag is
app-wide but nothing outside `/admin` renders a `ViewTransition`, so the public
site navigates exactly as it did.

**Finding things.** Every list page has the same toolbar — fuzzy search on the
left, status filter chips with live counts beside it, a "showing x of y" count
on the right — built on [`lib/useAdminList.ts`](#libuseadminlistts). Search,
filters and sort are mirrored into the query string, so a filtered list is a
link you can send someone and Back behaves. `/` jumps to the search box.

**⌘K palette** (`components/admin/AdminCommandPalette.tsx`) searches two things
at once: admin pages and quick actions locally from the registry, and real
records — posts, products, orders, redirects, training, course dates, users —
from `GET /api/admin/search`. Opening it with an empty box lists your recently
visited sections. Records are role-filtered server-side, so a Store Admin's
results contain orders and products and nothing else.

| Shortcut | Does |
|----------|------|
| `⌘K` / `Ctrl-K` | Open the palette |
| `?` | Keyboard shortcut help |
| `/` | Focus the current list's search box |
| `g` then `d`/`p`/`t`/`s`/`o`/`r`/`b`/`u` | Dashboard, Posts, Training, Store, Orders, Redirects, Banner, Users |

HR is in the sidebar and dashboard grid like any other section, but it is
deliberately excluded from the ⌘K palette's record search — staff records,
leave reasons and applicant CVs shouldn't surface in a fuzzy search box,
regardless of who's searching. See `app/api/admin/search/route.ts`.

---

## Components

### Global Components

#### `ui/Button.tsx`
**Client-safe, no directive.** The site's one button. Before it existed there was no UI layer
at all: every button was a hand-written Tailwind string, and a survey found ~60 variations of
the orange pill alone — same intent, drifting padding and shadow.

```tsx
<Button href="/contact" size="lg">Find out more</Button>
<Button variant="onDark" onClick={openSignup}>Sign up</Button>
```

| Prop | Values | Notes |
|---|---|---|
| `variant` | `primary` · `secondary` · `outline` · `accentOutline` · `onDark` · `glass` | `accentOutline` is the orange-outline-fills-on-hover secondary CTA (previously pasted separately in three files); `onDark`/`glass` are for hero photography |
| `shape` | `pill` (default) · `soft` · `card` | `soft` is `rounded-xl`, the `/admin` chrome; `card` is the larger icon+label CTAs (Give Online, Text to Give) |
| `size` | `xs` · `sm` · `md` · `lg` · `xl` · `cta` · `icon` | `sm` is the `/admin` default; `icon` is 44px square for icon-only buttons |
| `href` | string | Renders `next/link`; `http(s):`/`mailto:`/`tel:` get an external anchor |
| `fullWidth` | boolean | |
| `loading` | boolean | Shows a spinner, sets `aria-busy`, disables the button; label stays in place |

Every size is a padding cluster that already existed in the codebase (`px-6 py-3` appeared
14×, `px-7 py-3` 13×, `px-6 py-2.5` 13×), so adopting it does not shift anything by a few
pixels. It also adds focus-visible rings and disabled states, which most of the hand-written
buttons lacked.

> **Do not override padding through `className`.** `lib/cn.ts` is a plain join with no
> Tailwind conflict resolution (no `tailwind-merge`), so a `px-7` beating a size's `px-6`
> depends on stylesheet order rather than anything guaranteed. Add a size instead.
>
> Genuinely one-off buttons should stay plain `<button>` elements — this is for the repeated
> cases. Migration is opportunistic; most call sites are still hand-written strings.

#### `ui/Container.tsx` / `ui/Section.tsx`
**Server-safe, no directive.** The horizontal frame (`Container`, three widths — `prose`
`max-w-3xl`, `content` `max-w-5xl`, `wide` `max-w-7xl` default) and a page section (`Section`
— tinted band via `tone` reusing the block system's `TONE_SURFACE`, plus a `dark` tone
`Section` adds itself since the block system has no equivalent; padding via `padding`:
`sm` `py-12 sm:py-16`, `md` `py-16 sm:py-20` default, `lg` `py-20 sm:py-28`). Replace the
`mx-auto max-w-* px-4 lg:px-8` / `py-*` pairs that were hand-written at ~67 and ~130+ call
sites respectively.

#### `ui/SectionHeading.tsx` / `ui/Eyebrow.tsx`
**Server-safe, no directive.** `Eyebrow` is the exact `text-xs font-bold uppercase
tracking-widest text-destiny-orange` string, pulled out of `components/blocks/tokens.ts`'s
`EYEBROW` constant so it's reachable without importing the block system. `SectionHeading`
is eyebrow + heading + lead + an optional action link, one ramp replacing six per-section
variants. Both carry the `FONT_ROBOTO` inline escape hatch documented under Content Blocks
below — `h1,h2,h3` are unlayered Arial in `globals.css`.

#### `ui/Card.tsx`
**Server-safe, no directive.** The card shell (`CARD_SHELL`/`CARD_HOVER` from
`components/blocks/tokens.ts`, promoted). Pass `href` to make the **whole card** the link —
motivated by `GetInvolvedSection`, whose image scaled on `group-hover` across the entire
card while only a small pill at the bottom was actually clickable. `interactive` gets the
hover lift without a link, for cards whose action lives inside them.

#### `ui/Icon.tsx`
**Server-safe, no directive.** Wraps a Material Symbols ligature span. Decorative
(`aria-hidden`) by default — pass `label` only when the icon IS the control or carries
meaning no adjacent text repeats. Exists because the icon font renders by literal ligature
text (`play_arrow`, `volunteer_activism`, …), which a screen reader reads verbatim on any
span not marked `aria-hidden`; roughly 500 of ~570 such spans site-wide have been converted.
The icon font is **subset** to the names in `lib/iconNames.ts` (see Libraries & Utilities) —
any name outside that list renders as its literal text.

#### `ui/PageHero.tsx` / `ui/MediaBanner.tsx`
**Server-safe, no directive.** `PageHero` (generalised from `components/ministry/
MinistryHero.tsx`) is the inner-page hero: sharp photo via `next/image priority`, two scrim
layers, Roboto semibold heading, optional `chips` and `actions`. `MediaBanner` is the
inset blurred-photo CTA banner (`WorshipWithUsSection`, `ConnectGroupsBanner`, …) — copy
left, stacked buttons right. Both replace the CSS-`background-image` / independently-pasted
blur+scrim idiom that had accumulated across ~8–11 files.

#### `ui/PhotoSlideshow.tsx`
**Client component.** One 4:3 (or `ratio="3/2"` for all-landscape sets) rounded frame that crossfades (1.4s) between photos every 12 seconds,
with a pause button and dot buttons in a dark pill bottom-left. Replaced every bento-style photo
grid beside body copy (`/serve` "You have something to offer", `/visit` "In the service", `/connect-card`, `/alpha` "The Topics", and the
`/kids`, `/youth`, `/young-adults` split sections, which used the now-deleted
`ministry/ImageMosaic`). The long interval is deliberate: beside copy it should read as a photo
that occasionally changes, not as motion. No auto-advance under "Reduce animations" or the OS
setting; the pause button covers WCAG 2.2.2 for everyone else. A photo's optional `position` sets
`object-position`, for a portrait shot cropped into the landscape frame.

#### `ui/Field.tsx` (`Field`, `TextareaField`, `SelectField`)
**Client component.** The one input shape: generates an id, wires `label`/`aria-describedby`/
`aria-invalid`, and renders a hint or an error. Replaces three competing `inputClass`
constants plus a fourth written inline in `ContactForm`.

#### `ui/Badge.tsx` / `ui/Disclosure.tsx`
**Server-safe, no directive.** `Badge` is a status/category pill with semantic tones
(`success`/`warning`/`danger`/`info` map onto the `--color-*-bg`/`-fg` pairs in
`globals.css`, plus `neutral`/`accent`/`onDark`). `Disclosure` is a `<details>`/`<summary>`
expand-collapse row with no client JS — used for `/visit`'s FAQ, which used to be seven
permanently-open `<div>`s despite shipping `FAQPage` JSON-LD.

`/dev/ui` is the gallery for all of the above — every variant of every primitive on one
page, the `components/ui/` sibling of `/dev/blocks`. 404s in production.

#### `ui/BackgroundVideo.tsx`
**Client component.** A decorative autoplaying hero video that honours the site's
reduced-motion preference (`AccessibilityContext`, which mirrors the OS setting) by simply
not rendering when it's on, rather than looping regardless — used on `/serve` and `/alpha`.

#### `ui/VideoPlayer.tsx`
**Client component.** A content video with the site's own controls (big play button, orange
scrubber, play/pause, mute, time, fullscreen that keeps the overlay; keys: space/k, arrows
±5s, m, f) and optional **checkpoints** that pause playback and offer choices:

```tsx
<VideoPlayer
  src={url}
  label="What to expect at Destiny Church"
  checkpoints={[{ at: 6, options: [{ label: "Continue" }, { label: "Jump to 0:10", seekTo: 10 }] }]}
/>
```

Checkpoints are polled per animation frame (not `timeupdate`, which overshoots by up to
250ms) and fire only when playback runs *through* them — scrubbing past one does not stop
the video, seeking back before it re-arms it. Never autoplays. Used on `/visit`.

#### `ui/Modal.tsx`
**Client component (`"use client"`).** The shared dialog shell.

```tsx
<Modal open={open} onClose={close} title="Team sign-in" size="sm">
  {children}
</Modal>
```

| Prop | Values | Notes |
|------|--------|-------|
| `open` | `boolean` | Renders nothing when false; no portal is mounted |
| `onClose` | `() => void` | Fired by Escape, the close button, and the backdrop |
| `title` | `string` | Becomes the dialog's accessible name (`aria-labelledby`) |
| `description` | `string?` | Optional sub-line; wired to `aria-describedby` |
| `size` | `"sm" \| "md" \| "lg"` | `max-w-md` / `max-w-2xl` / `max-w-3xl`. Default `md` |
| `showClose` | `boolean` | Default true |
| `closeOnBackdrop` | `boolean` | Default true; turn off for forms where a stray click loses typed input |
| `footer` | `ReactNode?` | Pinned below the scrolling body |

Portals to `document.body` at `z-[200]`, traps Tab inside the panel, returns
focus to whatever opened it, and locks body scroll — restoring the *previous*
`overflow` value rather than blanking it. Entrance animation is the CSS keyframes
`.dc-modal-backdrop` / `.dc-modal-panel` in `globals.css`, with a
`prefers-reduced-motion` block.

> Before it there were six one-off
> modals and only `NfcTileModal` had real dialog semantics — its own header
> comment notes the others have "no role, no focus management and no trap". New
> modals should use this; the existing six can migrate when next touched.

#### `ChurchHeader.tsx`
- **What:** Site navigation header
- **Props:** None (client component; holds its own open/submenu/scroll state and reads `useBannerBars()` + `usePathname()`)
- **Behavior:**
  - Desktop: horizontal menu bar; "About" and "What's on" open hover **dropdowns** (`Dropdown`) rendered as white rounded cards that fade in with a staggered per-item reveal (a brief close delay keeps them from flickering shut between the trigger and the card)
  - Mobile: an animated hamburger (bars morph into an X) toggles a **full-screen brand-colour overlay** (`fixed inset-0`, `bg-destiny-orange/60 backdrop-blur`, a sibling of `<header>`) with **drill-down submenus** (`mobileSubmenu` state) and a top-down reveal; scrolling auto-closes it
  - The top-level list and the active submenu's list are laid out side by side in a `width: 200%` flex row that translates `-50%`/`0` (`transition: transform 0.38s cubic-bezier(0.4, 0, 0.2, 1)`) to switch between them — a real slide left/right rather than an unmount/mount swap. Both panels stay mounted; a `lastSubmenu` value (updated during render, not in an effect, guarded against re-render loops) keeps the submenu panel showing its last items while it slides back off-screen so it never goes blank mid-transition. The per-item stagger fade/translateY on entry is unchanged.
  - A scroll-driven **morph** reshapes the header pill (`progress` ramps 0→1 over `MORPH_DISTANCE`); surface is `glass glass-no-bloom` (no `glass-refract`, no cursor bloom or focus halo), fill alpha `0.6→0.78` (home) / `1→0.8` (inner pages)
  - Active route highlighting
  - Search is not in the header — it lives in `FloatingSmartSearch`
  - Self-suppresses: returns `null` on `/admin`, `/nfc`, and `/portal` (each is a chrome-free shell with its own minimal layout)
- Clears its conversation (`reset()`) whenever the menu closes, so reopening it starts fresh

#### `ChurchFooter.tsx`
- **What:** Sitewide footer (server component — awaits `isYouTubeQuotaExceeded()` to drop the Sermons link when the YouTube quota is blown)
- **Displays:** Brand blurb + address, three link columns (Church / Connect / Legal), copyright, Report a Bug, phone
- **Layout:** 4-column grid from `md:` up; on mobile the three link columns render as accordions via `FooterLinkGroup`
- **Address:** The four `ADDRESS` lines from `lib/churchInfo.ts` are one `MapsLink` wrapping an `<address>` — the whole block is a single tap target that opens the device's map app. What it *sends* the map app omits `ADDRESS.venue` (see `lib/maps.ts`), so the text on screen and the map query deliberately differ

#### `MapsLink.tsx` + `lib/maps.ts`
- **What:** Client component that wraps an address in a link to the device's map app
- **Why two URLs:** There's no single "open in maps" URL. `https://www.google.com/maps/search/?api=1&query=…` is the cross-platform default (Android and desktop hand it to Google Maps or the browser); `https://maps.apple.com/?q=…` is what iOS/iPadOS/macOS want, where Google Maps often isn't installed
- **Hydration:** The server always renders the Google URL; `useHydrated()` (the `useSyncExternalStore` snapshot in `lib/useHydrated.ts`) flips the href to Apple Maps after hydration on Apple devices. Sniffing the user agent during render instead would produce a server/client markup mismatch
- **`lib/maps.ts`:** Holds `DESTINY_CENTRE_MAP_QUERY` and `googleMapsUrl()`, `appleMapsUrl()`, `isApplePlatform()`, `deviceMapsUrl()`. The address comes from `lib/churchInfo.ts`; this only decides which map app
- **Printed vs. sent:** the UI prints `ADDRESS.venue` first, the map app gets the postal address without it — see `lib/maps.ts` below
- **Gotcha:** iPadOS reports a "Macintosh" user agent, so the Apple check also tests `navigator.maxTouchPoints > 1`
- **Gotcha:** because the visible text and the map query differ, callers should pass `aria-label` built from the children rather than letting it default to the query — WCAG 2.5.3 wants the accessible name to contain the visible text

#### `FooterLinkGroup.tsx`
- **What:** One footer link column — a client component so it can hold open/closed state
- **Mobile:** Collapsed accordion with a chevron header (~44px tap targets), so the footer isn't ~23 stacked links
- **Desktop:** Forced open with CSS only (`md:grid-rows-[1fr]`, `md:pointer-events-none`, chevron wrapper `md:hidden`) — no JS media query, so no hydration mismatch
- **Why it matters:** Links stay in the DOM at every breakpoint (SEO/crawl-safe). Collapsed panels also get `invisible` so hidden links leave the keyboard tab order
- **Gotcha:** The chevron's `md:hidden` lives on a plain wrapper `<span>` — the global `.material-symbols-rounded` rule in `app/globals.css` overrides Tailwind display utilities applied directly to the icon

#### `CookieBanner.tsx` + `lib/cookieConsent.tsx`
- **What:** GDPR cookie consent, split into **three categories** rather than a single on/off:
  - `essential` — always `true`, keeps the site running
  - `media` — third-party embeds: ChurchSuite forms, and YouTube in the live/sermon/missions players
  - `analytics` — Vercel Analytics
- **State:** `CookieConsentProvider` (a React context, hook `useCookieConsent`) holds the choice and persists it to `localStorage` under `destiny-cookie-consent`. `decided` is `true` once any choice is stored.
- **Banner behavior:**
  - Returns `null` under `/portal` (the staff self-service shell is chrome-free, like `/admin`)
  - Renders only after mount and only while no choice is stored (hydration-guarded so SSR/client markup match)
  - Two buttons: **"Accept all cookies"** (`allowAll` → media + analytics on) and **"Necessary cookies only"** (`denyOptional` → both off). Both link out to the Privacy Policy and Terms of Use
  - A finer `savePreferences({ media, analytics })` also exists for per-category control
  - While visible it publishes `--cookie-banner-clearance` on `<html>` (its top edge from the viewport bottom, plus a 12px gap); `ToastProvider` uses it as the sonner bottom offset so toasts (e.g. the first-visit Performance Mode toast) stack above the banner rather than over it
- **Gotcha:** Because consent loads from `localStorage` in an effect, `consent` is `null` on first render. Every gated component waits for `mounted` before reading it, so nothing embeds or tracks until the stored choice (or its absence) is known.

#### `AnalyticsGate.tsx`
- **What:** Conditional analytics loading
- **Logic:** Renders `<Analytics />` (Vercel) only when `consent?.analytics` is `true`; returns `null` otherwise

#### Media-gated embeds (`consent?.media`)
`ChurchSuiteEmbed.tsx`, `live/LivePlayer.tsx`, `sermons/SermonPlayer.tsx` and `missions/MediaEmbed.tsx` all gate their third-party `<iframe>` on `consent?.media === true`. Until media cookies are accepted they render an in-place placeholder ("Cookies required to load this form/video") with an **Accept all cookies** action wired to the same `useCookieConsent` context, so a visitor can opt in without scrolling back to the banner.

Once consent is in, `ChurchSuiteEmbed` and `MediaEmbed` cover the iframe with `ui/EmbedLoadingOverlay` until it fires `onLoad` — see below.

#### `ui/EmbedLoadingOverlay.tsx`
- **What:** The spinner-and-copy layer over a third-party iframe that hasn't painted yet. Used by `ChurchSuiteEmbed` (forms, light tone) and `MediaEmbed` (video, dark tone).
- **Why it escalates:** a cross-origin iframe gives us exactly one signal, `onLoad` — there is no progress to report. A single static "Loading" sitting there past a few seconds reads as *broken* rather than slow, and the visitor closes the modal. On `/give`, `/connect` and the `/nfc` tiles that is the whole conversion. So the line changes as time passes: movement is what says something is still happening.
- **Stages:** `Loading` → `Still loading` (3s) → `Taking longer than usual` (8s) → `Thanks for waiting` (14s), the last one alongside an **Open the form in a new tab** link. Timings live in `lib/embedLoading.ts` and are pinned by `tests/unit/embed-loading.spec.ts`.
- **The copy is true at the point it appears**, deliberately. Invented machinery ("Connecting to secure server", "Encrypting your details") holds attention *because* it claims things the site is not doing, and half these embeds are the giving form — being caught inventing a security step on a donation page costs more than the bounce it saves. The escalation does the work without the claim.
- **Props:** `loaded` (drives the fade), `tone` (`light` | `dark`), `fallbackHref` / `fallbackLabel` (omit to leave the escape hatch out — worth having for a form the visitor came to fill in, less so for a video).
- **A11y:** the message is a `role="status"` live region — "taking longer than usual" is the one thing a screen-reader user cannot otherwise get from an iframe that hasn't painted. The spinner is `aria-hidden`. On load the overlay fades and *then* flips to `visibility: hidden` (stepped transition in `globals.css`), which takes the stale copy out of the accessibility tree and the fallback link out of the tab order without cutting the fade short.

#### `SiteBanner.tsx`
- **What:** Top-of-page announcement banner
- **Data:** `site_banner` table (fetched in root layout)
- **Features:**
  - Multiple banner types (sitewide, alpha events, recovery)
  - Optional CTA link
  - Can be dismissed by user (session storage)
- **Path suppression:** hidden on `/admin` and `/portal` (both are chrome-free staff shells with their own minimal layout); the `isAdmin` check in the component covers both prefixes
- **Outage notice (`type: "outage"`):** never stored. The root layout builds it from `getOutageState()` (`lib/outage.ts`) when the data store or the calendar feed failed on this request, and it replaces any scheduled banner except the sitewide maintenance screen. Amber bar, links to status.destinytees.uk, names no provider.

#### `SitePopup.tsx`
- **What:** Modal pop-up overlay
- **Data:** `site_popup` table
- **Features:**
  - Shows once per session (if `show_once=true`)
  - Title, body (markdown), image, CTA button
  - Dismiss button
  - Centered on screen
- **Suppressed on `/nfc` and `/admin/*`:** the layout is a server component and can't know the path, so both pop-ups check `usePathname()` themselves. `/nfc` is a grid of pop-ups people opened on purpose mid-service, and `/admin/*` should never interrupt staff with announcements. `EventPopup.tsx` applies the same two exclusions (plus `/whats-on` and the event's own page).

#### `WelcomeWidget.tsx` — **removed**
The "New here?" script (formerly merged into `FloatingSmartSearch` as its `welcome` mode) has been
removed entirely — the resting-circle teaser flip, the scripted conversation tree, and
`lib/welcomeChat.ts` are all gone. Smart Search now does one thing: the AI conversational search.
Visitors who don't know what to ask reach the same destinations (visiting, giving, Alpha, etc.)
through the site's normal nav and the "New Here?" page/link, which were never part of this widget.

#### `shop/ShopHero.tsx`
- **What:** Dynamic, auto-rotating hero at the top of `/shop`
- **Data:** `shop_hero_slides` table (via `getActiveShopHeroSlides()`; passed in as a prop from the server component)
- **Features:**
  - Image-backed slides (next/image `fill`) with dark gradient + Anton headline + orange CTA pill
  - Auto-rotates (~6s crossfade) with 2+ slides; static with one
  - Pauses on hover/focus; honours `prefers-reduced-motion` (no auto-advance)
  - Keyboard-navigable dot indicators
  - Falls back to the static "The Destiny Store" masthead when no slides are active (handled in `app/shop/page.tsx`)

#### `FloatingSmartSearch.tsx`
- **What:** the site's single floating widget — the AI conversational search. Collapsed it's a plain
  circle with a search mark; tapping it expands to the full pill and input.
- **Two widths, transitioned not keyframed.** `--fs-w` holds the resting width per state (circle
  `3.5rem` → pill `min(100vw-2rem, 28rem)`) with `transition: width`. The transition also leaves the
  loading glow (`<BorderBeam>` from the `border-beam` package, which owns its own wrapper element)
  free to animate independently, and doesn't run on first paint, which is what the transient
  `.morph-*` classes existed to prevent.
- **Loading/thinking indicators.** The pill's rotating rainbow border while a request is in flight is
  `<BorderBeam active={expanded && loading}>` (`border-beam`), wrapping the `.glass` layer in place of
  the old hand-rolled `.search-glow` conic-gradient CSS. The "thinking" dots in the chat thread and the
  input-field spinner are both `<ThinkingOrb state="searching" size={20} />` (`thinking-orbs`).
- **Both are `React.lazy` + `Suspense`, not static imports.** They're decorative only, so the code
  shouldn't ship in the main bundle for every visitor who never opens Smart Search. `BorderBeam`'s
  Suspense fallback renders the exact same `pillGlass` content (the button/input/form — everything
  interactive) in a plain `<div>`, so the pill is never hidden or non-functional while the chunk
  fetches; only the animated border is deferred. `ThinkingOrb`'s fallback is a small CSS spin-ring
  (`OrbFallback`) at the same size, so there's no layout shift. Confirmed via network tab: `border-beam`
  loads as its own chunk (not inlined into the page bundle), and `thinking-orbs` doesn't fetch at all
  until a chat request actually sets `loading` true.
- **`searchEnabled` prop.** Mirrors the `smart_search` service kill-switch. With the prop false the
  component returns `null` — there's no fallback experience without the AI, so the widget just isn't
  rendered.
- **Path suppression.** The widget hides itself on the chrome-free / auth-gated areas via a
  `usePathname()` check: `/admin`, `/training`, `/nfc`, `/links`, and `/portal` all return `null`. `/portal` is
  the staff self-service shell (its own minimal chrome), so the floating widget — like the site header,
  footer, and the cookie banner (`CookieBanner.tsx`, which also returns `null` under `/portal`) — is
  suppressed there.
- **Feature:** the widget runs if the `smart_search` service is enabled
- **Behavior:**
  - Click button → pill expands, chat thread opens
  - User types query → full history sent to `/api/chat` (`gpt-4.1-mini`). The endpoint is protected by a limit of 5 questions a minute per browser (see `lib/rateLimit.ts`) and strict message-shape validation rather than a bot-challenge gate.
  - The route uses **tool-calling** and streams **NDJSON** events (`text`, `tool_call`, `tool_result`, `done`). Prose is still parsed for the trailing `OPTION:`/`PAGE:`/`CTA:` lines (clarifying chips + a navigation CTA). Each `tool_call` event shows a short status line ("Searching the web…", "Reading the page…", etc.) while that tool runs.
  - **Tools** (`lib/smartSearch/tools.ts`): `find_products` (searches published shop products via `getPublishedProducts()` + fuse.js, returns cards), `get_weather` (Open-Meteo, no key), `get_directions` (Google Maps embed), `search_web` (Tavily search, `search_depth: "advanced"`), `extract_page` (Tavily extract — reads the full content of one URL a prior `search_web` call actually returned; rejects any URL not in that request's `seenUrls` set, so the model can't be steered into fetching arbitrary pages).
  - **Result cards** (`components/smartSearch/ResultCards.tsx`) render below the prose in Smart Search's glass style. The product card offers inline size/colour selection and **add-to-cart** (via `useCart()`), so a visitor can buy without leaving the conversation.
  - **Church cards** (`PersonResultCards`, `InfoResultCards` in `ResultCards.tsx`) cover everything else with two shapes (`packages/shared/src/churchCards.ts`): `PersonCardData` (photo, role, bio if one is published, email) and `InfoCardData` (title, summary, labelled facts, buttons; `copy: true` facts get a Copy button, used for bank details). `useSmartSearchChat` collects them into `ToolCards.people` / `ToolCards.info`.
  - Chat history + cards stored in component state (not persisted)
- **Optional env vars:** `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY` (directions embed — degrades to an "Open in Maps" link without it) and `TAVILY_API_KEY` (web search + page extraction — degrades to a "not configured" note). Weather and product search need no extra key.

> **`VisualEditOverlay.tsx` does not exist.** There is no in-page visual editing
> overlay — it was part of the removed page-builder/Studio feature (migration
> `20260711_06_remove_page_builder.sql`). Content is now edited through dedicated
> admin forms (`/admin/posts`, `/admin/store/products/[id]`, etc.), each using
> `RichTextEditor.tsx` for rich text where applicable.

#### `GlassBloomTracker.tsx`
- **What:** Performance tracking script
- **Purpose:** Tracks bloom/glass effect performance for optimization

#### `LiveBanner.tsx`
- **What:** "WE ARE LIVE" banner bar, styled like `SiteBanner.tsx`'s bars
- **Data:** `LiveContext` (server-seeded in root layout via `getLiveStatus()`, then polled client-side every 30s)
- **Behavior:** Renders at the top banner slot whenever the channel is live; hidden on `/admin/*` and `/portal/*`. CTA opens the broadcast on YouTube in a new tab (`youtubeWatchUrl()` in `lib/youtubeId.ts`); the old `/live` URL redirects to the channel's live tab (`next.config.ts`). The live bar **takes priority over the DB banners** — while it shows, the sitewide/alpha/recovery banners are hidden rather than stacked beneath it (`lib/useBannerBars.ts` returns `1` when live off `/live`), so there is only ever one bar to notice during a service.

#### `contexts/LiveContext.tsx`
- **What:** The single client-side source of live state, consumed by the banner and the homepage status line
- **Seeding:** The root layout passes `getLiveStatus()` straight in, so the first paint is already correct — polling only ever corrects it afterwards
- **Polling:** `/api/youtube/live` every 30s, plus an immediate poll on mount and on `visibilitychange` / `focus` / `online`. The mount poll matters: the server render can be a minute stale, and "we went live 40 seconds ago" is exactly when someone opens the page.
- **Grace period:** `live` does not drop to false until **two consecutive** negative polls (`OFFLINE_GRACE`), so one flaky request doesn't pull a running service off someone's screen. The streak is counted per poll — an earlier version counted it in an effect keyed on `live`, which only re-runs when the boolean flips, so it could never reach two.

#### `components/admin/TwoFactorSettings.tsx`
The "Two-factor sign-in" card on `/admin/profile`: unused backup code count (with
a warning at two or fewer) and "Make new backup codes", which confirms first,
cancels the old codes and shows the new 8 once (copy / download). Calls
`/api/admin/me/two-factor`.

#### `components/admin/EmailSettings.tsx`
The "Sign-in email" card on `/admin/profile`, for every admin. Step 1: the new
address plus a code from the authenticator app; step 2: the code emailed to the
new address. Says plainly that it's one account everywhere (Destiny One, D1
Admin, staff portal). Afterwards calls `refreshAdminSession()`
(`lib/useAdminSession.ts`), so the page header shows the new address without a
reload. Calls `/api/admin/me/email` and `/api/admin/me/email/confirm`.

### Page-Specific Components

#### Destiny One admin (`components/admin/destinyOne/PeoplePicker.tsx`)
- `PeoplePicker` — searchable multi-select of people with an Adult / Under 18 badge each.
- `RuleCheck` — the live "N people, M adults — meets the rules / needs 3 people including 2 adults"
  line under the picker, so whoever builds a group sees the rule before the server enforces it.

#### Ministry pages (`components/ministry/*`)

The shared vocabulary for the five ministry pages — `/child-dedication`, `/kids`, `/youth`,
`/young-adults` and `/connect`. Before this existed each page carried its own byte-identical copy of
the hero and the feature-card grid, so the five were visually interchangeable and a change meant
editing five files. All server components.

- `MinistryHero.tsx` — the page hero. Sharp photo through `next/image` `fill` + `priority` +
  `sizes="100vw"` (the previous heroes used a blurred CSS `background-image`, which could be neither
  optimised nor prioritised as the LCP element). Responsive `min-h`, centred content, and a `chips`
  prop rendering `glass glass-sm glass-pill` fact pills — those chips are what differentiate the five
  heroes, and they're where `/kids` and `/youth` carry their schedule instead of cramming it into the
  eyebrow. `objectPosition` frames per-page (`/kids` needs `top`).
- `SplitSection.tsx` — image-and-copy split on a 7/5 asymmetric 12-column grid rather than an even
  50/50. `reverse` swaps columns via `lg:order-*` so JSX stays in reading order; `evenSplit` makes it
  6/6 so a `PhotoSlideshow` sits at half width (`/kids`, `/youth`, `/young-adults`); `tone="dark"` renders the shared `#363f48 → #242e37` band.
- Split-section media is a `ui/PhotoSlideshow` (it replaced the offset `ImageMosaic`, removed in
  favour of one slowly crossfading photo).
- `FeatureGrid.tsx` — the "why join / what we're about" cards. Card shell borrowed from
  `events/EventCard` (hairline border, two-layer shadow, hover lift); the orange-tinted icon square
  was dropped in favour of an oversized index numeral. One `AnimateIn` wraps the whole grid —
  `AnimateIn` renders a plain `<div>`, so wrapping cells individually would break the grid.
- `AgeGroupCards.tsx` — age-banded groups (`/kids` classes, `/youth` key stages), which previously
  had two different designs for the same job. Colours come from the `destiny-*` theme tokens, not the
  inline hex strings the pages used to carry.
- `FactStrip.tsx` — when/where/cost as one divided panel instead of a third identical card row.
- `FormSection.tsx` — the dark ChurchSuite band on `/child-dedication` and `/connect`. Wraps
  `ChurchSuiteEmbed` in a white panel; the embed keeps its own cookie-consent gate untouched.

#### Kids Camp (`components/kids/*`)

Section components for `/dckids` (Kids Camp). Separate from `components/ministry/*` — this page has
not been brought onto the shared vocabulary yet.

- `KidsCampHero.tsx`, `KidsCampDetails.tsx`, `KidsCampTeam.tsx` (safeguarding leads),
  `KidsCampVideo.tsx`, `KidsCampForm.tsx`, `KidsCampFAQ.tsx` (client-side accordion)

#### Course pages (`app/alpha`, `app/bible-course`, `app/twelvetwo`, `app/cap-money`)

Alpha, The Bible Course, Destiny 12:2 and CAP Money each hand-rolled the same ~150-line
"when and where" ticket-stub event card and the same ~35-line fetch/filter/loading
boilerplate against `/api/alpha-events` — identical structure, differing only in each
course's brand accent colour and which event `type` it filters for. That exact
duplication (not the whole page — see below) is now shared:

- **`components/courses/CourseEventCard.tsx`** — the event card. Takes `accentColor`
  (each course's own brand colour — pull it from `COURSE_ADMIN_PAGES` in
  `lib/courseEvents.ts` rather than re-hardcoding a hex) and an optional `label`, Alpha's
  one real variation: it runs Alpha and Youth Alpha through the same feed, so when more
  than one event is showing it needs a header saying which is which.
- **`lib/useCourseEvents.ts`** — `useCourseEvents(matchesType)` for the fetch (each page
  passes its own type filter, e.g. `(e) => e.type === "cap"`), and
  `summarizeCourseSession(event)` for the "Starting/Next session &lt;date&gt;" line every
  course's `ChurchSuiteModal` subtitle shows.

This did **not** become one monolithic `CourseLanding` template covering the whole page.
Past the event card, each page has genuinely different content — Alpha's video modal and
Youth Alpha cross-promo, Bible Course's 8-session/4-feature grids, Destiny 12:2's Life
Recovery Bible cross-sell and pastor contact card, CAP Money's stats row and debt-help
CTA — and a template flexible enough to cover all of that would need an "arbitrary
sections" escape hatch, which reduces duplication less than it looks like. Each page also
keeps its own brand-coloured hero and CTA buttons rather than going through
`components/ui/Button` — that component's variants are fixed Tailwind classes, not
arbitrary hex colours, and each course's colour is a deliberate, already-coordinated brand
decision (matched to `COURSE_ADMIN_PAGES`'s admin-side accent), not drift to converge.

#### Destiny One page (`components/destiny-one-page/*`)

- `AppScreen.tsx` — one app screenshot (402x812pt, below the status bar) in `IPhoneFrame`, with
  `dark` for dark-mode captures.
- `StoreButtons.tsx` — the App Store / Google Play buttons. The site's own pills, not the stores'
  badges (Apple's pre-order badge is only for a listing that takes pre-orders; swap to the official
  download badges on launch day). A store with no link yet renders the same shape as an outline,
  "Coming soon to the App Store".
- `FeatureRow.tsx` — heading + points on one side, screens on the other, alternating with `flip`.

#### Device frames (`components/devices/DeviceFrames.tsx`)

`IPhoneFrame` (iPhone 18 Pro, silver or black, draws the 62pt status bar as SVG) and `MacBookFrame`
(MacBook Pro 14", content fills its 1512x982pt screen). Apple's product bezels from Apple Design
Resources, as WebP in `public/img/frames/`, with the screen openings as percentages so they scale.
**Licence:** Apple's Design Resources licence covers mock-ups of software that runs only on Apple
platforms and forbids redistributing the files; Destiny One (also on Android) and the website are
outside that. The church chose to use them anyway (Nov 2026). To back out, render children without
the frame.

#### Discover page (`components/discover/*`)

- `BeforeAfterSlider.tsx` (client) — the new image underneath, the old one on top clipped from the
  left (`clip-path: inset(0 0 0 x%)`), so "After" is left of the handle and "Before" right, like the
  campaign film. Pointer capture for drag/tap; a visually hidden `<input type="range">` (step 5) for
  keyboard and screen readers, whose focus ring is drawn on the handle. Takes any `aspect`; `bare` fills a device frame's screen instead.
- `BeforeAfterGallery.tsx` (client) — WAI-ARIA tabs (arrow keys, Home/End) above one slider, for
  `/img/discover/<key>-before.webp` and `-after.webp`.

#### Governance (`components/governance/*`)

Section components for `/governance`. All are server components taking plain props from
`getGovernanceData()`, and each returns `null` when it has nothing verified to show — an absent
section is better than an empty heading on a transparency page.

- `GovernanceHero.tsx` — eyebrow, title, lede
- `RegistrationCards.tsx` — paired charity/company cards with numbers, status, dates, registered
  office and outbound links to each official register
- `CharitableObjects.tsx` — charitable objects, activities and areas of operation
- `TrusteesDirectors.tsx` — trustee and director lists. Deliberately name-and-role only: both APIs
  also return dates of birth and correspondence addresses, which are not republished here
- `FinancialHistory.tsx` — headline income/expenditure plus per-year bars scaled against the largest
  figure across all years, so years stay comparable to each other
- `FilingHistory.tsx` — recent Companies House filings (linked to the official documents) and charity
  annual-return submission dates
- `GovernanceSourceNote.tsx` — attribution, refresh cadence, and an explicit notice naming any
  regulator whose data is being served from the stored snapshot rather than live

#### Events (`components/events/*`)

The one place event UI lives, shared by What's On, the homepage carousel and the preview routes.
Before this existed the card was duplicated three times (`whats-on/EventsGrid`, `home/WhatsOnSection`,
`posts/PromoRail`) and the copies had drifted.

- `EventCard.tsx` — **the** event card, in three trial variants selected by a `variant` prop:
  `a` (restrained: neutral surface, hairline border, orange kicker + CTA only — the default that
  ships live), `a-pill` (`a` plus a category chip on the artwork), `c` (full-bleed poster, copy on a
  `.glass` panel). Variants `a-pill` and `c` exist only for the preview routes; delete the unused
  bodies once a variant is chosen. Server-safe (no `"use client"`, no hooks) and — importantly —
  **never reads the clock**: filtering and month grouping happen server-side, or the client would
  hydrate a different set of events than the server rendered at midnight and DST boundaries.
- `EventCardArtwork.tsx` — artwork plus the two no-artwork fallbacks. Roughly half the feed has no
  image, so the fallback is a first-class state (large date numeral, or a brand panel for `c`).
- `EventsGrid.tsx` — the What's On grid. Receives month groups pre-filtered and pre-sorted from the
  server and does **only** the text search. Sticky month headings; keeps `id="events"`, which
  ChurchHeader, the footer and the sitemap all deep-link to.
- `FeaturedEventHero.tsx` — the wide banner above the grid. Takes an *already-merged*
  `ResolvedFeaturedEvent`, so it holds no fallback logic and renders `null` when nothing is live.
  Sits deliberately **outside** the `#events` section so that anchor still lands on the grid.
- `EventPopup.tsx` — the featured-event popup. `sessionStorage` (once per visit, unlike SitePopup's
  `localStorage` once-per-visitor), keyed on `identifier:updated_at` so changing the event or editing
  the copy re-shows it. Suppressed on `/whats-on` and the event's own page via `usePathname`, because
  the root layout is a server component and cannot know the path.
- `EventSignupButton.tsx` — the event page's primary CTA. Opens the ChurchSuite event **in a modal**
  (`ChurchSuiteModal` at `size="lg"`) instead of a new tab, so the whole multi-step signup — ticket
  picker, details form, confirmation — completes without leaving the site. ChurchSuite's own event
  pages frame fine and submit over AJAX. Third-party ticket URLs (Eventbrite and friends) send
  `X-Frame-Options: DENY`, so any non-`churchsuite.com` host keeps the old new-tab link.
  When the event takes signups the embed loads at `#form_event_signup`, so it opens scrolled past
  the artwork, dates, description and map that the page around the modal already shows. A fragment
  is the only lever available — the iframe is cross-origin, so its DOM is opaque to our CSS and JS,
  and none of ChurchSuite's URL variants (`/embed/events/…`, `/events/…/signup`, `?embedded=1`)
  serve a signup-only view; all return the identical full page. Events with signups closed have no
  such element and open at the top, which is the right fallback.

#### `ui/ChurchSuiteModal.tsx` / `ChurchSuiteEmbed.tsx`

The one ChurchSuite-in-a-modal treatment, used by the course pages, every event, giving, the connect
card and the You Said Yes form. `size="lg"` gives a `h-[88vh] max-w-3xl` panel whose embed **fills**
it (`ChurchSuiteEmbed fill`) rather than taking a fixed height: an event page is arbitrarily long,
and a fixed height would mean either dead space or two nested scrollbars. The default `md` size keeps
the fixed 620px box the course forms were built against. `embedTitle` names the iframe separately
when the panel heading is too terse to stand alone out of context.

This replaces four hand-rolled copies (`AlphaSignupModal`, `ConnectCardCTAs`, `GiveCTA`,
`YouSaidYesButton`) that were identical down to the cubic-bezier on the panel transition, and that
shared three faults now fixed here once:

- The Escape listener was bound for the life of the component rather than while the modal was open,
  so a *closed* modal still ran its close handler on every Escape — and that handler cleared
  `document.body.style.overflow`, unlocking scrolling behind anything else that was holding it.
- The close timeout and the two rAFs were never cancelled, so reopening inside 350ms let the old
  timer tear the new modal down.
- Closing wrote `overflow = ""` instead of restoring the previous value. Scroll locking is now
  `lib/useScrollLock.ts` for every modal on the site.

The animated panel is a separate inner component mounted only while the modal is open. That is what
makes the entrance work with no "reset on close" bookkeeping: a fresh mount always starts at
`visible: false`, and the rAF is the only thing that ever writes it. The exit transition never ran in
any of the originals either — the portal is gone the moment `open` goes false.

Dialog semantics (`role="dialog"`, `aria-modal`, `aria-labelledby`, focus in on open, focus back to
the opener on close, Tab trap) come from `NfcTileModal` and now apply to every caller.

#### `PopupShell.tsx`

Shared modal chrome (backdrop, close button, image, title, body, CTA, `z-[100]`),
extracted from `SitePopup` so it and `EventPopup` cannot drift visually. The *behaviour* around it
stays with each caller — including the open delay: both `SitePopup` and `EventPopup` wait **7 seconds
after load** (`setTimeout(..., 7000)`) before showing, so a visitor sees the page before a modal
covers it. **An active event popup suppresses the site popup**: `app/layout.tsx` passes
`null` to `<SitePopup>` whenever `getActiveEventPopup()` resolves, so only ever one modal shows and
there is no client-side coordination to get wrong.

These two are the only self-opening surfaces on the site. `FloatingSmartSearch` shares the screen with them
but needs no coordination, because it never opens itself — an earlier auto-opening version did, and
carried a `lib/popupGate.ts` zustand flag that both popups checked before arming their timer. That
gate was deleted along with the overlay.

#### Onboarding (`components/admin/onboarding/*`)
Four-stage onboarding for `/admin`: **Welcome, Videos, Sandbox, Finish**. Any
stage can be reached from any other at any time. See
[`lib/adminOnboarding.ts`](#libadminonboardingts--libonboardingprogressts--libdemomodets)
for the registry and the "nothing is saved" guarantee the sandbox exists to keep.
(This replaced the spotlight tour; `TourSpotlight` and `WelcomeGate` are gone.)

- `OnboardingProvider.tsx` — **Client.** Mounted in `app/admin/layout.tsx`
  inside `AdminCommandProvider`. Owns which stage is showing, switches demo mode
  on for exactly as long as the Sandbox is open (and off for every other stage,
  Finish included), and opens a stage from `?onboarding=<welcome|videos|sandbox|finish>`
  on any admin URL (the legacy `?tour=1` opens the sandbox). The welcome opens by
  itself on a first visit. Leaving the sandbox sends you to `/admin` so nothing
  real is edited on top of a page still showing phantom rows. Exposes
  `useOnboardingFlow()` (`stage`, `completed`, `go`, `startRole`, `close`).
- `OnboardingDialog.tsx` — The modal for Welcome, Videos and Finish, with a
  stepper (1 Welcome, 2 Videos, 3 Sandbox, 4 Finish) that doubles as navigation.
  Welcome names the access levels held. Videos lists the welcome video then one
  per held role (`videosFor`), each expandable into a player; unpublished ones
  read "Coming soon". Finish says nothing was saved and offers "watch the videos
  again" / "back to the sandbox". Escape, the close button and "Skip for now" are
  all "not now" and never trap anyone. Focus is trapped while it is open.
- `SandboxBar.tsx` — The sticky orange bar across the top while the sandbox is
  open: says nothing is saved, with "Watch videos" and "Finish when you're ready".
  The sandbox itself is the real admin, not a modal.
- `OnboardingChecklist.tsx` — The persistent "Get Started" launcher
  (bottom-right, remaining-count badge). Opens a panel of three tasks (videos,
  sandbox, finish), each a button that jumps straight to that stage, plus "Hide
  checklist". Shown after the welcome has been answered until Finish is pressed
  or it is hidden. Reuses `<BorderBeam size="pulse-inner">` as the attention cue
  while anything is left, stopping when nothing is.
- `VideoPlayer.tsx` — One help video: the YouTube embed behind the media-cookie
  gate, or its poster marked "coming soon". Shared with `/admin/help`.
- `RolePreviewBar.tsx` — Sticky bar shown while a super admin is previewing
  another access level (from `/admin/onboarding`). States plainly that this is
  presentation only — middleware still knows they're a super admin. Replaced by
  `SandboxBar` while the sandbox is open.

#### Admin Components (`components/admin/*`)
- `AdminSidebar.tsx` — Admin navigation. A group with its own overview page (Destiny One, HR — the item named the same as the group) makes the group heading the link to it, with the chevron beside it as the expand/collapse control, instead of repeating the name as the first child. At `md`+ the full sidebar; below `md` only a slim top bar (logo, breadcrumbs, ⌘K, theme toggle, account sheet), with navigation itself handed to `AdminTabBar`
- `AdminTabBar.tsx` — The mobile bottom tab bar: a scrolling row of Liquid Glass group tabs derived from `tabsFor()`, with a `Sheet` for multi-page groups (where a group's own landing page is listed as "Overview", highlighted only on that exact page) and a view-transitioned active pill. See "Admin navigation, search and keyboard shortcuts"
- `AdminHeader.tsx` — Sticky desktop header for the admin shell (`md`+ only); shows the full breadcrumb trail from `breadcrumbsFor(pathname)` — every level above the current page a link — plus ⌘K, the notification bell (`AdminNotificationBell`), the theme toggle, shortcut help and a "View live site" button
- `AdminNotificationBell.tsx` — The notification bell: an unread badge and a dropdown of the most recent notifications for whatever roles the signed-in admin holds. Data and Realtime delivery both come from `lib/useNotifications.ts` (initial `GET /api/admin/notifications`, then a private Broadcast channel per held role); marking one or all read is optimistic and reconciled on the next refresh. See the `notifications` table in Database Schema for the delivery model.
- `RichTextEditor.tsx` — Shared TipTap rich-text editor (HTML output); used by posts, training posts, HR job descriptions, and (since `a22301b`) shop product descriptions. Optional `blocks` / `onEditor` props admit [content blocks](#content-blocks) — schema and drop handling only; the blocks UI is a separate surface owned by the parent, deliberately **not** part of this toolbar. With `enableImages`, inserting from the toolbar asks for alt text, an "Image description" button appears while an image is selected (`useEditorState`, since the toolbar doesn't re-render on selection alone), and pasted or dropped image files are uploaded through `uploadPostImage` and inserted where they landed (base64 is disallowed, so they used to vanish).
  The toolbar does exactly one job: reformat the current text selection. The old "Embed YouTube video", "Embed ChurchSuite form" and "Embed HTML" buttons are now the Video, ChurchSuite form and Custom embed blocks — they inserted new objects rather than formatting a selection, so they belonged in the sidebar. `enableYouTube` and `enableHtmlEmbed` now only register the legacy `youtube` / `htmlEmbed` nodes so pages authored with those buttons keep parsing; `enableChurchSuite` is gone entirely (it only ever drove a button, since ChurchSuite embeds were stored as `htmlEmbed`).
- `blocks/*` — **Client.** Editor side of the content-block system: the TipTap node factory, node-view chrome, the Blocks sidebar, the schema-driven settings inspector and its field components. See [Content Blocks](#content-blocks).
- `ChurchSuiteEventFill.tsx` — **Client.** Collapsible "Fill from ChurchSuite event" picker embedded in the "Add Event" form of every course admin page. Fetches the same picker feed as `/admin/featured-event` (`/api/admin/events`) and, on selection, calls `onFill({ startDate, location, signupUrl, name })` to prefill those three form fields — no new table or API route. Deliberately leaves `format`/`frequency`/meeting fields untouched, since those `alpha_events` columns have no ChurchSuite equivalent.
- `CourseAdminPage.tsx` — **Client.** The single implementation behind `/admin/alpha`, `/admin/recovery`, `/admin/bible-course` and `/admin/cap-money`. See below.
- `AdminThemeToggle.tsx` — **Client.** The light/dark/system cycle button. One `useAdminTheme()`
  call (`lib/adminTheme.ts`); mounted in `AdminHeader.tsx` and the mobile bar in `AdminSidebar.tsx`.
  Renders nothing while `ADMIN_DARK_MODE_ENABLED` is `false` (dark mode is currently off).
- `AdminCharts.tsx` — **Client.** The admin's data-visualisation kit, deliberately separate from
  `AdminUI.tsx` (that file is controls/layout; this is the other half). No charting library — the
  only genuine time series in the admin (the weekly audit reports' stats, and a day-bucketed count
  of the audit log) is small enough that hand-rolled inline SVG covers it.
  - `Sparkline` — a minimal SVG line, no axes or tooltip; the shape is the point, the number sits in
    text beside it.
  - `MiniBarRow` — a proportional bar breakdown (by section, by action), longest first.
- `audit/*` — **Client.** The three pieces of `/admin/audit`, split out because the page is two
  different tools sharing a filter state:
  - `AuditAsk.tsx` — the ask box. The answer never appears alone: the entries the model read come
    back with it and are listed underneath, openable. The AI is a way *into* the record, not a
    replacement for reading it — when an answer looks wrong, the rows that produced it are right
    there. The answer panel itself is `.glass.admin-glass` (see "Dark mode" above) with a height/
    opacity reveal, rather than the plain grey box it shipped with — the one surface in the admin
    deliberately given a fixed identity independent of the light/dark toggle.
  - `AuditDetail.tsx` — one entry in full. The field-by-field before/after (long values get their
    own stacked panel rather than a table cell, which turns a paragraph into a one-word-per-line
    ribbon), the roles the actor held *at the time* rendered as badges, the request itself, and a
    raw-JSON escape hatch for anything the layout didn't anticipate. Two links out: everything else
    this person did, and the whole history of this one thing.
  - `AuditReports.tsx` — the weekly reports, rendered from the same markdown the email sends, now
    with `MiniBarRow`s for each report's section/action breakdown and a `Sparkline` of the
    per-week change count across the whole run of reports — both come from `report.stats`, already
    fetched and previously discarded. The accordion's expand/collapse is a real height/opacity
    transition (`motion`) rather than only a rotating chevron.
- `analytics/*` — **Client.** The three tab bodies behind `/admin/analytics`, plus its charts:
  - `ShortLinksPanel.tsx` — clicks on `redirects`. Metric row, a daily bar chart, a ranked
    "top links" table whose rows drill into a single-slug view (also reachable pre-filtered from
    `/admin/redirects`' click count via `?target=`), and breakdowns by country/referrer/device/
    `src_tag`/Connection (`ip_category` — Private Relay is labelled and captioned distinctly
    from VPN/Tor/datacenter, see Database Schema §24b).
  - `InPersonPanel.tsx` — `/nfc` taps and `/links` clicks, side by side, each its own
    metric-row-plus-chart-plus-top-list — the one view of what a service's seat backs and
    Next Steps cards actually got used for.
  - `SitePanel.tsx` — the whole-site Vercel panel. Renders one of three states from
    `VercelAnalyticsResult`: a setup `EmptyState` (env vars named, a link to Vercel's docs),
    an `ErrorNote` (with a plan-limit hint when the reason is `"plan"`), or the real charts.
    Always ends with one line of copy: Vercel's numbers only include visitors who accepted
    analytics cookies, so they read lower than the click-log tabs, which don't depend on consent.
  - `Charts.tsx` — `DayChart` (a bar-per-day SVG) and `BarRows` (proportional divs, not SVG —
    a ranked list is a table with a visual cue, and a div gets text truncation/wrapping/focus
    rings a plotted `<text>` element doesn't). No charting library: none exists in this project
    and the codebase avoids a dependency it can write itself (see `lib/cn.ts`).
- `redirects/RedirectQrModal.tsx` — **Client.** The QR action on `/admin/redirects`. Encodes
  `destinytees.uk/<slug>?s=qr` (hardcoded, not user-editable — see `lib/engagement.ts`'s closed
  `SRC_TAGS` set) via `qrcode.react`'s `QRCodeSVG`, with client-side SVG and PNG downloads
  produced from the rendered `<svg>` (PNG via an in-page `<canvas>`, white background painted in
  first so it doesn't print as a grey smear).

##### Course admin pages

The four course pages used to be four copies of the same ~630-line file, differing only in
slug, accent colour and wording — `bible-course` and `cap-money` were 627 lines each and
differed by 84. Adding CAP meant copying one wholesale, and a fix to the event list had to
be applied four times with nothing in the code to say so. They are now four-line route
files over `CourseAdminPage`, driven by `COURSE_ADMIN_PAGES` in `lib/courseEvents.ts`
(2,620 lines across 4 files → 766 across 5).

```tsx
// app/admin/cap-money/page.tsx — the whole file
import CourseAdminPage from "@/components/admin/CourseAdminPage";

export default function CapMoneyAdminPage() {
  return <CourseAdminPage page="cap-money" />;
}
```

**To add a course:** write the `alpha_events_type_check` migration, add a
`COURSE_EVENT_META` entry (label, href, colour, hint, events label, banner message and link
text), add a `COURSE_ADMIN_PAGES` entry (heading, blurb, accent, promote copy, and the
types it owns), and create the four-line route file. `tests/unit/course-events.spec.ts`
fails if a type has incomplete metadata, is owned by two pages, or is owned by none.

Notes worth knowing before changing it:
- **A page can own several types.** `/admin/alpha` manages Alpha and Youth Alpha together,
  which is why `types` is a list; the create form only shows the Type selector when there
  is more than one, and each type gets its own banner card and event list.
- **`href` must be a page that exists.** Youth Alpha has no page of its own — it is the
  `#youth-alpha` section of `/youth` (`components/youth-alpha/YouthAlphaSection.tsx`), so its
  href is `/youth#youth-alpha`. It used to be `/youth-alpha`, a 404, and banner rows saved
  with that link are caught by a redirect in `next.config.ts`.
- **The banner cards call `/api/admin/banner`**, which Event Admins may use for course types
  only (`canEditBannerType` in the route); the sitewide banner stays Super Admin only.
- **Accent colour is applied as inline `rgba()`**, not Tailwind opacity classes, because the
  accent is per-course data and cannot be a compile-time class name. `hexToRgb` reproduces
  the `ACCENT_RGB` constants the pages used to hardcode.
- **Headings are stored verbatim, not derived** — the article does not follow a rule
  ("Promote Destiny 12:2", "Promote The Bible Course", "Promote the CAP Money Course").
- **The routes stayed put.** Keeping the four URLs as wrappers rather than moving to a
  `[type]` route means no redirects, no `ROUTE_RULES` change and no sidebar change.
- `tests/admin-courses.spec.ts` covers the rendered pages but is skipped unless
  `ADMIN_EMAIL`/`ADMIN_PASSWORD` are set.

> Redirects and banner management (`/admin/redirects`, `/admin/banner`) are built
> inline in their `page.tsx` files rather than as separate reusable components —
> there is no standalone `RedirectManager.tsx`/`BannerManager.tsx`/`MediaUploader.tsx`/
> `PageEditor.tsx`/`AdminSermonManager.tsx`. Sermon hiding was removed entirely
> (migration `20260711_07_remove_sermon_hiding.sql`), and the earlier page-builder/
> Studio editor (`PageEditor.tsx`'s likely origin) was removed by `20260711_06_remove_page_builder.sql`.

#### Content Rendering (`components/content/*`)
- `RichContent.tsx` — **Shared (server-first).** Renders admin-authored rich text and upgrades any embedded content blocks into real React components. Replaces the bare `dangerouslySetInnerHTML` previously used on `/[slug]`, `/jobs/[slug]`, `/training/.../[postSlug]`, `/shop/[slug]` and `/whats-on/[slug]`. Content with no blocks takes the exact previous code path, so adopting it everywhere was a no-op. Also emits merged schema.org JSON-LD contributed by blocks. See [Content Blocks](#content-blocks). It renders HTML as stored, so cleaning happens on save: every admin route that stores this HTML goes through `richHtmlForSave()` (see `lib/richHtml.server.ts`).

#### Content Blocks (`components/blocks/*`)
- **Shared (no `"use client"`).** The blocks themselves — FAQ, callout, quote, card grid, gallery, buttons — plus the registry, wire-format serialisation and design tokens. These server-render with zero client JS on public pages and the same modules render inside the editor. See [Content Blocks](#content-blocks).

#### Public Training Components (`components/training/*`)
The member-facing pieces of the `/training` resource library.

- `PasswordGate.tsx` — **Client.** Shown in place of a sub-group's content until the correct password is entered; on success the server sets a signed unlock cookie (via `/api/training/unlock`) and the route refreshes to render the real content server-side.
- `CompleteButton.tsx` — **Client.** "Mark complete" control on a post. When `min_read_seconds > 0` it drives the HMAC read timer (`/api/training/posts/[id]/timer`): it `start`s a token on mount, counts down, and only allows completion once the server `verify`s the minimum read time.
- `CompletablePostList.tsx` — **Client.** Post list with a per-post completion indicator, kept in sync with the hero progress bar via the shared completed set.
- `TrainingProgress.tsx` — **Client.** Completion progress bar in the sub-group hero — shows how many of the group's posts are done.
- `useTrainingProgress.ts` — Per-browser completion store in `localStorage` (no per-user accounts; trainees share a group password). Exposes `useCompletedSet()` and `toggleCompleted()`; starts empty on first render to avoid hydration mismatch, then fills in after mount and stays reactive across tabs via a custom event + the `storage` event.

#### Admin Content/Training/HR Components (`components/admin/{posts,training,hr}/*`)
- `posts/PostEditor.tsx` — Standalone page editor (uses `RichTextEditor`). Full-screen at **both** breakpoints; only the panel placement differs. Desktop gets the permanent Blocks and Settings sidebars; mobile edits the title in the header, puts the slug and published switch behind a "Page settings" sheet, and gives the rest of the screen to the editor. It was previously a `Modal` on mobile — the whole form inside a scrolling popup, with the editor capped at 420px and scrolling separately inside that, so the page content got about a third of the screen and a newly added block was immediately pushed out of sight. The desktop right sidebar has **Page**, **Block** and **History** tabs (History is described under `HistoryPanel`). Buttons are **Save draft** and **Publish** / **Publish changes**, with a banner when a live page has unpublished changes (Publish them / Discard) and "Unpublish this page" in Page settings. The first two tabs: Page holds the URL and `PageSettings`, Block the `BlockInspector`; selecting a block switches to Block and deselecting returns to Page (derived from the selection, not synced by an effect). Tracks unsaved changes (closing, Escape and tab close ask first), saves on Ctrl/Cmd+S, and has a **Preview** button that saves then opens a signed preview link. New posts start from a template (`lib/postTemplates.ts`). Saving sends `expected_updated_at` and handles a 409 by naming who saved and offering to replace their changes. The save that publishes a draft shows the pre-publish checklist (`lib/postChecklist.ts`) once as a "Publish anyway?" confirm. A **Share** button opens `ShareModal`.
- `posts/ShareModal.tsx` — Copy link, channel-tagged links (`?s=social&utm_source=whatsapp` etc., so Analytics can tell channels apart), the printable QR code (reuses `RedirectQrModal`, same `/<slug>` namespace), and 7-day review links with "Turn off all review links".
- `posts/PublishChecklist.tsx` — Renders `lib/postChecklist.ts` at the top of Page settings: empty page, long title, missing/long description, no share image, images without alt text (body and gallery), buttons with no link. Warnings only.
- `posts/SharePreview.tsx` — A WhatsApp/Facebook-style link card from the same fallbacks the page metadata uses.
- `posts/TagsField.tsx` — Tag chips with suggestions from tags already in use (case-insensitive reuse).
- `posts/PageSettings.tsx` — Page-level settings shared by the desktop sidebar and the mobile sheet: header style picker (Plain / Image / Banner thumbnails), header image, subtitle, description with a 160-character counter, share image (with `SharePreview`), the promo-rails toggle, "Hide from search engines", tags and the schedule (`ScheduleFields`: go-live and take-down times as local datetime inputs). The checklist sits at the top.
- `posts/MediaLibraryModal.tsx` — Grid of images already in `post-media`, newest first, with "Show more"; returns the picked URL.
- `posts/DevicePreview.tsx` — Full-screen frame of the signed preview link at phone (390), tablet (820) and computer (1440, scaled to fit) widths. Escape closes it, not the editor.
- `posts/LinkCheck.tsx` — "Check links" box under the checklist in Page settings; lists broken links and where they are.
- `posts/SavedTemplates.tsx` — Saved templates in the New post picker, with delete; hidden when there are none.
- `posts/usePostPresence.ts` — Heartbeat hook for "who else is editing" plus `presenceLine()`.
- `blocks/SlashMenu.tsx` — The "/" block menu beside the rich-text editor; open whenever the cursor's paragraph reads `/query`, keys captured before ProseMirror sees them.
- `posts/HistoryPanel.tsx` — The editor's History tab (a sheet on mobile): saved versions with who and when, and "Bring back", which loads one into the form unsaved. Reuses the block inspector's field components (`ImageField`, `TextField`, …) so uploads go through the same `post-media` route.
- `training/PostEditor.tsx` — Training post editor (uses `RichTextEditor`). Still a `Modal` on mobile: its body is one field among many rather than the whole point of the screen, and it inherits the mobile block sheets and toolbar from `BlockTools` either way.
- `training/CategoryModal.tsx`, `SubgroupModal.tsx`, `FolderModal.tsx`, `IconPicker.tsx` — Training tree CRUD modals
- `hr/HrUI.tsx` — Staff directory, leave requests, documents (main HR dashboard shell)
- `hr/JobModal.tsx` — Create/edit job listing (uses `RichTextEditor`)
- `hr/modals.tsx` — Remaining HR CRUD modals (staff, leave, reviews, applications)

#### Post Hero (`components/posts/PostHero.tsx`)
**Server.** `PostHero` renders the page header for the `image` (full-bleed photo, title over a
scrim) and `banner` (solid brand-orange band) styles; `PostPlainTitle` is the in-column title for
`plain`. An `image` post with no image falls back to plain rather than an empty dark box.

#### Post Templates (`lib/postTemplates.ts`)
Starter layouts shown when creating a post: Blank, Event, Campaign, Info + FAQ. Each is ordinary
body HTML plus page settings. Blocks are serialised from each block's own `defaults` via
`encodeProps`, so a template can't drift from a block's schema — `tests/unit/post-templates.spec.ts`
parses every template block against the wire format and its schema. The admin list also has a
**Duplicate** action (a draft copy at `<slug>-copy`), an Edited column and thumbnails.

#### Post Promo Rails (`components/posts/*`)
Desktop-only internal advertising in the empty margins of a post page. Added 2026-07-26.

- `PostRails.tsx` — **Server.** Exports `EventsRail` (left) and `CoursesRail` (right).
  Builds serialisable `PromoCard[]` and hands them to the client rotator. Events come
  from `fetchChurchSuiteEvents` (filtered to future dates and sorted — unlike
  `EventsGrid`/`WhatsOnSection`, which show past events too); courses come from
  `lib/courses.ts` with the admin-featured one first via `getFeaturedCourseId`.
- `PromoRail.tsx` — **Client.** Mounts every card stacked and shows one at a time, advancing
  every 15s. Pauses on hover/focus and does not auto-rotate under `prefers-reduced-motion`
  (WCAG 2.2.2). Card = date, artwork, Anton title, clamped description, CTA.
- `lib/promo-palette.ts` — Pure colour maths: 4-bit histogram dominant colour, reduced to an
  `"H S%"` pair. Near-black/near-white histogram buckets are skipped so cards don't all take
  the colour of a white studio backdrop.
- `lib/promo-palette.server.ts` — Fetches and decodes remote artwork (JPEG/PNG only),
  memoised per image URL. Cards with no usable artwork get `DESTINY_PALETTE` (brand orange).
- `scripts/precompute-course-palettes.ts` — Regenerates `COURSE_PALETTES` in `lib/courses.ts`.
  Run after changing any course `card.image`: `npx tsx scripts/precompute-course-palettes.ts`.

**Card treatment.** The card is light on purpose: a near-white tint of the sampled hue, a
hairline border, dark text, and the sampled colour at full strength only in the CTA pill.
One `"H S%"` pair drives all three (`hsl(${accent} 97%)` / `88%` / `30%`), so the whole
lightness ramp is tunable in one place. An earlier version filled the card with a dark
gradient, which made two 300×600 slabs the heaviest thing on the page and pulled the eye off
the article — if you are tempted to add weight back, that is the trade being made.

**Why the rotation has no animation.** Cross-fading double-exposed two opaque text-bearing
cards (both titles legible at 50%), and fading the incoming card up from `opacity: 0` left it
stranded invisible when a background tab throttled the transition. The swap is instant and
nothing transitions opacity. Unannounced motion in the page margins also competes with the
article. The hover lift stays — that one is user-driven. All cards stay mounted so their
images load once up front; mounting only the active card meant every rotation inserted a
fresh lazy `<img>` that flashed blank. Inactive cards are `aria-hidden` with `tabIndex={-1}`.

> **Why no `sharp` here.** The first version used `sharp().stats().dominant`. That traced
> ~20MB of libvips into the `/[slug]` function and pushed it to 256MB, over Vercel's 250MB
> uncompressed limit — the build passed and the *deploy* failed. `jpeg-js` + `pngjs` are
> ~800KB combined and produce identical output. Course artwork is WebP, which neither decodes,
> so those four palettes are precomputed into `lib/courses.ts` instead — they're static
> images, so a literal is cheaper and safer than any runtime decode. **Do not import `sharp`
> into anything reachable from a page component.** It is fine in the admin upload routes,
> which are their own functions.

Layout lives in `app/[slug]/page.tsx`: below 1600px the page is byte-identical to before;
at 1600px+ it becomes `grid-cols-[300px_minmax(0,768px)_300px]` with `gap-16`. The maths is
`300 + 64 + 768 + 64 + 300 = 1496` of content, `+64` of `lg:px-8` = the `max-w-[1560px]` cap,
which is why the breakpoint sits at 1600. **Every pixel of gutter costs two**, so changing
the gap means recomputing the cap and the breakpoint together. The article is first in the
DOM and placed with `col-start-2`, so promo content never precedes it for crawlers or screen
readers. **Do not add `self-start`/`h-fit` to the rail `<aside>`** — the grid's default stretch
is what gives the sticky card its scroll range; hugging the content silently disables sticky.

#### Links Pages (`components/links/*`)

The public renderer for `/links` and `/links/<slug>`, also used — unchanged — as the editor's live
preview.

- `LinkPageView.tsx` — **no `"use client"`**: a shared component, like the content blocks. It
  server-renders the page and the editor renders the very same component from unsaved state, so the
  preview is exactly the page. The theme arrives as `--lp-*` custom properties on the wrapper
  (`themeToCssVars`) plus `data-*` attributes for the discrete choices; `links.css` is the only place
  those turn into CSS. Groups consecutive plain link buttons so a "grid" theme can set them two-up.
- `links.css` — the whole stylesheet. Width rules are **container queries** on `.lp-main`, not media
  queries: in the editor the page sits in a 375px phone frame on a desktop screen and has to lay out
  like the phone. All motion is off under `prefers-reduced-motion`, background video included.
- `fonts.ts` — the extra theme typefaces (Inter, Space Grotesk, DM Serif Display, Caveat) via
  `next/font`, loaded only where a links page renders. Anton is deliberately not offered.
- Client islands, one per interactive block: `LinkButton.tsx` (click beacon, spotlight animation,
  ChurchSuite links in `ChurchSuiteModal`), `LinkEvents.tsx` (event cards; signups open in the
  modal, the rest link to `/whats-on/<slug>`), `LinkEmbed.tsx` (YouTube/Vimeo/Spotify/Apple
  Podcasts/Maps behind the media-cookie consent gate, ChurchSuite via `ChurchSuiteEmbed`; inline or
  in a `ui/Modal`), `LinkForm.tsx` (collapsed by default, honeypot field, posts to
  `/api/links/submit`). All take `preview` and swallow clicks/submits in the editor.
- `SocialIcons.tsx` — brand marks from `simple-icons` (CC0; Material Symbols has no brand glyphs).
- `LinkPageRoute.tsx` — server-only glue for both routes: loads the page once per request
  (`React.cache`), builds metadata, and records the page view (`links_view`) via `after()`.

#### Links Page Editor (`components/admin/links/*`)

- `LinksEditor.tsx` — holds page + blocks in local state until Save, which PUTs everything in one
  request. Sends the `updated_at` it loaded; a 409 means someone else saved first. Wraps its fields
  in `ImageUploaderContext` so `ImageField` uploads to `/api/admin/links/upload` (event_admin can't
  reach the posts upload route).
- `BlockList.tsx` — the block stack. Reordering is **@dnd-kit**, not the native-drag
  `useListReorder` hook, because HTML5 drag-and-drop doesn't fire on touch screens. Keyboard sensor
  included (Space + arrows on the handle).
- `BlockFields.tsx` — per-type settings, built from `components/admin/blocks/fields/*`. The event
  block uses the shared `components/admin/EventPicker.tsx` (lifted out of `/admin/nfc`).
- `AppearanceTab.tsx` + `ColorField.tsx` — presets, then every theme value, grouped into collapsible
  sections (Theme, Background, Colours, Buttons, Header, Fonts, Social icons, Layout and motion) that
  show their current value while closed. Theme options beyond the basics: background pattern
  (dots/grid/lines + strength), button size, spacing, border width, custom corner radius, icons and
  arrows on/off, header alignment, heading size and uppercase, photo size and accent ring, social
  icon style and size, page width, and the site footer on/off. All default to the original look, so
  older saved themes render unchanged. Updates are functional (`setTheme(prev => …)`) so rapid edits
  don't overwrite each other. `ColorField` wraps `react-best-gradient-color-picker` (loaded on first
  open) and only commits values `ThemeSchema` would accept.
- `controls.tsx` — the editor's shared `Section` (collapsible, with a summary line), `Segmented`
  (radio-group picker for short choices) and `Slider`.
- Per-block overrides: a link can set its own button colour, text colour, text alignment and hide its
  icon ("Customise this button"); a heading can set its own colour. They ride on the same `--lp-*`
  custom properties as the theme, so every button style honours them.
- `ProfileTab.tsx`, `SettingsTab.tsx` (slug, publish, noindex, SEO, share links, QR PNG/SVG via
  `qrcode.react`), `SubmissionsTab.tsx` (responses, CSV, per-response delete), `AnalyticsTab.tsx`
  (reuses `DayChart`/`BarRows` from `components/admin/analytics/Charts.tsx`).
- `editorTypes.ts` — `previewBlocks()` turns unsaved blocks into what the live page would show now
  (inactive, out-of-schedule and invalid blocks dropped; events resolved from the picker feed).
  Share and QR links use `window.location.origin`, **not** destinytees.uk, which still points at
  the old site.

#### NFC Page (`components/nfc/*`)

The tiles on `/nfc` — the "digital back of seats" page an NFC tag or QR code on a seat opens.

- `NfcTileGrid.tsx` — the card grid. Cards are `<button>`s, not links: everything opens in place,
  because the page exists to be finished before the next song starts. Holds the open-tile state and
  the ref to the invoking card so focus can be restored on close. The `BADGE` lookup is what the
  card promises before you tap it — "Form", "Sign up", "Details". Every tap also fires
  `trackClick("nfc", tile.id, tile.title)` (`lib/track.ts`) before opening the modal — a
  fire-and-forget beacon to `POST /api/track`, so taps show up on `/admin/analytics`.
- `NfcTileModal.tsx` — the popup. Three modes, two layouts: `embed` frames a ChurchSuite form
  (`ChurchSuiteEmbed`) with the "more details" link hung off the bottom, so the popup answers the
  question *and* the full page stays one tap away; `event` is the same layout with no branch of its
  own, because `getNfcTiles()` resolves an event tile's signup URL into `embedUrl` server-side;
  `info` shows artwork + copy + an orange CTA, the `PopupShell` layout.
  This is where the dialog semantics were first written — `role="dialog"`, `aria-labelledby`, focus
  in on open, focus restored on close, and a Tab trap — because `/nfc` is the one page used cold by
  people who have never been to the site. The four hand-rolled modals that had none of them are now
  a single `ui/ChurchSuiteModal.tsx`, which carries the same treatment. Its entrance is a CSS keyframe (`.nfc-modal-*` in `globals.css`)
  rather than the visible-state-plus-double-rAF the others use: closing unmounts immediately, so the
  entrance was the only transition that ever ran.

**Chrome suppression.** `/nfc` is deliberately standalone. Four components carry the path check:
`ChurchHeader.tsx`, `FloatingSmartSearch.tsx`, and both popups (`SitePopup.tsx`,
`events/EventPopup.tsx`). The popups matter most — an announcement auto-opening on top of a tile
popup, mid-service, is the one failure this page can't afford. The cookie banner and site banners
stay: they're consent and legal, not chrome.

#### Connect Card (`components/connect-card/*`)
- `ConnectCardCTAs.tsx` — Call-to-action buttons
- The prayer/connection form itself is built inline in `app/connect-card/page.tsx`, not a separate component

#### Report a Bug (`components/report-bug/*`)
- `ReportBugLink.tsx` — a "Report a Bug" link rendered in `ChurchFooter.tsx`. Opens an accessible in-app modal (Escape-to-close, body-scroll lock) with a small form: **Full Name**, **Email**, and **How to reproduce**. On submit it captures the current `window.location.href` as `pageUrl` and calls the `submitBugReport` server action, showing inline loading / success / error states.
- `actions.ts` — `submitBugReport(formData)` server action. Validates name/email/steps, then uses `GITHUB_TOKEN` to open a GitHub Issue on `SquareMediaGroup/destinychurch` via the GitHub REST API (`POST /repos/.../issues`), titled `Bug Report: <page path>` with the page URL (query and fragment removed, as they can hold tokens) and reproduction steps in the body. **The repository is public, so the reporter's name and email never go in the issue**: they are emailed to the tech team with a link to it, and the form says the steps are posted publicly. Returns `{ success, error? }`; a missing `GITHUB_TOKEN` yields a friendly server-misconfiguration error. Because it's public and spends our GitHub token, it's fenced with a hidden `website` honeypot (answered like a success), a 3-per-minute per-IP rate limit, and field length caps. **Requires the `GITHUB_TOKEN` env var** (see Configuration).

#### About Page (`components/about/*`)
- `AboutHero.tsx` — the About page hero band.
- `AboutMissionStatement.tsx` — the `#mission` mission-statement section (white background).
- `MagnifySection.tsx` — the church's guiding pillars, rendered from a local `pillars` list.
- `BeliefsSection.tsx` — a summary of core beliefs, linking through to `/beliefs`.
- `MeetPastorsSection.tsx` — the lead pastors introduction on a dark gradient panel.
- `TeamSection.tsx` — the staff/leadership grid, built from `lib/team.ts` (name, role, photo, email); cards are off-white by default and pick up colour on hover.
- `AboutGovernanceNote.tsx` — a short governance/transparency note pointing to `/governance`.

#### Visit (`components/visit/*`)
- `VisitSlideshow.tsx` — a client, auto-advancing photo slideshow of church life used on the Plan-a-Visit page.

#### Alpha (`components/alpha/*`)
- `AlphaTopics.tsx` — a client, expandable list of the big questions Alpha explores (each an accordion of question + description), with `AnimateIn` reveals.

#### Home Page (`components/home/*`)
- `HomePageBody.tsx` — the whole homepage composition, extracted as a server
  component so the real page (`app/page.tsx`) and the variant-preview route
  (`app/home/page.tsx`) render identical markup with a different event-card
  treatment (`cardVariant`) rather than duplicating the layout. It renders, in
  order: `HomeOverscrollColor`, `HeroSection`, `ServiceTimesBar`, `MissionSection`,
  `LatestSermonSection`, `WhatsOnSection`, `EveryoneHasAPlaceSection`,
  `WorshipWithUsSection`, `GetInvolvedSection`. The latest sermon (`getLatestVideo()`,
  falling back to `getLatestVideoFromRSS()` when the YouTube quota is exceeded) and
  `WhatsOnSection` each stream in behind their own `<Suspense>`, so the hero (the
  page's LCP element) never waits on YouTube or Supabase.
- `HomeOverscrollColor.tsx` — a render-nothing client component that sets
  `document.documentElement.style.background` to Destiny orange (`#F58021`) on
  mount and restores it on unmount, so the overscroll/rubber-band area at the top
  of the homepage matches the hero rather than flashing white.
- `HeroSection.tsx` — main hero banner with video/image.
- `MissionSection.tsx` — centered "Our Mission" statement with the lead pastors'
  avatar, on a white background.
- `LatestSermonSection.tsx` — dark image banner (rounded-3xl card, blurred
  backdrop, left-to-right black gradient, orange + ghost buttons) showing the most
  recent sermon. Title and speaker come pre-parsed from `video` (see
  `lib/sermonTitle.ts`); the Watch button links to `/sermons/[id]`, or straight to
  YouTube when the quota is exceeded. Renders nothing when there is no video.
- `WhatsOnSection.tsx` — the What's On block, all inside the `max-w-7xl`
  container: header + "View Church Calendar", the event carousel (max 6 events,
  featured one pinned first), and the "View All" button. Falls back to three
  standing weekly gatherings when the ChurchSuite feed is empty or down.
- `EventsCarousel.tsx` — the horizontal scroll track with prev/next arrows
  (client). Its `pt-3 pb-10` is load-bearing: `overflow-x` clips the cross axis
  too, so without it the cards' hover lift and drop shadows are sliced off. The
  arrows use `top-3 bottom-10 my-auto` rather than `top-1/2` so that asymmetric
  padding doesn't push them below the card midline, and the track's negative
  margin tracks the container padding at `lg` (`-mx-8`, not a fixed `-mx-4`).
- `EveryoneHasAPlaceSection.tsx` — a grid of ministry entry points (Kids, Youth,
  Young Adults, Connect Groups) with photo, blurb, and link, each revealed with
  `AnimateIn`.
- `WorshipWithUsSection.tsx` — full-bleed "Worship With Us" banner (rounded-3xl,
  lazy-loaded blurred background photo, left-to-right black gradient) inviting
  visitors to a service.
- `GetInvolvedSection.tsx` — two-up cards ("Get Connected" → `/connect`, "Join a
  Team" → `/serve`) on a white background, each with photo, blurb, and CTA.

#### Shop (`components/shop/*`)
- `ShopProductGrid.tsx` — client wrapper around the `/shop` grid; derives a category
  filter chip row from the distinct `product.category` values present ("All" + one
  chip per category, alphabetical), filters the grid client-side on click, and shows
  an empty state ("Nothing here yet — Try a different category.") when a filter
  matches nothing. Renders no chips at all if every product shares one/no category.
- `ProductCard.tsx` — storefront product tile (editorial `.shop-card` hover wipe)
- `ProductGallery.tsx` — main image + thumbnail strip (client)
- `ProductBuyPanel.tsx` — colour swatches + size pills + quantity + add-to-basket (client)
- `CartButton.tsx` — header basket icon with live item-count badge (client)
- `CheckoutForm.tsx` — Stripe Express Checkout Element (Apple Pay / Google Pay / Link, shown only when a wallet is available) above the Payment Element card form; both confirm the same PaymentIntent (client)
## API Routes & Server Actions

### Server Actions vs. API Routes

**Server Actions** (`app/*/actions.ts`):
- Call from client components directly
- Typed, type-safe
- Auto-serialize arguments & return values
- Good for: Form submission, data mutation
- Example: `app/contact/actions.ts`

**API Routes** (`app/api/*/route.ts`):
- HTTP endpoints
- Called from fetch() or external integrations
- Good for: Webhooks, public APIs, external tools
- Example: `/api/chat` (Smart Search)

---

### Key Server Actions

#### `app/contact/actions.ts`
```typescript
"use server";

export async function submitContactForm(data: ContactFormData) {
  // Validate input
  const parsed = contactFormSchema.parse(data);
  
  // Rate limit: max 5 submissions per IP per hour
  const remaining = await rateLimit(request.ip, "contact-form", 5, 3600);
  if (remaining <= 0) throw new Error("Too many submissions. Try again later.");
  
  // Insert into database
  const supabase = createServiceClient();
  await supabase.from("contact_messages").insert({
    name: parsed.name,
    email: parsed.email,
    subject: parsed.subject,
    message: parsed.message
  });
  
  // Send notification email to admin
  await sendEmail({
    to: "hello@destinytees.uk",
    subject: `New contact form: ${parsed.subject}`,
    html: renderEmailTemplate("contactNotification", parsed)
  });
  
  return { success: true };
}
```

#### `app/hire/actions.ts`
Similar structure to contact form:
- Validate form data
- Rate limit
- Insert to `hire_enquiries` table
- Send email notification

Contact messages are emailed to the tech team, except the **Safeguarding** subject: that goes only
to people with the Safeguarding Admin role (one email each), and the admin bell shows them an alert
without the sender's name. If nobody holds the role, or none of the emails send, it falls back to
the tech team so a concern is never lost.

`app/contact/actions.ts`, `app/hire/actions.ts` and `app/jobs/actions.ts` all
share `lib/formEmail.ts` (`escapeHtml`, `escapeHtmlMultiline`,
`isValidEmail`) for the HTML-escaping and email-format validation their
notification emails need — add new form actions against that helper rather
than redefining it, so a fix doesn't have to be repeated in three places.

#### `app/connect-card/actions.ts`
- Submit prayer request
- Submit connection card (first-time visitor form)
- Inserts to `contact_messages` with category prefix
- Sends email to prayer team

#### `app/jobs/actions.ts`
```typescript
export async function applyForJob(jobId: string, formData: ApplicationData) {
  // Validate
  const parsed = applicationSchema.parse(formData);
  
  // Upload CV to storage
  const file = parsed.cv;
  const { path } = await uploadToStorage(file, `job-cvs/${jobId}`);
  
  // Insert application
  await supabase.from("job_applications").insert({
    job_id: jobId,
    name: parsed.name,
    email: parsed.email,
    phone: parsed.phone,
    cv_url: path,
    cover_letter: parsed.coverLetter
  });
  
  // Send confirmation email to applicant
  await sendEmail({
    to: parsed.email,
    subject: "We've received your application",
    html: renderEmailTemplate("applicationReceived", { jobTitle })
  });
  
  return { success: true };
}
```

---

#### `app/login/actions.ts`
```typescript
// signInCore(formData)  — internal: IP → checkRateLimit
//                         → signInWithPassword → sb-remember cookie
// adminSignIn(prev, fd) — signInCore, then redirect(resolvePostLoginPath(...))
//                         → /admin for an admin, /portal for a linked staff
//                         member, else an "account not set up" error
// adminSignOut()        — signOut + delete sb-remember
```
`adminSignIn` sends admins to `/admin` and non-admin staff (a linked `hr_staff`
row) to `/portal`; admin roles take priority, so someone who is both lands on
`/admin` and can still reach `/portal` by URL.

---

### Admin API Routes

#### Two-factor sign-in (`/api/auth/mfa/*`, `/api/admin/me/two-factor`, `/api/admin/users/[id]/two-factor`)
```typescript
// POST /api/auth/mfa/enroll   → { factorId, qrCode, secret }
//   Start setting up an authenticator app. Refused (409) once one is confirmed:
//   replacing it needs a backup code or a Super Admin reset, never a password alone.
//   Throws away any half-finished set-up first.
// POST /api/auth/mfa/verify   { factorId, code } → { ok, backupCodes? }
//   challengeAndVerify on the caller's own cookie session, which Supabase
//   upgrades to aal2. When the factor wasn't confirmed yet (read from Supabase,
//   not the request) this finishes set-up and returns the 8 backup codes, once.
//   Rate-limited per user and per IP on top of Supabase's own limit.
// POST /api/auth/mfa/recover  { code } → { ok }
//   Spend a backup code. Removes the authenticator and all backup codes so the
//   person sets up a new app straight away; emails them; audits success and
//   failure. 5 wrong codes in 15 minutes → 429 for 15 minutes (admin_mfa_lockouts).
//
// AUTHORIZATION: these three sit outside /api/admin on purpose (middleware would
// refuse a password-only session, and this is how that session does its second
// step). Each starts from signedInAdmin() in lib/twoFactor.server.ts: signed in
// AND holds an admin role, else 401. tests/unit/two-factor.spec.ts guards that.
//
// GET  /api/admin/me/two-factor → { enabled, backupCodesRemaining }
// POST /api/admin/me/two-factor → { backupCodes }   (replaces every old code)
//   OPEN_PATHS (any admin, own account only). POST re-checks aal2 itself.
// DELETE /api/admin/users/[id]/two-factor
//   Super Admin only (fail-closed default for /api/admin/users). Removes the
//   person's authenticator and backup codes; audited; they're emailed. For
//   someone who has lost both phone and codes.
```


#### `POST /api/admin/sermons/upload`
```typescript
// FormData: title, speaker, notes, youtubeVideoId (all optional except title
// and the audio file itself) → createBuzzsproutEpisode() (lib/buzzsprout.server.ts)
// → 201 with the created episode.
//
// AUTHORIZATION: sermon_admin, via ROUTE_RULES.
//
// Publishes straight to Buzzsprout — no Supabase Storage write, nothing
// persisted in this app's own database (the "no DB" sermons architecture is
// unchanged). Audio MIME allowlist (mpeg/mp3/wav/x-m4a/mp4), 300MB cap.
// A youtubeVideoId, when given, is embedded on the Buzzsprout episode as an
// HTML-comment pairing hint (lib/podcast.ts's extractYouTubeIdHint reads it
// back out of the public RSS feed) — see the /sermons write-up above.
```

#### `POST /api/admin/sermons/review-speakers`
```typescript
// Body: { force?: boolean } → reviewSermonSpeakers() (lib/speakerReview.server.ts)
// → { reviewed, changed[], skipped, errors } and an audit-log entry.
//
// AUTHORIZATION: sermon_admin, via ROUTE_RULES.
//
// Runs an AI pass over the sermon archive's speaker attribution, writing
// corrections to the speaker_overrides table. By default skips videos already
// reviewed (an override row exists) so a re-run only costs new sermons; force
// re-reviews everything. Node runtime, maxDuration = 300 — a full first pass is
// a few dozen batched OpenAI calls. Driven from the Speaker Review panel on
// /admin/sermons (components/admin/SpeakerReviewPanel.tsx).
```

#### `POST` / `DELETE /api/admin/sermons/speaker`
```typescript
// POST   Body: { video_id, speaker } → upserts speaker_overrides
//        (reviewed_by: "admin"). speaker: "" is stored as null — a
//        *confirmed* "no individual speaker", same rule the AI path uses.
// DELETE Body: { video_id } → deletes the override row outright (the
//        "Revert to YouTube" action — falls back to lib/sermonTitle.ts's
//        regex-parsed speaker, distinct from POSTing an empty speaker).
//
// AUTHORIZATION: sermon_admin, via ROUTE_RULES.
//
// The manual, hand-typed counterpart to review-speakers above — both write
// the same speaker_overrides row. Driven from the manual speaker editor on
// /admin/sermons (components/admin/SpeakerEditor.tsx). recordAudit() on
// both verbs.
```

#### `GET` / `POST /api/admin/sermons/series`, `DELETE /api/admin/sermons/series/[id]`
```typescript
// GET    → sermon_series rows merged with a live YouTube snippet per row.
// POST   Body: { input } → a pasted playlist URL or bare id. Extracts the
//        id from a URL's `list=` param, validates it resolves via
//        getPlaylistSnippet() (lib/youtube.ts), then inserts into
//        sermon_series. 409 on a duplicate playlist_id.
// DELETE (on /[id], the playlist id) → removes the row only — the YouTube
//        playlist itself is never touched.
//
// AUTHORIZATION: sermon_admin, via ROUTE_RULES.
//
// Manages the playlist ids that back the public Series filter on /sermons
// (see Database Schema §27, lib/sermonSeries.server.ts). Driven from
// components/admin/SeriesManager.tsx. recordAudit() on POST and DELETE.
```

#### Design tickets — `/api/admin/design/tickets/**`
```typescript
// GET    /                          → the whole queue + a deliverable_count per row
// POST   /                          → a designer filing a ticket on someone's behalf
// GET    /[id]                      → one ticket with its thread and its files
// PATCH  /[id]                      → editable fields. NOT status — see below
// DELETE /[id]                      → the ticket, and any stored deliverable files
// POST   /[id]/status               → every designer-side move
// POST   /[id]/notes                → a thread note, internal or visible
// POST   /[id]/deliverables/upload   → image/PDF straight into Supabase Storage (<=50MB)
// POST   /[id]/deliverables/link     → record a Drive/Playbook video share link
// DELETE /[id]/deliverables/[did]    → the row and its backing file (if any)
// GET    /[id]/deliverables/[did]/download → 302 to a fresh signed URL (or the link)
//
// AUTHORIZATION: design_admin, via ROUTE_RULES. Handlers don't re-check —
// middleware already did, and every one uses the service client.
//
// STATUS IS NOT IN THE PATCH ALLOW-LIST. It moves only through
// applyTransition() in lib/designTickets.server.ts, called from /status here
// and from the requester's PATCH in /api/design-request/[token]. That is the
// single writer, so the workflow can't be sidestepped by a field update.
//
// applyTransition also enforces what the UI can only suggest:
//   - in_progress → delivered needs >=1 deliverable AT THE CURRENT REVISION.
//     A disabled button is a courtesy; "delivered" with nothing to download is
//     the one state that makes the requester's email a lie.
//   - the UPDATE is conditioned on the status we read (.eq("status", from)), so
//     two designers with the queue open in two tabs is a clean 409 for the
//     second, not a silent overwrite.
//
// UPLOADS split by kind (Playbook's upload endpoint sends no CORS headers, which
// silently blocked every direct browser upload, so the old prepare/complete +
// direct-PUT dance was retired):
//   - image/PDF (<=50MB): /deliverables/upload takes the bytes in ONE request and
//     writes them into the private design-deliverables Supabase Storage bucket.
//     The 50MB cap is why a single request is fine here.
//   - video (any size): NOT uploaded. /deliverables/link records a Drive or
//     Playbook share URL the designer pasted; the bytes never touch our server.
//   - legacy Playbook assets: still readable, but nothing writes new ones.
//
// DOWNLOADS mint a fresh URL per click and 302 to it, no-store — never persisted
// or emailed, because it expires (a Supabase signed URL in ~60s, a Playbook
// display URL in ~24h), so a cached one is a button that works until it silently
// doesn't. A 'supabase' row gets a signed URL from the bucket, a 'playbook' row
// getTemporaryDisplayUrl(), and a 'link' row redirects straight to the pasted URL.
// No Playbook permalink is ever requested — see lib/playbook.server.ts.
```

#### `GET|PATCH /api/admin/onboarding`
```typescript
// The signed-in admin's own onboarding progress.
// GET    → { completed_steps: string[], gate_seen: boolean, dismissed: boolean }
// PATCH  → the same, after merging the body in
//
// AUTHORIZATION: in OPEN_PATHS (lib/adminRoles.ts) because every admin needs
// their own progress regardless of role. The row is keyed off auth_user_id
// taken from the caller's cookie session, never from the body, so there is no
// path here to read or write anybody else's.
//
// PATCH merges rather than replaces: completed_steps unions with what's
// already stored, so two tabs finishing different sections can't clobber each
// other. Pass reset: true to clear it (the "run it again" button).
```

#### HR checklist routes (`/api/admin/hr/checklist-templates/*`, `/api/admin/hr/checklists/*`)
```typescript
// HR Admin only (hr_admin/super_admin, via /api/admin/hr/** route rules).
// Templates:
GET|POST         /api/admin/hr/checklist-templates       // list / create a reusable template
PATCH|DELETE     /api/admin/hr/checklist-templates/[id]  // rename / edit items / delete
// A staff member's live checklist (rows copied from a template on start):
GET|POST         /api/admin/hr/checklists                // ?staffId= — list / start from a template
PATCH|DELETE     /api/admin/hr/checklists/[id]           // tick an item / edit / remove
```

#### Audit log routes (`/api/admin/audit/*`)
```typescript
GET  /api/admin/audit          // the log itself
// Query: ?q= &actor= &section= &action= &entity= &entity_id= &range= &before=
//   range: today | week | month | quarter | all   (default month)
// Returns: { entries, hasMore, nextBefore, facets }
//
// Paginated with a keyset (before=<id>), not an offset: the log only grows and
// is always read newest-first, so an offset would re-scan what it had already
// returned and could skip a row that landed mid-scroll.
//
// `facets` (first page only) counts actors/sections/actions over the range and
// search but NOT the chip filters — a chip has to keep showing what picking it
// would give you, the same way lib/useAdminList.ts counts.

POST /api/admin/audit/ask      // { question } → { answer, entries, degraded? }
// The plain-English half. Tool-calling over the log (lib/auditAI.ts):
// search_audit_log and count_audit_log run real queries and hand back bounded
// slices, so the model never sees the whole log and every claim is grounded in
// rows the reader can then open. Not streamed, unlike /api/chat: the answer and
// the entries behind it arrive together so the claim and its evidence can't be
// read apart. With no AI configured (or on an API failure) it falls back to a
// plain keyword search, labelled as one, rather than refusing to answer.

GET  /api/admin/audit/reports  // the stored weekly reports, newest first
```

#### Analytics routes (`/api/admin/analytics/*`)
```typescript
// Site Admin or Super Admin (ROUTE_RULES in lib/adminRoles.ts — landed
// together with the /admin/analytics nav entry, since the nav test asserts
// the two never drift apart). GET only, so tests/unit/audit-coverage.spec.ts
// has nothing to say about it — reads aren't audited in this codebase.

GET  /api/admin/analytics       // engagement_events, via one RPC round trip
// Query: ?range= (today|week|month|quarter|all, default month) &source=
// (redirect|nfc|links) &target=<slug|id|href> &bots=1 (include, default off)
// Calls engagement_rollup(); the whole response IS that function's jsonb
// return value: { totals, timeseries, bySource, byTarget, byCountry,
// byReferrer, byDevice, byBrowser, bySrcTag }. 503 with a "run the migration"
// message if the RPC doesn't exist yet (PostgREST PGRST202).

GET  /api/admin/analytics/site  // the "Whole site" tab's data
// Query: ?range= (same set as above; "all" falls back to a 24-month window,
// the longest any Vercel plan offers, and lets the plan itself decide via
// the "plan" error path). Wraps lib/vercelAnalytics.server.ts#fetchSitePanel.
// A SEPARATE route from the one above on purpose: a slow or failing call to
// Vercel's API must never hold up the click-log numbers on the other tabs.
```

#### `/api/song-requests` — public song requests
```typescript
// GET  /api/song-requests[?device=] → { open, eventName, playing, requests[], cooldown }  (polled every 10s; queue is Spotify's own, cooldown = seconds until this device may request again)
// GET  /api/song-requests/search?q= → { tracks[] }  explicit tracks already removed; empty while closed
// POST /api/song-requests          { trackId, deviceId, website } → { ok } | { error }
//      honeypot `website`; per-IP rate limit; 403 closed, 422 explicit, 409 already queued,
//      429 cooldown (one request per device per 5 min, returns `cooldown` seconds) / queue full / device limit, 503 Spotify unavailable or no active device
```

#### `/api/admin/song-requests/*` — song requests (Event Admin)
```typescript
// GET    /api/admin/song-requests          → { configured, connection, device, settings, requests }
// PUT    /api/admin/song-requests          { open?, eventName?, maxQueue?, perDeviceLimit? } (audited)
// DELETE /api/admin/song-requests/[id]     hide from the public list (Spotify cannot dequeue) (audited)
// GET    /api/admin/song-requests/spotify/connect   → redirect to Spotify (state cookie)
// GET    /api/admin/song-requests/spotify/callback  → stores refresh token, back to the admin page
```

#### `/api/talent-show` — talent show audience voting
```typescript
// GET  /api/talent-show[?voter=]      → { voter, showName, open, myVote, acts[] }  sets the httpOnly voter cookie (polled every 15s)
// POST /api/talent-show               { actId, voter, website } → { ok, myVote, changed } | { error }
//      voter id = cookie first, then the page's localStorage copy; one vote per device per round (upsert);
//      honeypot `website`; rate limits per device+IP with a looser per-IP cap (the room shares Wi-Fi); 403 closed, 404 hidden/unknown act
// GET  /api/talent-show/screen        → { showName, open, revealed, total, actCount, results[] }  results empty until revealed;
//                                       each result has votes, judgeXs and score (votes + 2 × judgeXs), ranked by score
```

#### `/api/admin/talent-show/*` — talent show voting (Event Admin)
```typescript
// GET    /api/admin/talent-show             → { settings, acts[] (with votes, incl. hidden), total }
// PUT    /api/admin/talent-show             { showName?, votingOpen?, resultsRevealed? } (audited)
// POST   /api/admin/talent-show/acts        { name, performers?, description? } (audited)
// PATCH  /api/admin/talent-show/acts/[id]   { name?, performers?, description?, hidden?, judgeXs? (0-4) } (audited)
// DELETE /api/admin/talent-show/acts/[id]   deletes the act and its votes (audited)
// POST   /api/admin/talent-show/reorder     { ids[] } running order
// POST   /api/admin/talent-show/new-round   round + 1, closes voting, hides results, judges' X's to 0; old votes kept but not counted (audited)
```

#### `POST /api/links/submit` — public form-block submissions
```typescript
// Body: { blockId, values: { [fieldId]: string | boolean }, website }.
// `website` is a honeypot: filled in → quiet { ok: true }, nothing stored.
// The block must be an active form block on a published page; values are
// checked against that block's own field list (required, email format,
// length), and anything not in the list is dropped. Stores [{ id, label, value }]
// in field order in link_form_submissions, then — via after(), never failing the
// request — emails notifyEmail if the block has one (lib/emailCard.ts). The
// email's link uses SITE_ORIGIN (lib/appApi.ts), not destinytees.uk.
// Rate-limited per IP at the site-wide default.
```

#### `POST /api/track` — public beacon for `/nfc` and `/links`
```typescript
// Unauthenticated, reachable by anyone — the pages it serves are public. Not
// under /api/admin, so middleware.ts doesn't guard it and it's outside
// audit-coverage.spec.ts's walk (it records visitors, not admins).
// Body (text/plain, matching sendBeacon's constraints — application/json is
// not CORS-safelisted for beacons): { source: "nfc"|"links", targetKey }.
// "redirect" is never accepted here — see lib/track.ts's BeaconSource.
// targetKey is checked against the real thing it claims to be (a live
// nfc_tiles id/PINNED_TILES fixture, an active link_blocks id on a published
// links page, or — for /links' database-down fallback — an href in
// lib/linksSteps.ts) before
// anything is written; the label always comes from that lookup, never the
// body. Rate-limited via lib/rateLimit.ts's checkRateLimit(ip, 600) — a much
// higher ceiling than the site-wide default of 15/min, because this endpoint
// is hit by a whole room on a church WiFi's single NAT IP, not one person.
// Always answers 204, whatever happened — a beacon has nobody to tell.
```

**AUTHORIZATION: Super Admin only, by omission.** `/api/admin/audit` has no
`ROUTE_RULES` entry, and anything under `/api/admin` that isn't listed there is
Super Admin only (fail closed). That is deliberate rather than an oversight: the
log spans every section, so a rule granting any other role would let them read
HR's activity, and a rule narrow enough to prevent that would be a second,
drifting copy of the RBAC table.

#### `/api/admin/links/*` — links pages (Event Admin)
```typescript
// GET    /api/admin/links                 → { pages } with 30-day views30/clicks30
// POST   /api/admin/links                 { slug, title, preset?, duplicateFrom? } → new draft page
// DELETE /api/admin/links?id=             (not the main page; blocks + responses cascade)
// GET    /api/admin/links/[id]            → { page, blocks (raw, so broken ones can be fixed), updatedAt }
// PUT    /api/admin/links/[id]            { page, blocks, updatedAt } → validateSave()
//        (lib/linkPages/save.server.ts: zod per block, pinned events re-resolved
//        against the live feed, main page can't move or unpublish) → link_page_save()
//        409 if updated_at moved since the editor loaded (someone else saved).
// GET    /api/admin/links/[id]/submissions[?format=csv]   (CSV cells formula-escaped)
// DELETE /api/admin/links/[id]/submissions?submission=    (audited without the person's details)
// GET    /api/admin/links/[id]/analytics?range=week|month|quarter
//        views (links_view) + clicks (links) for the page's blocks, bots excluded
// POST   /api/admin/links/upload          sharp → WebP ≤2000px into post-media, `links-` prefix
```

#### `GET /api/admin/search`
```typescript
// Cross-section record search — the records half of the ⌘K palette.
// Query: ?q=<at least 2 characters>
// Returns: { hits: AdminSearchHit[] }  — up to 6 per section
//
// Sections searched: posts, redirects, products, orders, training categories,
// training posts, course dates, admin users.
//
// AUTHORIZATION: this path is in OPEN_PATHS (lib/adminRoles.ts) because every
// admin needs the palette — but it is NOT unguarded. The route re-reads the
// caller's roles from the service client and only queries the sections that
// role can open, so results can never include a section the caller would be
// bounced out of. Each section runs in parallel and a failing one is dropped
// rather than blanking the whole palette.
//
// HR is deliberately not searched. See "Admin navigation, search and keyboard
// shortcuts".
```

#### `POST /api/admin/me/email` and `POST /api/admin/me/email/confirm`
```typescript
// POST /api/admin/me/email          { email, authenticatorCode } → { ticket }
//   Checks a fresh code from the caller's authenticator app, then emails a
//   6-digit code to the new address. Nothing changes yet.
// POST /api/admin/me/email/confirm  { ticket, code } → { email }
//   Checks the emailed code, changes the sign-in email, updates the copies,
//   writes the audit log and emails a notice to the old address.
//
// AUTHORIZATION: OPEN_PATHS (any admin, own account only). Both start from
// signedInAdmin() and re-check aal2; the account is never read from the body.
```
See [Changing your own sign-in email](#admin-own-email-change).

#### `GET /api/admin/me`
```typescript
// The signed-in admin's own email, id and role flags, in one request.
// Returns: { email, id, roles }
//
// Shared by the sidebar, header and palette through lib/useAdminSession.ts,
// which caches the promise at module scope so mounting three consumers is
// still one request. /api/admin/me/roles remains for existing callers.
//
// Also in OPEN_PATHS: it only ever returns the caller's own details.
```

#### Status page incidents — `/api/admin/status/incidents/**` (Site Admin)

```
GET   /api/admin/status/incidents                 // open + resolved in the last 30 days, with updates (newest first)
POST  /api/admin/status/incidents                 // { title, kind: outage|degraded|maintenance, components: string[], message }
PATCH /api/admin/status/incidents/[id]            // { kind?, components?, title?, resolved?: boolean }
POST  /api/admin/status/incidents/[id]/updates    // { message } — a line on the public timeline
```

Component ids are validated against `lib/statusComponents.ts` (keep in step with `componentCatalog` in
`apps/status/src/lib/status.ts`). "Amber alert" is the UI name for `degraded`. Every write is audited
(section `site`). `GET /api/cron/status-outage-alerts` (every 10 minutes from `.github/workflows/status-outage-alerts.yml`, since Vercel Hobby only allows daily crons; needs the `CRON_SECRET` repository secret) emails every
`site_admin` through the site's Resend sender (`sendEmailCard`) once per outage still open after an hour,
and stamps `long_outage_alerted_at`. Amber alerts and maintenance never email.

#### `GET|POST /api/admin/redirects`
```typescript
// GET  — select("*") ordered by created_at desc.
// POST — body is { slug, target_url, label } (snake_case, matching the
// `redirects` columns — not { targetUrl, active } as previously documented
// here). slug is trimmed/lowercased; target_url is trimmed. No rebuild is
// triggered — redirects resolve at request time in app/[slug]/page.tsx, not
// via next.config.ts. Audited via recordAudit() on create.
// /api/admin/redirects/[id] (not shown) handles PATCH (toggle active,
// partial update) and DELETE, each audited the same way.
```

#### `GET /api/admin/events`
```typescript
// Event picker feed for /admin/featured-event.
// Projects the ChurchSuite index to { slug, identifier, sequence, id, name,
// start, end, endsAt, image, category, location, sessionCount }.
// force-dynamic — admin must never see a stale list.
```

#### `GET|PUT /api/admin/featured-event`
```typescript
// Read/write the featured_event singleton: target + hero overrides.
// PUT deletes the superseded image from `popup-images`, then
// revalidatePath("/whats-on") and revalidatePath("/").
// Deliberately never writes popup_* — see /api/admin/featured-event/popup.
```

#### `PUT /api/admin/featured-event/popup`
```typescript
// Partial update of the popup_* columns only. A full-row upsert from the
// event-popup admin page would blank every hero override.
// Rejects popup_active when no event is featured, with a readable message.
// No revalidatePath — app/layout.tsx reads the popup with noStore().
```

#### `GET|PUT /api/admin/banner`, `GET|PUT /api/admin/popup`
`PUT` accepts optional `starts_at` / `ends_at` (ISO, `""`/`null` clears) through
`parseWindow()` in `lib/schedule.ts`. Only keys that are sent are written, so a
save from a page that doesn't know about scheduling leaves an existing window
alone. An end before the start is a 400.

#### `POST /api/admin/popup/upload`
```typescript
// Upload image for pop-up (also used by the featured-event admin)
// FormData: { file: File, prefix?: "popup" | "featured-event" | "event-popup" | "nfc" }
// `prefix` is allowlisted rather than interpolated so it can't escape into a path.
// Logic:
// 1. Check auth
// 2. Upload to storage bucket
// 3. Return public URL or signed URL
// 4. Admin uses URL in pop-up form
```

#### `GET|POST|PUT|DELETE /api/admin/nfc`
```typescript
// CRUD for the nfc_tiles rows behind /nfc. Auth is free: middleware.ts matches
// /api/admin/:path*, so an unauthenticated caller never reaches the handler.
//
// Writes go through one buildPayload() validator so POST and PUT can't drift:
//   - mode = "embed" requires an embed_url that passes isEmbeddable()
//     (hostname ends with churchsuite.com). Anything else sets X-Frame-Options
//     and would render as a blank white box, so it's rejected with a sentence
//     telling the admin to use a details tile instead.
//   - mode = "event" takes only an event_identifier from the client and
//     re-resolves it server-side via resolveEvent() → getEventIndex(). That's
//     where embed_url (the signup URL + #form_event_signup), event_slug,
//     event_name, event_sequence and event_ends_at are written. Three named
//     failures, each naming the way out: the event is gone from the calendar,
//     it takes no signups, or it books through a site that refuses framing.
//   - cta_link must start with "/" or "https://".
//   - Length limits mirror the DB checks so the admin gets a readable error
//     rather than a Postgres constraint string.
//
// PUT/DELETE remove the superseded image from `popup-images` only *after* the
// row write succeeds, so a failed write can't orphan the live artwork.
// No revalidatePath — getNfcTiles() reads with noStore().
```

#### `POST /api/admin/revalidate`
```typescript
// Manually trigger ISR for a path
// Body: { path: string }
// Logic:
// 1. Check auth
// 2. Call revalidatePath(path) or revalidateTag(tag)
// 3. Return success
```

#### `GET /api/admin/posts/[id]/preview`
```typescript
// Signed preview URL for a (possibly unpublished) post
// Query: ?kind=review for a 7-day review link (audited); otherwise one hour
// Returns: { url: "/<slug>?preview=<expiry>.<hmac>", expiresAt }
// See lib/postPreview.server.ts and the /[slug] catch-all
```

#### `DELETE /api/admin/posts/[id]/preview`
```typescript
// Turns off every preview and review link for the post by bumping
// posts.review_link_version (tokens are signed with it). Audited.
```

#### `GET /api/admin/posts` · `PATCH|DELETE /api/admin/posts/[id]`
```typescript
// GET: every post including the Bin, each with views_30d (post_view_counts RPC);
//      purges binned posts older than 30 days first (lib/posts-admin.server.ts)
// PATCH: partial update. mode: "draft" | "publish" | "discard_draft" (see the
//        posts schema notes); none = direct write (list toggle, Bin restore).
//        expected_updated_at → 409 { conflict, current } if someone saved
//        since; restore: true takes it out of the Bin; redirect_old_slug:
//        false skips the old-URL redirect; returns redirected_from when one
//        was made. Sets updated_by from the admin profile name (else email)
// DELETE: moves to the Bin; ?permanent=1 deletes a binned post for good
```

#### `GET /api/admin/posts/[id]/revisions` · `GET …/revisions/[revisionId]`
```typescript
// The post's saved versions (newest 30), newest first, without content;
// then one version's snapshot. Read-only: restoring happens in the editor.
```

#### `GET|POST /api/admin/posts/templates` · `DELETE …/templates/[templateId]`
```typescript
// Saved post templates (audited). POST { label, description?, fields } keeps
// the content and page settings only.
```

#### `POST|DELETE /api/admin/posts/[id]/review`
```typescript
// POST { note? }: marks the post for review and notifies site_admin (audited).
// DELETE withdraws. Publishing also clears it.
```

#### `POST|DELETE /api/admin/posts/[id]/editing`
```typescript
// Editor heartbeat (audit-exempt). POST returns { others: [{ name }] } seen
// in the last 60s; DELETE on close. Stale rows are swept occasionally.
```

#### `GET /api/admin/posts/media`
```typescript
// The post-media bucket, newest first, 60 per page: { items, nextOffset }.
```

#### `POST /api/admin/posts/suggest`
```typescript
// Writing help (audit-exempt, nothing stored). { kind: "description", title, body }
// or { kind: "alt", src } → { suggestion }. 503 when AI isn't configured.
```

#### `POST /api/admin/posts/check-links`
```typescript
// { body } → { checked, problems: [{ href, where, problem }], truncated }.
// Max 25 links; private hosts refused on every redirect hop (audit-exempt).
```

#### `GET /api/admin/posts/check-slug`
```typescript
// Live slug-availability check for the post editor
// Query: ?slug=<candidate>&excludeId=<postId?>
// Logic:
// 1. Delegate to lib/posts-slug.ts → checkSlug() with the service client
// 2. Always returns 200 with { available, slug, reason? } so the editor
//    can show inline validation feedback while typing (excludeId lets an
//    existing post keep its own slug when editing)
```

---

### Public API Routes

#### Design requests — `/api/design-request/[token]/**`
```typescript
// GET   /                                  → the requester's view of their ticket
// PATCH /                                  → changes_requested | closed | cancelled
// GET   /deliverables/[did]/download       → 302 to a fresh signed URL (or the link)
// POST  /deliverables/[did]/confirm        → the requester's "I have this, you can
//                                            delete it" — stamps confirmed_at for the
//                                            purge cron. Idempotent (re-confirming
//                                            keeps the original timestamp, so it can't
//                                            push the deletion window back). 'link'
//                                            deliverables can't be confirmed (400).
//
// AUTHORIZATION: the share token, not a session — most requesters aren't staff
// and shouldn't need an account to collect a poster. Every route re-derives the
// ticket from the token and matches child rows against it, so a valid token for
// ticket A cannot reach ticket B's files. A bad, malformed or deleted token all
// return the same 404, so probing tells you nothing.
//
// The response is hand-built by requesterView() — deliberately not a select("*")
// passthrough. Internal notes, the assignee's email and the requester IP hash
// are dropped there, and adding a column to the table exposes nothing until
// someone edits that function.
//
// PATCH is rate-limited per IP and passes actor "requester" to canTransition,
// so posting {"to": "delivered"} on your own ticket is rejected. A change
// request must carry a note, and is capped at MAX_CHANGE_REQUESTS (5) — past
// that it isn't a design problem any more. Cancelling stays available.
```

#### `POST /api/chat`
```typescript
// AI-powered conversational Smart Search (the FloatingSmartSearch widget).
// Body: { messages: { role: "user" | "assistant"; content: string }[] }
// Response: NDJSON stream of { type: "text" | "tool_call" | "tool_result" | "done" | "error", ... }

// Logic:
// 1. Rate limit (429 on excess): 5 questions a minute per browser (`dc-asker`
//    cookie; with no cookie, per IP + user agent), and 30 a minute per IP
// 2. Validate messages: user/assistant roles only (blocks injected system turns),
//    <=2000 chars each, last must be user <=300 chars (else 400)
// 3. getOpenAI() null-check → NDJSON fallback routing to /contact
// 4. Tool-calling loop (up to MAX_TOOL_ROUNDS=4 — enough for search → extract_page
//    → answer, plus headroom) on gpt-4.1-mini:
//    - System prompt: buildSmartSearchPrompt() (lib/siteKnowledge.ts) — church
//      facts + today's date + tool guidance
//    - tools: TOOL_DEFINITIONS (lib/smartSearch/tools.ts) — find_products,
//      get_weather, get_directions, search_web, extract_page
//    - A per-request ToolContext (createToolContext(), tracks seenUrls) is
//      threaded through every executeTool() call so extract_page can only
//      open URLs a search_web call in this same request actually returned
//    - Streams assistant text as `text` events; emits a `tool_call` event per
//      tool invoked (drives the client's "Searching the web…" status line),
//      runs tool calls, emits each result as a `tool_result` event, feeds
//      results back, repeats
// 5. Client (FloatingSmartSearch) accumulates `text` (parsed for PAGE/CTA/OPTION)
//    and renders each `tool_result` as a card (ResultCards.tsx)
```

#### `GET /api/events/[slug]/ics`
```typescript
// Calendar download for an event series — the .ics link on every /whats-on/[slug]
// page and event card. Public and outside the /api/admin/* matcher: it serves only
// what the ChurchSuite feed already publishes, so it needs no auth.
// Logic:
// 1. getEventIndex() (lib/events.server.ts), then resolve `slug` via bySlug with the
//    same identifier fallback as the event page (a `-<identifier>` suffix on a
//    renamed/disambiguated URL still downloads instead of 404ing). 404 if unmatched.
// 2. buildIcs({ series, occurrence, baseUrl }) from @destiny/shared builds the VCALENDAR.
//    Without ?occurrence= the file contains every upcoming session, so subscribing to a
//    recurring event adds the whole run at once; ?occurrence=<id> narrows it to one.
// 3. Returns text/calendar as an attachment (filename `<slug>.ics`).
// revalidate = 300; Cache-Control public, s-maxage=300, stale-while-revalidate=600.
```

#### `GET /api/youtube/videos`
```typescript
// Returns getAllVideos(50) — the sermon archive's video list (lib/youtube.ts).
// Fetched client/server-side by the /sermons page; no separate sync job or
// cache table — YouTube is queried directly on each call.
```

#### `GET /api/youtube/status`
```typescript
// { quotaExceeded: boolean } — lib/youtube.ts isYouTubeQuotaExceeded().
// revalidate = 3600. Lets the client show a friendly fallback if the
// YouTube Data API daily quota has been used up.
```

#### `GET /api/youtube/thumbnail/[id]`
```typescript
// Proxies a YouTube video thumbnail image (avoids hot-linking i.ytimg.com directly).
```

`GET /api/sermons/more` was removed in September 2026 — `SermonGrid.tsx` now
receives the full archive (`getFullSermonArchive()`) from the server component
and filters/reveals it entirely client-side, no further network calls.

#### `GET /api/youtube/live`
```typescript
// Livestream status, polled client-side every 30s by LiveContext.
// Response: { live, videoId, title?, startedAt?, scheduledFor?,
//             serverTime?, checkedAt }
// dynamic = "force-dynamic"; Cache-Control: s-maxage=30, stale-while-revalidate=30
//
// ?debug=1 additionally returns `source` — which detection layer answered
// (channel-page | videos.list |
// confirmed-offline | no-signal | disabled | no-channel | error) — and sets
// no-store. That is the fastest way to work out why the banner is or isn't
// showing in production without a redeploy.

// Backed by lib/liveStatus.server.ts getLiveStatus() — see Libraries & Utilities.
```

#### `GET /api/cron/hr-review-reminders`
```typescript
// Daily at 06:00 (vercel.json). Bearer CRON_SECRET — fails closed with 503 if
// unset (an open "send an email" endpoint is worse than not running).
//
// Finds hr_reviews with next_review_date within the next 14 days that haven't
// been reminded yet (reminder_sent_at IS NULL; no lower bound, so overdue-but-
// never-reminded reviews still surface), emails ONE digest to HR_NOTIFICATIONS_EMAIL
// via lib/hrEmail.ts (reviewer is free text, so there's no per-reviewer address),
// then stamps reminder_sent_at so the same review isn't re-sent each day it stays
// in the window. NOT under /api/admin, so middleware.ts doesn't guard it.
```

#### `GET /api/cron/analytics-anonymise`
```typescript
// Daily at 03:00 (vercel.json). Bearer
// CRON_SECRET — fails closed with 503 if unset. Calls
// engagement_anonymise_ips(ANALYTICS_IP_RETENTION_DAYS ?? 90), which blanks
// `ip` on old engagement_events rows and returns how many it touched.
// visitor_hash and every other column survive — the row keeps counting, it
// just stops being personal data. See Database Schema §24.
```

#### `GET /api/cron/ip-reputation-refresh`
```typescript
// Weekly, Monday 05:00 (vercel.json). Bearer CRON_SECRET — fails closed with
// 503 if unset. Fetches the four range lists behind ip_category (Tor, X4BNet
// VPN, X4BNet datacenter, Apple Private Relay — see Database Schema §24b),
// chunks each into ~10,000-row upserts through the service-role client, then
// deletes whatever the previous run for that source left behind (a
// batch-swap, not a truncate — the table is never briefly empty). Each
// source is independent: one failing (a GitHub outage, a changed URL) does
// not stop the other three refreshing. maxDuration = 300.
```

#### Cron ops alerting (`lib/cronOpsLog.ts`, `lib/cronOpsAlert.server.ts`)
```typescript
// Non–Destiny One scheduled jobs call reportCronOpsFailure(job, problem, details?)
// on a hard failure or a partial one worth waking someone for. That writes one
// JSON log line (kind: "cron_failure") and emails CRON_OPS_ALERT_RECIPIENT,
// falling back to D1_OPS_ALERT_RECIPIENT then SMART_SEARCH_ALERT_RECIPIENT.
// Destiny One crons keep sendOpsAlert (lib/destinyOne/opsAlertEmail.server.ts),
// which logs the same JSON shape with scope: "destiny-one" and uses Destiny One
// wording in the email.
```

#### `GET /api/cron/design-deliverables-purge`
```typescript
// Daily at 04:00 (vercel.json). Bearer CRON_SECRET — fails closed with 503 if
// unset (an open "delete confirmed deliverables" endpoint is worse than not
// running). NOT under /api/admin, so middleware.ts doesn't guard it.
//
// Sweeps design_ticket_deliverables where confirmed_at is at least 48h old,
// deletes the backing file (deleteDeliverableStorage handles the Supabase bucket
// object or a legacy Playbook asset; a 'link' row owns no bytes and is never
// swept because it can't be confirmed), then deletes the row. Because it runs
// once a day, the real-world floor is 48-72h, not exactly 48. Per-row try/catch:
// one file that won't delete is logged and skipped, not a whole failed run.
```

#### `GET /api/cron/destiny-one-sync`
```typescript
// Daily at 03:30. Bearer CRON_SECRET (fails closed). OPTIONAL ChurchSuite part: only when
// configured, and only for members verified BY ChurchSuite (verification_source='churchsuite') —
// staff-verified members are never touched. Removed from ChurchSuite → `pending`, which pauses
// any group left with < 2 adults. An outage changes nothing. Then d1_reconcile_all() re-checks
// every live group (always runs). A failed member read or re-check emails D1_OPS_ALERT_RECIPIENT
// (sendOpsAlert, lib/destinyOne/opsAlertEmail.server.ts; job and error only, no member data).
```

#### `GET /api/cron/destiny-one-purge`
```typescript
// Daily at 04:15. Bearer CRON_SECRET. d1_purge_expired(D1_MESSAGE_RETENTION_DAYS, default 365,
// floor 30) deletes messages, their attachment rows, erased members with no remaining messages,
// and closed reports / resolved events past the window; the route then removes the storage
// objects. A message under an open report is kept. ⚠️ 365 is a placeholder pending the
// safeguarding policy decision (scoping doc D6). A failed purge, or files it couldn't delete,
// emails D1_OPS_ALERT_RECIPIENT (sendOpsAlert).
```

#### `GET /api/cron/destiny-one-video-expiry`
```typescript
// Daily at 04:45. Bearer CRON_SECRET. d1_expire_videos() marks videos past their 28 days expired and
// returns their storage paths (skipping held videos and ones under an open report); the route then
// deletes the objects. The message and attachment row stay. A failed run, or files it couldn't
// delete, emails D1_OPS_ALERT_RECIPIENT (sendOpsAlert).
```

#### `GET /api/cron/destiny-one-scheduled-jobs`
```typescript
// Every minute. Bearer CRON_SECRET. Called by Supabase's pg_cron through pg_net
// (supabase/migrations/20261110_02_destiny_one_scheduled_jobs_cron.sql), not by Vercel, because the
// Hobby plan only allows daily crons. The cron reads CRON_SECRET from Supabase Vault ('d1_cron_secret',
// stored by hand once) so it is never in the migration. Claims what is due in d1_scheduled_jobs and
// runs each job's handler (lib/destinyOne/scheduledJobs.server.ts HANDLERS: kind -> function; empty
// until Scheduled announcements and Poll deadlines add theirs). A handler must be safe to repeat: use
// job.id as the idempotency key. Pure runner: lib/destinyOne/scheduledJobs.ts (runJobs, tested in
// tests/unit/destiny-one-scheduled-jobs.spec.ts; the SQL in tests/sql/destiny-one-scheduled-jobs.sql).
// A job that fails 3 times is given up on and emails D1_OPS_ALERT_RECIPIENT; an infrastructure error
// is logged only, since an email a minute during an outage would be worse than the outage.
```

#### Discover groups (1.3)
Shared constants and `meetingDayLabel` in `packages/shared` policy. `getGroup` adds `discover` (setup, incl.
`u18Suitable`) and `pendingJoinRequests` for managers, read on its own so an API ahead of the migration still
serves the group. **Safeguarding admin**: `POST /api/admin/destiny-one/safeguarding/groups/[id]/u18
{ suitable }` (Safeguarding Admin role only, audit-logged) and the All groups tab of `/admin/destiny-one/
safeguarding` shows the mark with a "Mark suitable for under-18s" button. Tests:
`tests/sql/destiny-one-discover.sql` (under-18 can't see, ask or be approved without the mark; removing the
mark withdraws their requests; limits; closed groups).

#### The Bible connection (1.1)
`lib/destinyOne/bible.server.ts` is the only code that talks to YouVersion (`https://api.youversion.com/v1`,
env **`YOUVERSION_APP_KEY`** in the `X-YVP-App-Key` header; `YOUVERSION_API_URL` overrides the base). The app
never does, so the key stays secret and YouVersion only ever learns which passage of which Bible.
`getPassage` (cache, then `GET /bibles/{id}/passages/{passageId}?format=text`; 404 means it doesn't exist),
`getVersion` (`GET /bibles/{id}`, for the abbreviation and copyright), `verseOfTheDay` (`GET
/verse-of-the-days/{dayOfYear}` in UK time, then the passage). Without the key everything answers
`unavailable`. **Verse cards**: `attachVerseCard` runs from `after()` like link previews, on send, on edit
(follows the new text) and on a scheduled send: the first reference in the body (the shared finder,
below) gets a card unless YouVersion says the passage doesn't exist; a reference it couldn't check keeps
its card. Broadcast `verse_card`. `lib/destinyOne/verseRef.ts` opens a stored card for `shape()`.
**References** (`packages/shared/src/destinyOne/bible.ts`, tested in `tests/unit/destiny-one-bible.spec.ts`):
`findReference(s)`, `passageLabel`, `isPassageId`, `bibleWebUrl`, `BIBLE_BOOKS` (66 books, USFM ids, chapter
counts). Careful about false alarms: abbreviations need a capital and chapter:verse, books that are also
names or words (Mark, Job, James, Numbers, Judges, Ruth) need chapter:verse, a bare chapter needs a capital,
no abbreviation is a common word, and chapters must exist. Cross-chapter ranges are cut to where they start
(the API can't return one). **Not yet**: the scope doc's verse on a prayer request. Scripture cards in
DestinyAI come from its YouVersion connector (see Connectors). **Setup**: register on the YouVersion Platform, accept the NIV UK licence, set
`YOUVERSION_APP_KEY` on Vercel, read the licence for caching (then set `D1_BIBLE_CACHE_HOURS`), and ask
YouVersion to mark the app live before release so the hourly limit goes up.

#### `GET /api/cron/destiny-one-prayer-summary`
```typescript
// Daily at 18:30 (vercel.json). Bearer CRON_SECRET. For each member who opted in
// (PATCH /me/settings { prayerSummary }, off by default) and had taps in the last 24 hours:
// one push, "5 people prayed for you today." No names, nothing from the request.
```

#### Prayer requests (1.2)
`D1PrayerContent` in `packages/shared` (`text`, `prayedCount`, `iPrayed`, `answeredAt`, `answerUpdate`); the
stored content holds only the sealed text, and `shape()` in `chat.server.ts` overlays the live state from
`d1_prayer_requests` / `d1_prayer_taps` (as it does poll tallies). `crypto.server.ts` seals and opens the
text with poll wording. `contentPreview` gives "Prayer request: ...", so chat lists, replies, reports and
push previews work unchanged. Prayer requests can't be forwarded (they were shared with one group) and
aren't offered in the DestinyAI chat. The safeguarding transcript and the D1 Admin app show them as text.
The scope doc's "optional verse" waits for the Bible connection. DPIA: the text can reveal health or
other special category data; it has the same sealing, reporting and retention as messages.

#### Scheduled messages and poll deadlines (1.2)
Two job kinds run by the every-minute cron above, handlers in `lib/destinyOne/scheduledSends.server.ts`
(`SCHEDULED_HANDLERS`):
- **`send_message`**: a leader's scheduled message. At send time it is checked as if typed then: still an
  active member, still in the group, group not paused (`canSchedule` in `packages/shared`), no posting
  restriction (the insert triggers). If it can't be sent the job is **cancelled, not retried**
  (`JobCancelled` -> `d1_cancel_job`) and the leader gets a push (`pushNotice`, with the reason and no
  message text). Sent through `d1_post_scheduled_message`, so at most once per job. Text, poll wording
  and the poll's question are sealed in the payload (`sealBody`), opened only for the leaders' list. An
  event card is snapshotted when it goes out, not when it was scheduled. `@DestinyAI` in a scheduled
  message does not trigger an answer.
- **`close_poll`**: a poll's deadline (`closePollAndAnnounce`). Closes it (`d1_close_poll`), then DestinyAI
  posts the result as a **reply to the poll** (the only way DestinyAI may post in a group), worded by the
  pure `lib/destinyOne/polls.ts` `pollResultText` ("Poll closed: Saturday 10am won with 8 votes (11 people
  voted)."; a tie names every winner; no votes says so). Optionally pinned (needs a poll author who can
  pin). The result is only posted if DestinyAI hasn't already replied, so a re-run doesn't repeat it; a
  paused group still closes the poll but can't take the result message.
Shared rules (`packages/shared/src/destinyOne/policy.ts`): `canSchedule` (leaders and group admins who can
post), `validateScheduleTime` (1 minute to 30 days), `validatePollDeadline` (after the poll goes out,
within 60 days), `MAX_SCHEDULED_PER_GROUP` 25. `lib/destinyOne/pollContent.ts` builds poll content for both
sending now and a scheduled send. Tests: `tests/sql/destiny-one-scheduled-sends.sql`,
`tests/unit/destiny-one-polls.spec.ts`, the scheduling block in `destiny-one-policy.spec.ts`.

#### Destiny One API (`/api/app/v1/one/*`)
The backend for the Expo app. Every route: `Authorization: Bearer <Supabase access token>` (no
cookies, so `middleware.ts` doesn't see these), resolved by `lib/destinyOne/auth.server.ts`, which
applies three gates — signed in → `active`, staff-verified member (`access_request_needed` / `not_verified` / `forbidden` otherwise, per `onboardingState`) →
current notices accepted (`consent_required`). Responses use the app envelope with
`Cache-Control: private, no-store`; errors are `{ error: { code, message } }` with a stable `code`
and a message the app can show. Writes call the `d1_*` SQL functions, whose own errors (e.g. "A group
needs at least 2 verified adults.") pass through as `rule_violation` (422). Typed client:
`createDestinyOneClient` in `@destiny/shared`.

**Supabase outages.** When a route fails generically (an unexpected error, or "Something went wrong"),
`oneRoute` asks `supabaseDown()` (`lib/destinyOne/http.ts`: Auth `/health` plus one tiny `d1_settings`
read, 2.5 s timeout, answer shared for 15 s per instance). If Supabase is down the response is the
`outage` code (503) with `OUTAGE_MESSAGE` ("Destiny One is having an outage right now. Check
status.destinytees.uk for updates.", `@destiny/shared`, alongside `D1_STATUS_URL`). `auth/code` checks
first and answers `outage` rather than "sent". In the app, `errorMessage`/`isOutage`
(`src/state/session.tsx`) and the session's `outage` flag drive the copy: the chat-list banner reads
"Destiny One is having an outage. Showing your last update." and opens the status page, `ErrorState`
adds "Check status", and sign-in uses `isAuthOutage` (`src/lib/auth.ts`) so a Supabase failure on a
code or password isn't reported as a wrong code/password or an offline phone. The maintenance switch
lives in Supabase too, so during an outage set `D1_MAINTENANCE_MESSAGE` in Vercel and redeploy.

| Route | Methods | Notes |
|---|---|---|
| `config` | GET | No sign-in, no token, and the only `/one` route the CDN may cache (`s-maxage=60`): `D1AppConfig` — `minBuild { ios, android }`, `forceUpdateMessage`, `maintenanceMessage` (env `D1_MAINTENANCE_MESSAGE` overrides it, for when Supabase is down), `storeUrl` (env `D1_IOS_STORE_URL`, default `itms-beta://` = TestFlight; `D1_ANDROID_STORE_URL`), `latestVersion` + `latestVersionNotes` (string[], the notes split by line, max 10), `signIn` (`churchSuite`, `emailFor` admins/everyone, `join` flow/link, `joinUrl`, `myChurchSuiteUrl`; the welcome screen is built from it). The app's forced-update gate (`appGate()` in `@destiny/shared`, `src/lib/appGate.ts`) and optional update prompt (`optionalUpdate()`, `src/lib/updatePrompt.ts`) |
| `auth/link` | POST | After every sign-in: accept an open invite for the email (`onboardMember`), return `D1Me` with `onboarding`. When email sign-in is admins-only, a password session (`amr` = password) for an account with no admin role is refused (`forbidden`) and the app drops it |
| `auth/code` | POST | No sign-in: `{ email }`. Sends the email sign-in code only if `d1_sign_in_status` says this email can get in (member, open invite, or requests open), from `after()`, and always answers `{ sent: true }`, so neither the reply nor its timing reveals who is a member. The code comes from the Supabase admin API (`generateLink`, which doesn't email) and is sent through Resend, so sign-in doesn't hit Supabase's per-IP limit for the server's address or its capped built-in sender. When email sign-in is admins-only (`D1_EMAIL_SIGN_IN`, default `admins` once Sign in with ChurchSuite is configured), codes go only to emails of auth users with an `admin_roles` role (`destinyAdminByEmail`). Rate-limited per IP and per (hashed) email. Replaced `auth/check` (2026-09-28), which said "no account" outright |
| `me/access-request` | POST | `{ name, dateOfBirth?, note? }` — ask to join; a Destiny One Admin approves |
| `auth/churchsuite/start` → `callback` → `exchange` | GET, GET, POST | Sign in with ChurchSuite (below) |
| `auth/join` | POST | No sign-in: `{ firstName, lastName, email, dateOfBirth }`, "New to Destiny Church?" for someone with no My ChurchSuite login. With `CHURCHSUITE_WELCOME_FLOW_ID` + `_STAGE_ID` set, finds the exact-email Address Book contact or creates one (name, email, DOB only), then adds it to that flow (`POST /addressbook/flow_trackings`, skipped if already in it); the stage's action in ChurchSuite sends the My ChurchSuite invite, which the API can't. Shared email or a Children-module match: nothing changes automatically. Work runs in `after()` and the answer is always the same. Without the flow: `{ mode: "link", url }` (the I'm New form, `D1_JOIN_URL`) |
| `me` | GET, PATCH, DELETE | PATCH `{ firstName, lastName }` changes my own name (5/min; at most 2 changes in any 30 days, else `rule_violation` with the date it reopens; Profile tab → Change name, `edit-name.tsx`, which shows a live preview of a message from you). `D1Me.nameChangesLeft` / `nextNameChangeAt` carry the allowance. DELETE = GDPR erasure (`{ "confirm": "DELETE" }`): erases the member and deletes the sign-in, except when the same auth user has an `admin_roles` row or is linked to `hr_staff`, where the Destiny One data is erased and detached but the website sign-in is kept (deleting it would cascade their admin roles away). `D1Me` includes `firstName`, `lastName`, `blocked` (people I've blocked), `avatarUrl` (a signed link) and `isStaff` (has Destiny One / Safeguarding / Super Admin access; used only to check an "Add admin account") |
| `me/avatar` | POST, DELETE | Profile picture (multipart `file`, 5 MB). Active members only; stored privately in `d1-avatars`. In the app, tapping your picture on Profile offers Choose photo / Remove picture |
| `me/email` → `me/email/confirm` | POST, POST | Change my own sign-in email (Profile → Email, `src/app/change-email.tsx`). `{ email }` emails a 6-digit code to the new address through Resend and returns a sealed `ticket` (`lib/destinyOne/emailChange.ts`: account + address + code hash, 15 minutes); `{ ticket, code }` then sets the auth email with the admin API (`email_confirm: true`) and emails a notice to the old address. "Already has an account" is only said after the code checks out, so it never reveals who has one. Doesn't use `auth.updateUser({ email })`: Supabase's project-wide "Change email" template is link-based (the portal uses it) and secure email change would also need a code from the old inbox. Active members only; rate-limited per account. The app refreshes its Supabase session afterwards Confirm is also capped at 10 tries an hour per account across all servers (`sharedRateLimit`), since the ticket holds no count of wrong codes. |
| `me/password` | GET, POST | Set or change my password (Profile → Password, `src/app/set-password.tsx`). `GET` returns `{ hasPassword }` (`d1_has_password`, service role only, migration `20260929_04`). `POST { password, current? }`: if the account already has a password, `current` is required and checked server-side against Supabase with a throwaway client; then the password is set with the admin API. Accounts with no password yet are gated on the phone instead (Face ID / passcode via `confirmDeviceOwner`, refusing devices with no lock). Supabase weak/leaked refusals come back as `invalid` with message `password_rejected:<reasons>`. Rate-limited per account Setting a FIRST password (no `current` to check) needs a sign-in within the last 15 minutes, read from the access token's `amr` claim (`signedInAt`), else `rule_violation`; every set or change emails the account a notice. |
| `members/[id]/block` | POST, DELETE | Block / unblock someone; returns `D1Me`. Hides their messages and notifications for me only; logged for safeguarding |
| `me/consents` | POST | Current versions only (`REQUIRED_CONSENTS`) |
| `me/export` | GET | GDPR access: profile (incl. access-request note, declared and staff-set 18th birthday, how and when verified, a link to the profile picture), consents, memberships, own messages (incl. deleted), files sent (24-hour links), reactions, blocks, own reports, feedback sent, event RSVPs |
| `me/push-tokens` | POST, DELETE | Expo tokens. DELETE `{ token?, everywhere? }`: signing out removes this phone's `token`; "Sign out on all devices" sends `everywhere: true` and all of that member's tokens go. Works for suspended members too |
| `me/push-tokens/release` | POST | No sign-in: `{ token, memberId }`. For a phone that signed out offline or was signed out from elsewhere and has no session left. Knowing the push token is the proof, and all it can do is stop that device's notifications for that member. Same answer whether or not it matched; 20 a minute per IP |
| `deletions` | GET | `?since=<ISO>`: `{ deleted: [{ id, groupId }], until, more }`, messages deleted in my groups since then (at most 31 days back, 500 a page). Ids only. How a phone that was offline finds out; `syncDeletions()` in the app. 30 a minute |
| `communities` | GET, POST | POST: any leader role. Each group's `lastMessage.preview` is the first line of its text; a poll or a shared event (no text) reads "Poll: …" / "Event: …" (`contentPreview` in `@destiny/shared`, filled in by `overview()` in `lib/destinyOne/chat.server.ts` with one extra query, no SQL change) |
| `communities/[id]` | GET | |
| `communities/[id]/members` | POST, DELETE | DELETE without `memberId` = leave |
| `communities/[id]/groups` | POST | Create a sub-group (any size; paused until ≥3 people, ≥2 adults) |
| `groups/[id]` | GET, PATCH | PATCH: rename/describe/archive (managers). A rename or new description sends `group_updated` on `d1-group:<id>` (`announceGroupUpdated`), so every member's chat list updates straight away |
| `groups/[id]/members` | POST, DELETE | Leaving never blocked |
| `groups/[id]/icon` | POST, DELETE | Group icon (multipart `file`, 5 MB). Any current member can change it, not just admins; not for Announcements or paused groups. Stored in `d1-avatars` as `d1_groups.icon_path`; `iconUrl` on group summaries is a signed link. Sends `group_updated` like a rename. The app asks people to avoid the church logo |
| `groups/[id]/messages` | GET, POST | Only messages since you joined; the newest page also carries `readMark` (how far everyone has read my messages, or null); POST takes an optional `clientId` (a UUID the app makes per message and repeats on a retry: the first message comes back with a 200 and nothing is announced again; until migration `20261215_01` is applied it just posts), `body`, an attachment, `prayer: { text }` (a prayer request, up to 500 characters, sent on its own), a `poll` draft (optionally with `closesAt`, when voting stops, and `pinResult`), or an `event` ref (the event is re-fetched and snapshotted server-side) and pushes a notification via `after()` (group name, "Sender: first line", or "Poll: …" / "Event: …"). A message in the DestinyAI chat, or with "@DestinyAI" in it, is then answered by DestinyAI (part 18) |
| `messages/[id]/vote` | POST | `{ optionIds }` — your full vote set on a poll (empty clears it). 60 a minute |
| `messages/[id]` | PATCH | `{ body }` — edit my own message's text (15 minutes, 10 times; `d1_edit_message`). Sealed with new search terms; `message_edited` goes to the group over the REST broadcast (it carries text). 20 a minute, no push |
| `bible/passage` | GET | `?id=JHN.3.16[&bible=113]`: a passage's words, reference, version name, abbreviation, copyright line and bible.com link, from the cache or YouVersion. `unavailable` when YouVersion is down or not set up; the app then says "Couldn't load this verse". 120 a minute |
| `bible/votd` | GET | YouVersion's verse of the day (their pick) in the church's Bible, with `date`. One YouVersion call a day for everyone |
| `bible/audio` | GET | `?id=PSA.23[&bible=]`: a chapter read aloud (the NIV when the church's version has no recording) |
| `bible/search` | GET | `?q=`: up to 6 verses about what was typed, with their words |
| `bible/suggest` | GET | `?q=`: suggested searches and themes while typing |
| `bible/videos` | GET | `[?page=]`: YouVersion's Bible videos (links expire, nothing stored) |
| `bible/versions` | GET | The English Bibles the app key may show |
| `youversion` | POST | `{action}`: sign-in (`start`, `exchange`, `refresh`), highlights and private notes (list, add, edit, delete) in the member's own YouVersion account. Tokens stay on the phone; nothing is stored here |
| `messages/[id]/verse` | DELETE | The sender takes the verse card off their own message |
| `discover` | GET | Discover groups for the caller (see `d1_can_discover`). Each carries their own waiting request id, or when a decline lets them ask again |
| `groups/[id]/join-request` | POST, DELETE | Ask to join `{ note? }` (sealed; the group's admins get a push naming the person, never the note) or take the request back |
| `groups/[id]/join-requests` | GET | Leaders: the waiting requests with names and opened notes |
| `join-requests/[id]` | POST | Leaders: `{ approve }`. Approving adds the person (and pushes "You're in"); a decline is not announced |
| `groups/[id]/discover` | PATCH | Leaders: `{ on, blurb?, meetingDay?, meetingArea? }`. Cannot make a group visible to under-18s |
| `groups/[id]/scheduled` | GET, POST | Scheduled messages (leaders, and admins of the group or Announcements; others get an empty list). POST `{ runAt, body?, attachmentId?, poll?, event?, mentions? }`: a minute to 30 days ahead, text, a photo, a poll or an event card (no voice notes or videos), 25 waiting per group. Nothing is sent now; `d1_scheduled_jobs` holds it with its text sealed. GET returns them opened, soonest first |
| `groups/[id]/scheduled/[jobId]` | PATCH, DELETE | Change the time, text or poll of one that hasn't gone out, or cancel it. "Already sent or removed" once it has |
| `groups/[id]/scheduled/[jobId]/send` | POST | Send now: makes it due and runs the due jobs at once. Checked as if typed now |
| `messages/[id]/pray` | POST, DELETE, GET | "I prayed" on a prayer request, take it back, or (GET) who prayed, for current members of its group. Taps notify nobody |
| `messages/[id]/answer` | POST | `{ update? }`: the author marks their request answered (once), with an optional sealed update. Broadcasts `prayer_answered` over the REST path (it carries the opened update) and pushes "Name: Prayer answered" to the group |
| `groups/[id]/prayers` | GET | The group's prayer requests as messages, newest first (since you joined, not deleted, not from people you blocked) |
| `messages/[id]/close-poll` | POST | Close a poll now: its author, or a leader or admin of the group (not while the group is paused). Voting stops, DestinyAI replies under it with the result, closing twice is fine |
| `messages/[id]/pin` | POST, DELETE | Pin or unpin (group managers; at most 3, a fourth unpins the oldest). 30 a minute |
| `messages/[id]/receipts` | GET | "Seen by": `{ read, notYet, hidden }` for the sender or a group manager, while their own read receipts are on (`d1_read_receipts`). 60 a minute |
| `messages/[id]/forward` | POST | `{ groupIds }` (1–5): a copy into other chats I can post in, marked Forwarded, file copied per group, re-sealed per group. Not polls. 20 a minute |
| `me/settings` | PATCH | `{ readReceipts? }` — account settings that change what others see. `D1Me.readReceipts` |
| `events` | GET | Upcoming ChurchSuite events for the Event picker, Church tab and Upcoming events. Each carries `endsAt`, `summary`, `imageUrl` and `rsvp { going, maybe, mine }` for its next occurrence (`lib/destinyOne/rsvp.server.ts`) |
| `events/rsvp` | PUT, GET | PUT `{ seriesKey, slug, startsAt, status: "going" \| "maybe" \| null }` answers the next occurrence (re-checked against ChurchSuite; a moved date is refused). GET `?seriesKey&startsAt` lists names, adult leaders only (`canSeeRsvpNames`); everyone else sees counts. 30 a minute |
| `church` | GET | The Church tab: `live`, `nextService`, the latest 12 sermons, `giveUrl` (the website's `/give`, opened in the phone's browser for App Store Guideline 3.2.2), `channelUrl`, `degraded`. Reuses the website's live status and YouTube feed |
| `checklists` | GET | Team checklists for the Church tab: `upcoming` (my ChurchSuite rota slots in the next 7 days that match a checklist, with first names and roles of who else is on; **null when the rota can't be read**, and the app shows the team list) and `teams` (every shown checklist with its task count). Rota read with its own `rotas.read` token, cached 10 minutes for everyone (`lib/destinyOne/checklists.server.ts`, matching in `lib/destinyOne/rota.ts`) |
| `checklists/[slug]` | GET, POST | GET `?date=` one checklist (`phases`, `counts`, `servingWith` first names from the rota). POST `{ serviceDate, done[], counts, wentWell?, notWell?, improvements?, servedWith[] }` sends it: saved to `d1_checklist_submissions`, then emailed to the team's `email_to` in `after()`. Every number in `counts` is required; dates within a week either side. 10 a minute |
| `library` | GET | Watch and listen: `videos` (latest 50, the same YouTube call as `/sermons`, so no extra quota) and `episodes` (latest 150 podcast episodes), paired by `lib/sermonPairing` and grouped into series worked out from the titles (`lib/destinyOne/library.ts`: only a name two or more sermons share). Either half can be empty |
| `serving` | GET | My serving: `dates` (my rota for six months, with or without a checklist, not ones I declined), `away` (my ChurchSuite unavailability) and `canSaveAway`. `null` parts mean ChurchSuite couldn't be read (`lib/destinyOne/serving.server.ts`) |
| `serving/away`, `serving/away/[id]` | POST, DELETE | Save a day or range away (`{ from, to, note? }`, up to 18 months ahead) as ChurchSuite rota unavailability, or remove one of mine. Saving returns `clashes`, the days I'm already on the rota: it never takes anyone off. Whole UK days, sent as UTC. Needs `rotas.write` |
| `connect-groups`, `connect-groups/[id]` | GET | ChurchSuite small groups from its public feed, with `mine` (`active`, `pending` or null). One group adds leaders' first names, and its address **only for people in it** (`lib/destinyOne/connectGroups.server.ts`) |
| `connect-groups/[id]/join` | POST, DELETE | Ask to join (a `pending` member in ChurchSuite until the leader accepts), or take back my own pending request. Adults only, and only groups with sign-up on that aren't full |
| `connect-groups/[id]/chat` | POST | Join the chat linked to a Connect Group I'm an active member of. Returns `{ groupId }`; the chat's admins get a notification. `connect-groups/[id]` carries `chat` (`in`, `join` or `ask`) for people in the group |
| `ministries` | GET | The ministries a chat can be linked to. Creating a group and `PATCH groups/[id]` take `link`: `{ kind: "ministry", id }`, `{ kind: "connect", id }` or null to unlink (`lib/destinyOne/groupLinks.server.ts`) |
| `events/tickets?slug=` | GET | An event's tickets on sale (pence, how many left) and whether I'm signed up. Hidden and closed tickets are left out |
| `church-info` | GET | Ministries, team, Sunday times, courses (with the next date's ChurchSuite sign-up from `alpha_events`) and `forms`, the ChurchSuite form each button opens (`D1_FORMS` in `packages/shared`). All from the website's own sources |
| `requests` | POST | Messages with no ChurchSuite form: contact the office, or interest in a course with no date open (`{ kind: "contact" \| "course", about?, message? }`). Emailed to `D1_REQUESTS_EMAIL` or the church office. Nothing is stored; an email that doesn't go is an error to the sender |
| `service-plans/[id]` | GET | A service's running order from ChurchSuite Planning (`D1ServicePlan`): items with time, length, first names, comment, team notes (`mine` when the note category matches my rota role, rota or ministry) and song key, tempo and Spotify link. **Only for people on the rota that day**; anyone else, drafts and unknown ids get the same not found. This week only. `checklists` lists mine as `plans`. Own `planning.read` token, cached 5 minutes (`lib/destinyOne/servicePlans.server.ts`, mapping in `lib/destinyOne/servicePlan.ts`). Lyrics, chord charts and surnames are never sent |
| `songs` | GET | The songs from the last service in the past week, for everyone, once it's over (2 hours after its start): name, artist, Spotify link. Empty when Planning can't be read |
| `assistant/follow-ups` | GET | Up to 3 questions to ask next in my DestinyAI chat, from its last few messages (`{ questions }`). Empty after a safeguarding reply, or when nothing fits |
| `assistant` | GET | My one-to-one chat with DestinyAI as a `D1GroupSummary`, made on first use (`d1_assistant_group`). Send to it through `groups/[id]/messages` like any chat; DestinyAI answers every message (see part 18). The app opens it from the round button by the tab bar and from Ask in Search |
| `groups/[id]/invites` | POST | Leaders: `{ email, name, adult, note? }` — invite someone new; they become an access request for staff to approve, then join the group |
| `search/messages` | GET | `?q=` — search of your messages: groups you are in, since you joined, never deleted, never from people you've blocked; newest 30. Each word matches as a prefix, on the blind index (text is encrypted at rest, see "Message encryption"). `&groupId=` searches one group (search opened from a chat): same rules; not found if you aren't in it, nothing for an archived group |
| `groups/[id]/read`, `/mute`, `/archive`, `/lock`, `/attachments` | POST | Read marker (also tells senders whose messages everyone has now read: `d1_mark_read`), mute, archive/unarchive for the caller only (`{ archived }`), lock/unlock for the caller only (`{ locked }`; `D1GroupSummary.locked`), signed upload URL |
| `groups/[id]/attachments?ids=` | GET | Fresh signed links (1 hour) for cached attachments whose links expired: only files in this group, sent since you joined, not deleted, not from someone you've blocked. Up to 60 ids |
| `groups/[id]/media?before=&limit=` | GET | Group info → Photos and files: messages that carry a photo or file, paged like `messages` (60 a page, up to 100). Same visibility as the chat (since you joined, not deleted, not blocked senders), with fresh signed links |
| `groups/[id]/typing` | POST | "I'm typing": broadcasts `typing { groupId, memberId, name }` on the group topic over the REST broadcast (nothing stored). Only if you can post there. The app calls it at most every 4 s while the box has text; each one shows you as typing for 6 s. 30 a minute |
| `messages/[id]` | DELETE | Soft delete (content kept for review) |
| `messages/[id]/report`, `/reactions` | POST (+DELETE) | Report → safeguarding bell, and an email to every Safeguarding Admin (`lib/destinyOne/safeguardingEmail.server.ts`; no message content, names or group in it) |
| `directory` | GET | Leaders only; names + adult flag, never contact details |
| `feedback` | POST | `{ kind: "problem" \| "idea", body, appVersion?, platform?, osVersion?, device?, errorId? }` — Profile → Send feedback. Saved to `d1_feedback` for Destiny One Admins (bell, no text in it). Skips the consent gate, like reporting. 5 a minute |

**Sign in with ChurchSuite** (OpenID Connect, since Aug 2026 for every My ChurchSuite member,
children included). One ChurchSuite OAuth App (Account > OAuth Apps) serves both this and the server's
API access; setup in `docs/churchsuite-setup.md`. `start` asks for `openid profile email`
(`CHURCHSUITE_SIGNIN_SCOPES`), takes the app's redirect (`destinyone://…` only; `exp://` in development)
and the **app's** PKCE challenge, and keeps our own PKCE verifier + state in a sealed HttpOnly cookie
(`DESTINY_ONE_SECRET`, AES-256-GCM). `callback` exchanges the code (HTTP Basic client auth, the only
secret method ChurchSuite's token endpoint supports), reads `contact_id` / `child_id` / `user_id` from
`/oauth2/userinfo`, picks the Supabase account (`lib/destinyOne/churchsuiteSignIn.server.ts`), links
it, mints a magic-link token hash — and redirects with a sealed 2-minute code, **not** the token. The
app redeems that at `exchange` with its verifier, then `verifyOtp({ token_hash })`. An app that
hijacks the `destinyone://` scheme on Android gets a code it can't use.

Which account (`accountEmailFor`), by ChurchSuite record id, never by email alone, because families
share an email across a parent's contact and children's records: (1) the member already linked to
that contact/child; (2) else, if the email on the record exactly matches this one active person and
nobody else in ChurchSuite, the account for that email (so people who signed in by email keep their
chats); (3) else an account of its own under a placeholder address
`cs-contact-123@members.destinytees.uk` (`CHURCHSUITE_LOGIN_EMAIL_DOMAIN`) that only ever signs in
through ChurchSuite. `onboardMember` then records the link (even while pending) and, per
`CHURCHSUITE_AUTO_APPROVE` (`all` default, `adults`, `none`), makes the member active from an active
ChurchSuite record.

`callback` refuses (`error=use_email_sign_in`) when the account holds more than a membership — an
`admin_roles` row or an `hr_staff` link — unless its member record is already linked to the **same**
ChurchSuite record, and always when the member is linked to a *different* one. ChurchSuite admins can
edit emails, so a matching email alone would let one sign in as a website admin (security audit
2026-10-09).

#### Destiny One admin API (`/api/admin/destiny-one/*`)
Two roles, split by path in `lib/adminRoles.ts` ROUTE_RULES (the safeguarding rule is listed first
so the broader one can't swallow it) and re-checked in every route by `requireDestinyOneAdmin` /
`requireSafeguardingAdmin` (`lib/destinyOne/admin.server.ts`). Every mutation calls `recordAudit`
(section `destiny_one` or `safeguarding`).

**Bearer tokens (D1 Admin desktop app).** This area, and the few others in
[`lib/desktopApi.ts`](#libdesktopapits--libadmincallerserverts), also accept a Supabase access token as
`Authorization: Bearer …` when there's no cookie session: `middleware.ts` resolves the user from it and
then runs the same two-factor check, role check and audit actor headers as for a cookie, and
`requireRole` in `admin.server.ts` finds the caller the same way through `adminCaller()`. Response shapes are typed in `@destiny/shared` (`destinyOne/adminTypes.ts`, re-exported by
`lib/destinyOne/adminTypes.ts`) and the desktop app calls them through `createDestinyOneAdminClient`
(`destinyOne/adminClient.ts`).

- `GET whoami` — open to any signed-in user (OPEN_PATHS): `{ destinyOneAdmin, safeguardingAdmin,
  transcriptReader, superAdmin, roles }` for the caller (`roles` is every access level they hold), so the desktop app knows which sections to show.

**Destiny One Admin (`destiny_one_admin`) — runs the app, never sees message content:**
- `GET overview` — counts for the landing page.
- `GET members?status=`, `GET/PATCH/DELETE members/[id]` — name, age decision (`age: { adult,
  dateOfBirth? }` → `adultOnForDecision`), leader roles, suspend/reinstate, GDPR erasure
  (keeps the sign-in of a website admin or staff member, as the member's own delete does:
  `hasWebsiteAccess()`), and the ChurchSuite link. **Changing that link is Super Admin only** and is
  audited with the old and new ids: "Sign in with ChurchSuite" opens whichever account a record is
  linked to, so whoever can move a link can sign in as someone else.
- `POST members/[id]/approve` (`{ adult, dateOfBirth?, displayName?, communityIds? }`),
  `POST members/[id]/decline` (suspends, so they don't re-queue).
- `GET/POST invites` (one or up to 100; per-invite errors returned), `PATCH invites/[id]` (resend
  restarts expiry / revoke). Invite email: `lib/destinyOne/inviteEmail.server.ts` — the invitee's
  name only, no community names.
- `GET/POST communities`, `GET/PATCH communities/[id]`, `POST/PATCH/DELETE communities/[id]/members`,
  `POST communities/[id]/groups`, `GET/PATCH groups/[id]` (archive/restore), `POST/PATCH/DELETE
  groups/[id]/members` — all through the `d1_admin_*` SQL functions, so the rules hold.
- `GET/PATCH settings` — access requests on/off, invite expiry; retention shown read-only.
- `GET feedback`, `PATCH feedback/[id]` (`{ status: "new" | "done" }`) — app feedback. This is the
  one place these routes read something members wrote, and it's what they chose to send to staff.
- `GET/POST checklists`, `PATCH checklists/[slug]`, `PATCH checklists/teams/[slug]` (`{ name, emailTo[] }`),
  `GET checklists/sent?checklist=` — team checklists: edit tasks, parts, numbers, rota names and
  shown/hidden (never deleted), who each team's sent checklists are emailed to, and the last 300 sent.
- `GET churchsuite?q=` — OPTIONAL lookup on the approval screen; 404 when ChurchSuite isn't configured.
- `GET churchsuite/status` — "Check connection" on App settings: gets a token, reads one contact, checks the welcome flow exists, and returns the granted scopes, sign-in policy and the redirect URL to paste into the ChurchSuite OAuth App. Never returns a secret.

**Safeguarding Admin (`safeguarding_admin`) — `/api/admin/destiny-one/safeguarding/*`, the only
place message content can be read:**
- `GET events?open=1`, `PATCH events/[id]` — the pause/report queue; mark handled.
- `GET reports?status=`, `PATCH reports/[id]` — triage reports (resolution text redacted in the audit log).
- `GET groups` — every group with counts, to pick one to review or pause.
- `GET groups/[id]/transcript?reason=…&from=…&to=…` — **needs the Safeguarding Admin role itself;
  super admin alone isn't enough** (`requireTranscriptReader`, decided 2026-09-28). Full history incl. deleted messages and
  membership history. **Requires a reason** and defaults to the last 30 days; every read is written
  to the audit log (`action: "view"`, section `safeguarding`) with who, which group, window and reason.
- `POST groups/[id]/freeze` — manual pause / lift (a manual pause isn't lifted by the automatic rule).
- `POST messages/[id]/remove` `{ reason }` — take a (reported) message down for everyone via
  `d1_admin_delete_message`; content kept for review; audited.
- `POST members/[id]/suspend` `{ suspended, reason }` — suspend a sender (groups that drop below the
  rules pause as usual) or reinstate someone who is suspended (never a way round the approval queue);
  audited. Lets the safeguarding team act without the Destiny One Admin role.
- `GET events?kind=block` — the log of members blocking / unblocking each other (the "Blocks" tab).
- `POST/DELETE members/[id]/restrict` `{ days: 1 | 7 | 30, reason }` — timed posting restriction (can
  read, can't post or react, lifts itself) or lift it early; audited. `GET members` rows carry
  `postingRestrictedUntil`.
- `POST reports/[id]/escalate` — escalate to the Designated Safeguarding Lead: sets `escalated_at`, moves
  an open report to `reviewing`, and emails every Safeguarding Admin
  (`emailSafeguardingAboutEscalation`, content-free like the report alert). A second call is a no-op.
- `GET audit?before=` — the Destiny One slice of the audit log (sections `destiny_one` and
  `safeguarding`, summary and who/when only), 50 a page. The full log stays Super Admin only.

> There is no `/api/webhooks/vercel` or GitHub webhook route, and no `youtube-sync`
> cron/cache job — `app/api/webhooks/` currently only contains `stripe/` (see Shop
> API below). YouTube data is fetched live on each request, not synced to a cache table.

#### Staff Portal API (`/api/portal/*`)

```typescript
// The staff self-service side of HR — a SEPARATE auth boundary from /admin.
// middleware.ts guards /api/portal (matcher covers it), but "signed in" is not
// enough: the caller must have a linked hr_staff row (lib/staffPortalAuth.ts,
// isLinkedToStaff / readPortalUser). Every handler re-derives identity via
// readPortalUser() — never trusting request state from middleware — and scopes
// every query to the returned staff.id, never to anything the client supplies.

GET  /api/portal/me            // the caller's own hr_staff profile
PATCH /api/portal/me           // change own email — auth.updateUser() on the caller's own session (Supabase sends a confirmation email); hr_staff.email is updated immediately alongside it
POST /api/portal/me/password   // change own password — re-authenticates with currentPassword (signInWithPassword) before auth.updateUser(), so a wrong current password rejects the change
POST /api/portal/me/avatar     // upload a profile picture to the `staff-avatars` bucket, replaces hr_staff.avatar_url
DELETE /api/portal/me/avatar   // remove the current profile picture
GET  /api/portal/leave         // own leave requests (newest first)
POST /api/portal/leave         // file own leave — staff_id + status forced server-side, never from the body
DELETE /api/portal/leave/[id]  // withdraw own request, pending only; 404 (not 403) on a mismatch, so IDs can't be probed
GET  /api/portal/documents     // own documents + org-wide ones (staff_id IS NULL)
GET  /api/portal/documents/[id] // 60s signed download URL from the hr-documents bucket; 404 on a foreign doc
GET  /api/portal/reviews       // own hr_reviews — id/review_date/type/reviewer/next_review_date only, never `summary`
GET  /api/portal/checklists    // own hr_checklist_items where kind = 'onboarding' (offboarding is HR/manager-only)
PATCH /api/portal/checklists/[id] // toggle is_done on one of your own onboarding items; 404 on a mismatch
GET  /api/portal/team          // directory of non-"left" hr_staff — name, role, department, email, avatar; never phone or notes
```

A leave request/decision here (and from `/admin/hr`) triggers a notification
email via `lib/hrEmail.ts`.

#### `GET /api/health` — public health summary (read by the status page)

Always 200 while the site runs; the body is `{ database: "ok" | "slow" | "down", smartSearch: "ok" | "off" | "unknown", checkedAt }`.
The database check is a head-only count on `service_status` with a 5 s timeout (over 2 s = `slow`).
Smart Search is reported `unknown` when the database is down, because `getSmartSearchStatus()` fails open.
`Cache-Control: no-store`, not behind middleware, nothing about people or config. Consumer: `apps/status`.

#### `GET /api/health/smart-search` — self-healing health check (cron)

```typescript
// Keeps Smart Search from showing a broken chat when the AI model is unreachable.
// Run hourly by .github/workflows/smart-search-health.yml (Vercel Hobby only
// allows daily crons; needs the CRON_SECRET repository secret). Auth is the same
// refuseCron() guard as /api/cron/* (lib/cronAuth.ts): Authorization: Bearer
// <CRON_SECRET> only, 503 when the secret is unset. It no longer accepts
// ?secret= or runs open without a secret. maxDuration = 30.
//
//   1. Reads service_status via getSmartSearchStatus(). While healthy it only
//      actually pings once next_check_at is due (daily), so an hourly cron can
//      retry fast while DOWN but stays cheap while UP ({ skipped: true } otherwise).
//   2. Live-pings the model by the same route as real requests (SMART_SEARCH_MODEL, max_tokens 1, 15s timeout, no retry).
//   3. On success  → enabled = true, next check in 24h, failures reset to 0.
//      On failure   → enabled = false, next check in 1h, failures++, reason stored.
//   4. Emails an alert (lib/smartSearchAlertEmail.ts, via Resend) ONLY on a state
//      change — healthy→down or down→recovered — so the inbox never gets hourly spam.
//
// app/layout.tsx reads isSmartSearchEnabled() to decide whether to mount
// FloatingSmartSearch, so a disabled service simply hides the feature site-wide.
```

#### Training API

```typescript
// PUBLIC (outside the middleware matcher)
POST /api/training/unlock
//   Body: { subgroupId, password }. Verifies a sub-group password against the
//   hashed password_hash (server-side only; the hash is never sent to clients).
//   On success sets a scoped cookie so the gated sub-group's posts render.
//   Guesses are capped per IP by lib/rateLimit.ts (30 a minute, then its
//   escalating cooldown), keyed `training-unlock:<ip>`.

POST /api/training/posts/[id]/timer
//   Enforces a training post's min_read_seconds "minimum read time" before the
//   member can mark it complete. Stateless — no DB writes; state rides an
//   HMAC-signed, base64url token so it survives across serverless instances.
//     action: "start"  → returns { token } signed over { postId, startedAt }.
//     action: "verify" → re-checks the token (timingSafeEqual) and postId, then
//                        compares elapsed time to minReadSeconds. Returns
//                        { success:true } once met, else 403 with { remaining }.
//   HMAC key precedence: TRAINING_TIMER_SECRET → HMAC of SUPABASE_SERVICE_ROLE_KEY
//   (never used raw) → a per-boot random key (last resort, instance-local).
//   Driven by components/training/CompleteButton.tsx on the training post page.
```

#### Shop API

```typescript
// PUBLIC (outside the middleware matcher)
POST /api/store/checkout
//   Body: { items: [{ variantId, quantity }], customer: { name, email, phone?, notes? } }
//   Recomputes every price + stock from the DB (client prices never trusted),
//   creates a pending order + items, creates a Stripe PaymentIntent, returns
//   { clientSecret, orderNumber }. Rate-limited per IP.

POST /api/webhooks/stripe
//   Stripe signature-verified (STRIPE_WEBHOOK_SECRET), runtime = nodejs, raw body.
//   payment_intent.succeeded → order 'paid', decrement variant stock, Resend
//   confirmation emails (customer + church). Idempotent. payment_failed → 'cancelled'.

POST /api/store/checkout/bypass
//   TEST ONLY. 404 unless server env SHOP_TEST_BYPASS=1. Creates a real order and
//   finalises it WITHOUT Stripe (paid, stock decremented, emails) so the full flow
//   can be demoed without a payment. Restricted server-side to
//   @squaremediagroup.org / @destinytees.uk emails. When NEXT_PUBLIC_SHOP_TEST_BYPASS=1
//   and the customer enters a @destinytees.uk email, pressing "Continue to payment" on
//   the checkout page shows a popup asking whether to "Complete test order" (skips
//   Stripe) or "Continue to payment" (real payment) — there's no standing test button
//   visible to regular customers. Never set either flag in production — and since
//   the 2026-10-09 security audit (which found it set there) the route 404s and the
//   popup is hidden whenever VERCEL_ENV is "production", whatever the flags say.
//   The email is typed, not verified, so the domain check alone protects nothing.

// Shared order logic (pricing recompute, order creation, paid-finalisation) lives
// in lib/checkout.server.ts and is used by checkout, the webhook, and the bypass.

POST /api/store/checkout/confirm
//   Body: { ticket, code }. Completes a free-only order once the customer types
//   the 6-digit code emailed to them (see "free item" under Database Schema).
//   30 a minute per connection and 5 an hour per ticket, both shared across
//   server instances.

// ADMIN (gated by middleware, site_editor role)
GET|POST            /api/admin/store/products
GET|PUT|DELETE      /api/admin/store/products/[id]        // PUT reconciles variants
POST|DELETE         /api/admin/store/products/[id]/images // sharp → WebP → product-images bucket
GET                 /api/admin/store/orders
GET|PATCH           /api/admin/store/orders/[id]          // PATCH updates fulfilment status
GET|POST            /api/admin/shop-hero                  // list / create hero slides
PATCH|DELETE        /api/admin/shop-hero/[id]             // update (content/active/sort_order) / delete
POST                /api/admin/shop-hero/upload           // sharp → WebP → shop-hero-images bucket
```

---

## Content Blocks

Admin-authored, configurable components that staff drop into a page from the
**Blocks** sidebar in the editor — FAQ accordions, callouts, quotes, card grids,
image galleries and button rows. The point is that a new FAQ or a new set of
cards no longer needs a developer and a deploy.

### Why it is built this way

A JSONB page builder (`builder_pages.document`, `studio_components`) was built
here previously and removed in
`supabase/migrations/20260711_06_remove_page_builder.sql`. This deliberately
does **not** rebuild that.

Content stays exactly what it always was: **a single HTML string** in
`posts.body` (and `jobs.description`, `training_posts.body`,
`products.description`). There is no migration, no new table, and no second
representation of a page that can drift out of sync with the first. A block is
just a marker inside that string.

### Wire format

A block serialises into the stored HTML as one **empty, top-level** div:

```html
<div data-block="faq" data-block-version="1" data-props="{&quot;heading&quot;:&quot;FAQs&quot;,…}"></div>
```

All of the block's settings are JSON in `data-props`. `components/content/
RichContent.tsx` splits the stored HTML on these markers and renders the real
component in their place.

That split is done with a regex rather than an HTML parser, which is only safe
because of **two invariants**. Both are enforced, not assumed:

1. **The attribute value never contains `"`, `<` or `>`.** The browser's DOM
   serialiser escapes `&`, `"` and U+00A0 in attribute values — but *not* `<`
   and `>`. So `encodeProps` escapes those itself (plus U+2028/9), with a
   dev-mode invariant throw. The value provably matches `/^[^"<>]*$/`.
2. **A block can never nest.** Blocks belong to the ProseMirror group `dcblock`,
   and `Document` is extended to `content: "(block | dcblock)+"`. Since
   `blockquote` and `listItem` declare `content: "block+"`, a block inside one
   is structurally impossible — so a block div is always a self-contained
   top-level token and can never split surrounding markup into unbalanced
   halves.

`tests/unit/blocks-serialize.spec.ts` and `blocks-wire-format.spec.ts` guard
both, and `RichContent` warns in development if the format ever drifts.

### Why not `html-react-parser`

Five live routes render stored HTML. A parser would re-parse and *re-serialise*
all of that existing content as React elements — `class`→`className`, style
strings to objects, boolean attributes, whitespace — and every one of those is
a chance to change output on pages nobody intended to touch. The split approach
passes block-free content through the identical code path it used before, so
adopting it everywhere was a provable no-op. It also avoids shipping ~15–20KB
of parser to every public page.

### The three layers

```
components/blocks/          SHARED — no "use client"
components/content/         RichContent — the public renderer
components/admin/blocks/    "use client" — TipTap nodes, sidebar, inspector
```

**Block components carry no `"use client"` directive.** That makes them RSC
"shared" components: they server-render on the public page with **zero client
JS**, and the identical module renders inside the editor's React node view.
That is what makes the editor genuinely WYSIWYG rather than a placeholder
preview — and it is why no block may import `AnimateIn`, `motion`, `next/image`
or anything else client-only.

### Adding a block

1. Create `components/blocks/<name>/{def.ts,<Name>Block.tsx}`
2. Import the def in `components/blocks/registry.ts` and add it to `BLOCK_LIST`

That is the whole checklist. One `BlockDefinition` drives the sidebar tile, the
settings form, the TipTap node and the public renderer. **If adding a block ever
requires touching the sidebar, the inspector, the TipTap plumbing or
RichContent, the abstraction has leaked — fix that rather than special-casing.**

Things that will bite you:

- **Every schema key must have `.default()`.** Props are parsed as
  `{ ...defaults, ...stored }`, which is what lets content authored before a
  field existed keep working. Without the default, `safeParse` fails and the
  block silently resets to defaults, losing the author's content.
- **A `<select>` always yields a string.** A schema expecting `z.literal(2)`
  will fail to parse and reset the block. Model numeric choices as string enums
  (`z.enum(["2","3"])`).
- **Never rename a `name`.** It is the wire format, written into every page
  using the block.
- **Anything used as `href` or `src` must go through `safeUrl`.** React escapes
  props it renders as children but not values placed in those attributes.
- **Blocks render in four different column widths** (posts, training, jobs,
  shop). Size with `@container` queries and `cqi` units, never viewport
  breakpoints. `[data-dc-block]` carries `container-type: inline-size`.
- Block widths are `column` or `wide` only. There is deliberately no full-bleed:
  at ≥1600px `app/[slug]/page.tsx` places the article in an off-centre grid
  track beside the promo rails, so the usual `margin-inline: calc(50% - 50vw)`
  trick would be wrong there.

### Key files

| File | Role |
|---|---|
| `components/blocks/types.ts` | `BlockDefinition`, `FieldSchema` |
| `components/blocks/serialize.ts` | `encodeProps` / `decodeProps` / `unescapeAttr` / `BLOCK_RE` |
| `components/blocks/tokens.ts` | Shared design vocabulary — card shell, eyebrow, heading scale, tones, buttons, `safeUrl` |
| `components/blocks/registry.ts` | `BLOCK_LIST` — the single source of truth |
| `components/content/RichContent.tsx` | Public renderer + merged JSON-LD |
| `components/admin/blocks/createBlockNode.tsx` | Generic TipTap node factory |
| `components/admin/blocks/UnknownBlockNode.tsx` | Data-preserving fallback |
| `components/admin/blocks/BlockNodeView.tsx` | Editor chrome, drag grip, click shield |
| `components/admin/blocks/BlockPalette.tsx` | The block inserter — sidebar on desktop, searchable grid in the sheet |
| `components/admin/blocks/BlockInspector.tsx` | Schema-driven settings panel |
| `components/admin/blocks/BlockOutline.tsx` | Jump list of every block in the document |
| `components/admin/blocks/blockCommands.ts` | Move / duplicate / delete / add-paragraph, by position |
| `components/admin/blocks/BlockTools.tsx` | Sheets + the mobile selected-block toolbar; routes the inserter to the desktop drawer or the phone sheet by `useIsDesktop()` |
| `components/admin/blocks/BlockDrawer.tsx` | Desktop right-hand drawer wrapping the drag-and-drop `BlockPalette` (`layout="sidebar"`) for the scrolling product/job/training editors — stays open across inserts; mobile keeps the bottom sheet |
| `components/admin/Sheet.tsx` | The admin bottom sheet (grabber, detents, drag-to-dismiss) |
| `app/dev/blocks` | Development-only gallery; 404s in production |

### Mobile is a different interaction, not a narrower one

Desktop edits a block by hovering it, reading the chrome bar that appears and
clicking a 24px control. None of those three steps exist on a touch screen, so
below `lg` the blocks UI is replaced rather than reflowed — the same model every
touch editor converged on:

- **Tap a block to select it**, and a toolbar docks to the bottom of the screen
  with that block's actions at 44px: move up, move down, its name, Settings, and
  a "more" action sheet holding duplicate / add-paragraph / delete. The
  hover-revealed chrome bar in `BlockNodeView` is `hidden lg:flex`; what mobile
  keeps is a standing label chip above each block, because with no hover there
  is otherwise nothing saying a block is one tappable object.
- **Settings open at the `half` detent**, so the block stays on screen above the
  sheet and visibly updates as you type. That live feedback is most of what
  makes the settings legible on a small screen.
- **With nothing selected**, the settings sheet lists the blocks in the page
  (`BlockOutline`) instead of saying "click a block" — the canvas is behind the
  sheet, so that was advice a thumb could not follow.
- **The inserter is a searchable two-column grid** in the sheet, and its copy
  does not mention dragging, which touch cannot do. On desktop, the scrolling
  product/job/training editors instead open the inserter as a right-hand
  drawer (`BlockDrawer`) that reuses the drag-and-drop `BlockPalette` sidebar
  and stays open across inserts, so several blocks can be dragged in a row —
  the full-page post editor already keeps that palette as a permanent sidebar.
- **Every inspector input is 16px on touch** (`fieldInputClass`). Below that,
  iOS Safari zooms the page on focus and does not zoom back out, which put the
  block being edited off-screen on the first tap of the first field.
- Repeater rows keep move up/down in the header and moved duplicate/remove into
  the open row as labelled buttons — four 24px icon buttons in a row put
  "remove" a thumb-width from "duplicate".
- `RichTextEditor`'s formatting toolbar is one horizontally scrolling row below
  `lg`. Wrapped, its nineteen controls took six rows — about a third of a phone
  screen — above an editor with no room left.

`components/admin/Sheet.tsx` is the shared surface underneath all of it: grabber,
drag down to dismiss (full → half → closed) and up to expand, `auto`/`half`/`full`
detents, safe-area inset, body-scroll lock, and it lifts above the keyboard via
`useKeyboardInset`. Escape is handled in the **capture** phase: these sheets open
on top of admin modals that close on Escape too, and the modal's document
listener is registered first, so nothing in the bubble phase can stop it.

It portals to `document.body` at `z-[110]` (the toolbar at `z-[105]`). Portalled
because the admin modal backdrops use `backdrop-filter`, which makes them a
containing block for `fixed` descendants — the toolbar would anchor to the modal
instead of the screen. The z-indexes sit above the admin modals (`z-50`) and the
dev sandbox (`z-[100]`), and below `DialogProvider` (`z-[200]`) so the editor's
link prompt still opens over a sheet rather than underneath one.

### Embeds go through the cookie-consent gate

`MediaEmbed` and `ChurchSuiteEmbed` hold third-party iframes behind a consent
placeholder until the visitor opts in to media cookies (`consent.media`). The
Video and ChurchSuite form blocks wrap those components rather than emitting
their own `<iframe>`, so admin-authored embeds behave like the rest of the site.

The old toolbar buttons did not: they wrote a bare `<iframe>` into the stored
HTML, which loads YouTube or ChurchSuite — and their cookies — before the
visitor has agreed to anything. **Content authored with those buttons still
renders that way**; this only changes what new content does. Worth a pass over
existing posts if that matters.

Two consequences:

- These two blocks are the only ones that ship client JavaScript, because the
  consent hook needs it. Everything else stays a shared component and renders
  with zero JS.
- The Custom embed block *can't* be gated — we have no idea what's in it. It
  sits in the sidebar's Advanced group precisely so it's the last thing reached
  for, and its help text points at the other two.

### Non-obvious things that will waste your time

- **`UnknownBlockNode` is not optional.** ProseMirror drops elements its schema
  doesn't recognise. If a block is removed from the registry, or a deploy is
  rolled back, opening an affected page would quietly discard the block and the
  author's next save would write that loss to the database permanently. This
  node round-trips the marker verbatim (it does **not** re-encode `data-props`,
  since there's no schema to re-encode against) and shows a placeholder.
- **The drag grip must not be a `<button>`.** TipTap's `NodeView.stopEvent`
  returns early for `INPUT/BUTTON/SELECT/TEXTAREA` targets *before* the
  bookkeeping that records a drag started from `[data-drag-handle]`. A
  `<button data-drag-handle>` is silently undraggable. It is a
  `<span role="button">`. The other chrome buttons *are* real buttons, because
  that same early return is what they want.
- **Never pass a custom `stopEvent` to `ReactNodeViewRenderer`** — it
  short-circuits the whole default, including that drag bookkeeping.
- **`renderHTML` is hand-written, not `mergeAttributes`.** That pins attribute
  order so `BLOCK_RE` cannot drift. "Tidying" it back would make every block
  silently vanish from every public page.
- **Do not add `value` to the `[editor]` effect in `RichTextEditor.tsx`.** The
  parent re-renders with a new `value` on every keystroke, so a `value` dep is
  an infinite loop — and even a guarded version calls `setContent`, which
  rebuilds the document, destroys every node view, drops the selection and wipes
  undo history mid-edit.
- **Blocks are never in the rich-text toolbar.** That toolbar formats the
  current text selection; blocks are page structure. On desktop the post editor
  gives them a persistent sidebar and the modal editors get `BlockTools` sheets;
  on mobile they are sheets plus a docked toolbar for the selected block. All
  three are outside the formatting strip.
- The inspector debounces writes ~200ms and derives its draft during render
  rather than syncing via an effect, so a typed word is one undo step and an
  external Cmd+Z is reflected.

### Testing

`npm run test:unit` (or `npx playwright test --project=unit`) runs the unit specs
in plain Node — no browser, no dev server, no second test runner. They cover the
block wire format against an adversarial corpus (script tags, quotes, HTML
entities, U+2028/9, angle brackets, 200-item arrays), block registry integrity
(every field name exists in `defaults`; every schema parses `{}`), attribute-order
drift, sermon/podcast pairing, course-registry integrity (`course-events.spec.ts`
— every type has complete metadata, no type is owned by two admin pages or none),
livestream page parsing (`live-detection.spec.ts` — a live broadcast is detected
even when recommendation shelves carry `isLiveNow: false` first, a finished
broadcast isn't, and a channel-home redirect is a definitive offline rather than an
escalation), Sunday service times across both DST boundaries
(`service-times.spec.ts`), admin navigation integrity (`admin-nav.spec.ts` — every
registry entry's declared role actually grants its own path, so drift between
`lib/adminNav.ts` and `ROUTE_RULES` fails the suite instead of shipping a link
that bounces; plus role filtering, longest-prefix path resolution, and that no
breadcrumb dead-ends), and CSV quoting for the orders export (`csv.spec.ts`).

Browser specs run with `npm run test:e2e`. Those needing an admin session
(`admin-blocks`, `admin-courses`) skip themselves unless `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are set; credentials come from the environment only and live in
the gitignored `CLAUDE.local.md`.

**CI.** `.github/workflows/ci.yml` runs `typecheck`, `lint` and `test:unit` on
every pull request and every push to `main`. It needs no secrets — the unit
project never touches Supabase, a browser or a dev server — which is what lets it
run on every PR, including ones from forks. Keep it that way: a unit spec that
needs credentials belongs in the e2e projects instead. `next build` is
deliberately not in CI because page-data collection needs live Supabase env vars;
Vercel's preview build covers that. The browser suite stays in `playwright.yml`,
manual-trigger only, because it needs a running site to point at.
Three more jobs, also secret-free: **Destiny One app** (`npm ci`, typecheck and
`expo lint` inside `apps/destiny-one`, which is its own npm project), **D1 Admin
desktop app** (`npm ci` and `npm run build` — typecheck plus the Vite bundle — inside
`apps/d1-admin`; the Rust shell is only built on a Mac), **Status page**
(`npm ci`, typecheck and `next build` inside `apps/status`) and
**Database rules** (`scripts/test-sql.sh` against the PostgreSQL that ships on
the Ubuntu runner, so the safeguarding SQL checks run on every PR).

`tsconfig.json` and `eslint.config.mjs` both exclude `.claude/`: agent worktrees
under `.claude/worktrees/` are gitignored full copies of the app, and without the
exclusion a local `npm run typecheck` or `lint` checks every file twice and
reports the stale copy's errors as yours.

---

## Libraries & Utilities

### `lib/spotify.server.ts` and `lib/songRequests.server.ts`

Event song requests. `spotify.server.ts` wraps the Spotify Web API: an app token (Client Credentials) for
search and track lookup, and the church account's refresh token for adding to the live queue, reading what is
playing and listing devices. Explicit tracks are dropped from search, and a track with no `explicit` flag counts
as explicit. `songRequests.server.ts` holds the request rules: open/closed, queue and per-device limits, a fresh
Spotify lookup (the browser's flag is never trusted), duplicate refusal via a unique partial index, then queue-add
(the row is removed again if Spotify refuses). Covered by `tests/unit/song-requests.spec.ts`.

### `lib/talentShow.server.ts`

Talent show audience voting: settings, acts, totals (from the `talent_show_vote_totals` view) and `castVote`, which
upserts on `(round, device_hash)` so a device has one vote it can move. `pickVoterId` takes the cookie before the
page's stored copy, so clearing one isn't enough to vote twice. `isTalentShowPath` in `lib/linkPages/paths.ts` makes
the site chrome stand aside. Covered by `tests/unit/talent-show.spec.ts`.


### `lib/adminHelpVideos.ts`

The admin help video series shown at `/admin/help`. Onboarding is video-first: each access level gets a
how-to on YouTube, and a new admin watches theirs (in the onboarding dialog or on `/admin/help`), then practises in the sandbox (`lib/demoMode.ts`),
where nothing is saved. `videosFor(roles)` picks the ones a person is owed. `WELCOME_VIDEO` is for every admin; `ROLE_VIDEOS` has one entry per role. An entry with
a `youtubeId` plays as a youtube-nocookie embed behind the media-cookie gate (`MediaEmbed`); one without shows its
poster (`public/img/admin-help/`) or nothing, marked "Coming soon". The videos are not kept in this repository: they
are rendered from `apps/campaign-videos` (`AdminWelcome`, and one tutorial per role built on `src/Tutorial.tsx`) and
handed over as files for YouTube. To publish one, upload it and set its `youtubeId`.

### `lib/adminSidebar.ts`

Where each `lib/adminNav` page sits in the desktop sidebar: `SIDEBAR_SECTIONS`
(sections of rows, by href, with optional shorter labels) and
`SIDEBAR_CLUSTERS` (families of pages shown as one row and as toolbar tabs).
`sidebarFor(roles)` resolves and role-filters it, `activeRowKey` picks the
highlighted row (longest match), and `clusterForPath(pathname, roles)` gives
the toolbar tabs for the current page. `tests/unit/admin-sidebar.spec.ts` fails
if a listed registry page isn't placed exactly once.

Shared fail-state component: `FailNote` in `components/admin/AdminUI.tsx`
(title = what happened, body = what still works and whether work is safe,
`action` = the one next step; tones error, warning, success, info).

### `lib/desktopApi.ts` / `lib/adminCaller.server.ts`

How the D1 Admin Mac app reaches the website's admin API. The app has no cookie, so on the sections
in `DESKTOP_API_SECTIONS` (every section the app has a page for) `middleware.ts`
also accepts a Supabase access token as a bearer. Everything else under `/api/admin` (a person's own
account and two-factor, signing out, onboarding) is cookie-only.
The list only says how a caller may identify themselves; two-factor, `ROUTE_RULES` and the route's
own checks decide what they can open, the same as on the website.

`adminCaller()` is the matching half for handlers that need the user's id: the cookie session, else
the bearer token. Handlers that only need roles read middleware's `x-dc-actor-roles` header.

To open another section, add it to the list in the PR where the app starts using it, and make sure
its handlers don't look the caller up from the cookie alone (`tests/unit/desktop-api.spec.ts` fails if
one does).

### `lib/adminNav.ts`

The one list of everywhere you can go inside `/admin`: `href`, `label`, icon,
required role, group, a one-line description and search keywords.

Before it existed the same navigation was written out three times — in
`AdminSidebar` (with roles), as a title map in `AdminHeader` (without), and as
hand-written cards on the dashboard. The dashboard's copy had already drifted:
it listed Redirects and the five course pages and nothing else, so Posts,
Training, Store, Announcements and Users were reachable only via the sidebar.
The ⌘K palette would have made it a fourth copy.

Exports `visibleGroups`/`visibleItems`/`visibleQuickActions` (role-filtered),
`itemForPath` (longest-prefix match, so `/admin/store/products/123` resolves to
Products rather than Store), `titleForPath` and `breadcrumbsFor`.

`isActive(item, pathname)` is the shared "is this the page we're on" rule —
prefix matching that stops at a segment boundary, so `/admin/store` doesn't
light up for `/admin/store-something`. It lives here rather than in the sidebar
because the tab bar needs the identical rule and two copies would drift.

`tabsFor(roles)` and `activeTabKey(tabs, pathname)` back the mobile tab bar.
`tabsFor` is a *projection* of `visibleGroups`, not a second navigation: one
tab per ungrouped item, one tab per labelled group, and a group holding a single
visible item collapsed to a leaf tab (matching how the sidebar renders the same
case). Add a section to `ADMIN_GROUPS` and it appears in the tab bar too,
correctly role-gated, with no second list to remember. `activeTabKey` resolves a
pathname to the tab owning the deepest matching entry, so
`/admin/store/orders/123` lands on Store rather than Dashboard.

Two things to keep in mind when editing it:

- **The `role` on each entry must match `ROUTE_RULES` in `lib/adminRoles.ts`.**
  This file decides what a user is *shown*; that one decides what they can
  reach. Showing a link that bounces to `?forbidden=1` is worse than not
  showing it. `tests/unit/admin-nav.spec.ts` asserts every declared role
  actually grants its own path, so drift fails the suite rather than shipping.
- **`unlisted: true`** keeps an entry out of the sidebar, dashboard and palette
  while leaving it reachable and resolvable for breadcrumbs — for a section
  that's built but not ready to launch. HR used this until it launched
  2026-08-25; nothing uses it currently.

`ADMIN_QUICK_ACTIONS` holds things you *do* rather than places you go ("New
post", "Clear the cache"). Those hrefs use `?new=1`, which the list pages read
to open their editor straight away.

### `lib/schedule.ts`

`isWithinWindow()`, `windowState()` (off / scheduled / live / ended) and
`parseWindow()` for `starts_at`/`ends_at` windows on the banner and popup, plus
`formatLondon()` / `describeWindow()` to show those times in UK time. Client-safe.
`components/admin/ScheduleFields.tsx` is the matching Show from / Hide after input pair.

### `lib/adminTheme.ts`

The admin's light/dark/system theme store (dark mode currently switched off via
`ADMIN_DARK_MODE_ENABLED`) — see "Dark mode — `/admin` only"
under [Styling](#styling-tailwind-v4-no-tailwindconfigts) for the full
mechanism (`@custom-variant dark`, why the `.dark` class lives on
`/admin/layout.tsx`'s own wrapper rather than `document.documentElement`, and
why two overlays deliberately opt out of it entirely). `useAdminTheme()`
follows the exact `useSyncExternalStore` shape `AdminSidebar.tsx`'s
remembered-dropdown-state store already established, under the `dc-admin-theme`
localStorage key — a per-browser preference, like every other admin UI
preference in this codebase, not a database column.

### `lib/adminOnboarding.ts` / `lib/onboardingProgress.ts` / `lib/demoMode.ts`

Onboarding for `/admin`, in four stages a person can repeat at will:

1. **Welcome** — who you are in the admin and which access levels you hold.
2. **Videos** — the welcome video, then one how-to per role you hold
   (`lib/adminHelpVideos.ts`, `videosFor(roles)`; super admins get all of them).
3. **Sandbox** — the real admin pages with every save switched off (demo mode,
   below), so you can try what the videos showed.
4. **Finish** — "when you're ready". Hides the Get Started launcher.

**`lib/adminOnboarding.ts`** is the small registry: `STAGES`, the launcher's
`TASKS` (videos, sandbox, finish — progress is counted in these three),
`ONBOARDED_ROLES` (every access level except `super_admin`), `ROLE_ICONS`,
`heldRoles()`, and `stageFromParam()` for `?onboarding=`. There is no guided tour
any more; the old per-role step lists and `data-tour` spotlight are gone. The
`data-tour` attributes still on the `AdminUI` primitives and a few pages are
unused and can be deleted.

`super_admin` previews a single role from `/admin/onboarding` (sandbox as that
role, that role's videos, or just the narrowed interface). Previews never write
progress.

**Re-entering.** `?onboarding=welcome|videos|sandbox|finish` on any admin URL
opens that stage and is then stripped. The command palette has "Restart
onboarding", "Watch the onboarding videos" and "Open the sandbox"; `/admin/help`
links to the sandbox and to a full re-run. They are the way back once Finish has
hidden the launcher.

**`lib/onboardingProgress.ts`** is the client half — the module-scope cached
promise pattern from `lib/useAdminSession.ts`, so the dialog, the launcher and the
sandbox share one request. **It fails open**: if
`/api/admin/onboarding` can't be read it resolves to "gate already seen,
checklist already dismissed". A welcome modal that gates the dashboard must
never be able to lock someone out because a table is missing.

**`lib/demoMode.ts`** is the guarantee that nothing done in the sandbox is real.
Practising "add a product" must not add a product, and building a parallel set of
fake admin screens would have drifted from the real ones within a month — so
the sandbox is the real pages and this cuts the wire.

It works because every write in `/admin` goes through `window.fetch` to
`/api/admin/*`: there are no server actions under `app/admin` except the two
logged-out password pages, no client-side Supabase writes, and no
`XMLHttpRequest` anywhere. So swapping `window.fetch` is a complete boundary,
not a best-effort one.

- **GET** passes through to the real API, then overlays this session's phantom
  mutations onto the JSON — which is what makes a "saved" product appear in the
  list a moment later. Two shapes cover everything: an array of `{ id }`, and a
  singleton object (banner, popup, featured event — see `SINGLETONS`).
- **POST/PUT/PATCH/DELETE** are never sent. They're recorded in memory and
  answered with a synthesised `Response` in the shape the real route returns.
- **`*/upload`** is answered with an object URL for the file the user picked, so
  the preview looks right and nothing reaches storage.
- A GET for a `demo-` id is answered from memory, so the editor you land in
  after "create" doesn't 404 on a row that was never real.

**Two independent layers.** Entering demo mode also sets a `dc-demo-mode`
cookie, and `middleware.ts` rejects every non-GET to `/api/admin/*` while it is
present. The interceptor means the request never gets that far; the cookie is
what catches it if the interceptor is ever bypassed. The cookie is cleared on
exit, on `beforeunload`, and again on every admin mount where no sandbox is
open — a tab closed mid-sandbox must not leave an admin unable to save.

### `lib/useAdminList.ts`

The hook behind every searchable admin list: fuzzy search, status filters with
live counts, optional sorting, and all three mirrored into the query string.

Before it, none of the admin lists had search at all — finding one redirect
among a hundred, or one order in a year, meant Cmd-F over whatever the browser
had rendered.

- **Fuzzy, not `includes()`.** Uses Fuse.js (already a dependency for Smart
  Search) at `threshold: 0.4`, `ignoreLocation: true`. Typo tolerance matters
  here — "aplha" finds Alpha, "obrien" finds O'Brien — and matches are usually
  mid-string, in a long product name.
- **Client-side on purpose.** Every one of these endpoints already returns its
  whole collection in one request, so filtering in the browser is instant and
  needs no new API surface. If a collection outgrows that (orders, most
  likely), move it behind `/api/admin/search`.
- **Counts are taken against the searched set, not the filtered one**, so the
  number on each chip tells you what clicking it would show.
- `useRowSelection` is separate, so lists that don't need bulk actions pay
  nothing. It filters dead ids on read rather than pruning them in an effect —
  deleting a selected row would otherwise leave a phantom in the count. The
  `useRowSelection` + `BulkBar` pattern (first used on `app/admin/posts/page.tsx`)
  now also drives bulk actions on the HR staff, applications and jobs pages, the
  training categories and sub-groups pages, and the store products and orders
  pages — each reusing its existing per-row `[id]/route.ts` via
  `Promise.allSettled` rather than any new bulk API endpoint.

**Sorting and drag-reorder don't mix.** On the training pages a row's position
*is* the public ordering, so dragging inside a filtered view would write a
meaningless `sort_order`. Those pages hide the drag handles while a search or
filter is active and say so.

### `lib/useAdminSession.ts` / `lib/adminRecents.ts` / `lib/csv.ts`

`useAdminSession` also carries the **role preview**: a super admin can ask to see
the admin as one of the other access levels, to check what a new Store Admin
will actually be handed. The override is applied inside the hook rather than in
each consumer, so the sidebar, the header, the dashboard grid and the ⌘K palette
all narrow with no changes of their own. `roles` becomes the effective flags and
`actualRoles` keeps the truth.

It is presentation only, and the preview bar says so. Middleware still sees a
real super admin and will still open anything they type into the address bar —
this narrows what the interface *offers*, which is the question being asked. It
must never be treated as a security boundary.


- `useAdminSession` — the signed-in admin's email and roles from
  `/api/admin/me`, with the promise cached at module scope. The sidebar, header
  and palette all need it; without sharing, mounting the palette would have
  added a second and third identical request per navigation.
- `adminRecents` — the last six admin paths you opened, in `localStorage`.
  Feeds the dashboard's "Jump back in" strip and the palette's empty state.
  **Paths only, never record contents**, so nothing sensitive is left behind on
  a shared office machine.
- `csv.ts` — `toCsv` + `downloadCsv` for the orders export. RFC 4180 quoting
  (doubled quotes, CRLF rows) and a UTF-8 BOM, without which Excel on Windows
  mangles the £ in every price column.

### Admin helpers (`lib/adminUpload.ts`, `lib/useAdminLoader.ts`, `lib/useKeyboardInset.ts`)
- `lib/adminUpload.ts` — `uploadPostImage(file)` posts to `/api/admin/posts/upload` (auto-rotate from EXIF, resize to max 1600px, re-encode to WebP q82, `post-media` bucket). The one implementation, shared by `RichTextEditor`'s toolbar and the block inspector's image field. `UPLOAD_ACCEPT` and `UPLOAD_MAX_BYTES` are **re-exported from** `lib/ai/media-types.ts`, the route's own constants, not restated: the hand-kept copies had already drifted — the accept attribute omitted `image/jpg`, which the server allowed, so the file dialog blocked a file the API would have taken.
- `lib/useAdminLoader.ts` — the loading/error lifecycle for an admin page that fetches on mount and re-fetches after mutations. The fetcher only fetches and sets its own state; clearing the spinner and surfacing the failure are the hook's job, on every path. Every HR page had grown its own copy and they disagreed on failure: half used `try/finally`, which cleared the spinner but left the page silently empty; the other half awaited a bare `Promise.all`, so one non-OK response (an expired admin session returning HTML, say) made `res.json()` throw, `setLoading(false)` never ran, and the page spun forever. `fetchAdminJson` / `fetchAdminArray` check `res.ok` first so the hook gets an error worth logging. Cancels in flight on unmount.
- `lib/useKeyboardInset.ts` — how many pixels the on-screen keyboard covers at the bottom of the window, from `visualViewport`. `position: fixed` resolves against the *layout* viewport, which iOS Safari does not shrink for the keyboard, so bottom-anchored sheets and toolbars would otherwise sit underneath it. Thresholded at 120px and rounded: URL-bar collapse and pinch-zoom also move the visual viewport, and an unrounded value hands `useSyncExternalStore` a new snapshot on every scroll frame.

---

### Render-timing hooks (`lib/useHydrated.ts`, `lib/useMediaQuery.ts`, `lib/useIsDesktop.ts`, `lib/useScrollLock.ts`)

All of these exist because the obvious `useState` + effect version is a synchronous setState inside an effect — a cascading render, and one the React lint rules reject.

- `lib/useHydrated.ts` — false on the server and the hydrating render, true after. Guards `createPortal(…, document.body)`. `useSyncExternalStore` with a `false` server snapshot and a `true` client snapshot, so React swaps them at hydration with nothing to subscribe to. This absorbed `useIsClient.ts`, which was the same hook written twice, and the fourteen hand-rolled `const [mounted, setMounted] = useState(false)` pairs scattered across the site.
- `lib/useMediaQuery.ts` — any CSS media query, read synchronously and kept subscribed. Matters most where a component *branches its tree* on the result: reading it in an effect mounts the false branch first and then swaps to a completely different tree, unmounting everything inside it.
- `lib/useIsDesktop.ts` — the ≥1024px breakpoint, over `useMediaQuery`. The admin editors branch their whole layout on this, and the effect version mounted the mobile tree first and then swapped, silently destroying and recreating the TipTap instance (and its undo history) on every open.
- `lib/useScrollLock.ts` — holds `document.body` still while active. Body scroll is a single global that a dozen components want to own at once, and the hand-rolled copies fell into two traps: most set `overflow = ""` on the way out instead of restoring what was there, and none of them counted. `Sheet` nests inside `Modal` and both locked — on a shared unmount, child cleanups run first, so `Sheet` restored `""` and `Modal` then restored the `"hidden"` it had captured *from* `Sheet`, leaving the page permanently unscrollable. Counting the locks fixes both: the first saves the real previous value, only the last restores it.

---

### `lib/accessibilityPrefs.ts`

The single owner of the Glass FX / reduced-motion preferences. They are read in three places that each used to parse the stored JSON themselves — the blocking script in `app/layout.tsx` (which must stay inline so the dataset attributes land before first paint), `AccessibilityContext`, and `PerformanceGate`.

It is an external store rather than component state because the value exists before React does: the inline script has already applied it to `<html>` by the time hydration starts. `useSyncExternalStore` lets the provider read it during the first client render while still handing SSR the defaults, so the hydrating markup matches the server's.

`readStoredPrefs()` returns **null** when the visitor has never stored a choice, and that distinction is the point: `PerformanceGate` treats "nothing stored" as permission to apply its own device heuristics. The old provider wrote the defaults to `localStorage` on every mount, so `destiny-a11y` came to mean "a page was loaded" rather than "the visitor chose a setting". Preferences are now persisted only when a setter actually runs.

---

### `lib/embedLoading.ts`

The stage timings behind `ui/EmbedLoadingOverlay` (see Components), kept apart
from the component so the boundaries are plain data and can be unit-tested
without a browser — `tests/unit/embed-loading.spec.ts`.

`stageIndexAt(elapsed)` picks the line to show, and `msUntilNextStage(elapsed)`
says how long until the next one. Both derive from elapsed milliseconds rather
than counting ticks, because browsers clamp timers in a backgrounded tab: a
counter would walk through every stage it slept through, one per wake-up,
whereas this lands straight on the right line. `msUntilNextStage` returns
`null` on the last stage, which is how the component knows to stop scheduling.

---

### `lib/outage.ts` — outage detection and fail-fast data clients

What the public site does when the data store or the ChurchSuite calendar feed
is down. Before this, every page took ~14s in an outage (supabase-js retried
each query after 1s, 2s and 4s) and never loaded at all if the outage hung, and
pages said "nothing here" instead of "something's wrong".

- **`resilientFetch`** is the `global.fetch` of every server Supabase client
  (`utils/supabase/service.ts`, `server.ts`, `middleware.ts`, all with
  `db: { retry: false }`). Reads (GET/HEAD) time out after 6s; writes and
  uploads don't. A network error, timeout or gateway status (502/503/504,
  520-526) opens a breaker for 30s, during which requests throw
  `ServiceUnavailableError` (a `TypeError`, so existing error handling applies)
  without touching the network. Per server instance; a caller's own abort and
  ordinary API errors don't trip it. Tests: `tests/unit/outage.spec.ts`.
- **The calendar feed** (`lib/events.server.ts`) times out after 5s, records
  failures with `markOutage("events")`, skips the fetch while that's open, and
  returns `unavailable: true` on the index so pages can tell an outage from an
  empty calendar.
- **`getOutageState()`** feeds the outage banner (see `SiteBanner.tsx`) and the
  fail states: `components/ServiceUnavailable.tsx` (inline: Shop, Training,
  Jobs, Sermons, What's On) and `components/PageUnavailable.tsx` (whole page,
  used where a page would otherwise `notFound()` — builder pages, events,
  products, roles, training). Staff sign-in says "unavailable" rather than
  "Invalid email or password". `ChurchSuiteEmbed` probes the form host and shows
  a contact card if it can't be reached, because a cross-origin iframe fires
  `onLoad` even for the browser's own error page.
- **`lib/weeklyGatherings.ts`** is what the homepage rail and /whats-on show
  in place of the feed. Times come from `lib/churchInfo.ts`.

Fail-state copy must not name Supabase, Vercel or Expo.

**Emergency (break-glass) sign-in** — `lib/emergencyAccess.ts`,
`lib/emergencyPassword.server.ts`, `app/emergency/`. Kai's call (2026-10-22):
credentials live in env vars, never in code. Set all three or it stays off:
`EMERGENCY_LOGIN_EMAIL`, `EMERGENCY_LOGIN_PASSWORD_HASH` (run
`node scripts/emergency-login-hash.mjs`, which reads the password from the
terminal and prints `scrypt:<salt>:<key>`), and `EMERGENCY_SESSION_SECRET` (32+
random characters). `/login` only tries these when sign-in itself can't be
reached, so they can't bypass a working sign-in. They set an 8-hour signed
`dc-emergency` cookie (httpOnly, SameSite=Strict) that opens `/emergency` and
nothing else: a live check of each service, what visitors see, and where to
look. It isn't a wider admin session because every admin page needs the
database that is down. Uses are logged to the server log only (the audit log is
in the database). Tests: `tests/unit/emergency-access.spec.ts`.

---

### `lib/serviceTimes.ts`

Sunday service times in the church's own timezone. The site is served from UTC
infrastructure and read on phones set to anything, but "11am" always means 11am in
Stockton-on-Tees — so this resolves London wall-clock times to real instants rather
than trusting the runtime's local zone. `Intl` only: no date library, and no
hardcoded BST/GMT switchover dates to go stale.

- `nextSundayService(from?)` — the start of the next Sunday 11am service. Returns *today's* service right up to the 12:30 finish, so someone watching the stream isn't told the next one is a week away. Steps forward from London noon rather than from `from`, because adding raw 24h multiples across a DST boundary can shunt the result onto the Saturday.
- `formatServiceDay(date)` — "Sunday 14 September" in London's calendar.
- `formatCountdown(target, from?)` — "2 days 4 hours" → "18 minutes"; null once the target has passed.

Covered by
`tests/unit/service-times.spec.ts`, which pins both DST boundaries and the
mid-service behaviour.

---

### `lib/iconNames.ts` / `lib/iconFont.ts` / `scripts/sync-icon-names.mjs` — icon font subset

The Material Symbols Rounded font is ~410 KB in full. Google Fonts subsets it with
`&icon_names=…` built from `ICON_NAMES`, which brings it down to ~40 KB (PageSpeed flagged
the full font as the page's largest and render-blocking resource).

- **Self-hosted.** The script downloads that subset to
  `public/fonts/material-symbols-rounded-<hash>.woff2` (hash of the icon list, so a new
  list gets a new file under the year-long `/fonts` cache) and writes its path to
  `lib/iconFont.ts`. `app/layout.tsx` inlines the `@font-face` plus Google's own
  `.material-symbols-rounded` rule in a `<style>`, so no page waits on a render-blocking
  stylesheet from fonts.googleapis.com (PageSpeed's largest mobile FCP cost before).
  The download only happens when the list changes; on CI/Vercel a failed download fails
  the build, locally it warns and keeps the previous font.

- **Generated, never hand-edited.** `scripts/sync-icon-names.mjs` intersects every quoted
  string literal and bare JSX text under `app/`, `components/`, `lib/`, `contexts/`,
  `utils/` and `packages/shared/src` with the real Material Symbols names in
  `scripts/material-symbols-names.txt`, then writes the sorted list (Google requires
  alphabetical order). It deliberately over-collects — a stray `"home"` string adds the
  `home` glyph for ~100 bytes — so dynamic icons (`{item.icon}` fed from config arrays,
  ternaries) are caught without parsing the code.
- **Runs automatically** as `predev` and `prebuild`, so a new `<Icon name="…">` just works.
  By hand: `npm run icons:sync`. Refresh Google's name list (new icons released):
  `npm run icons:sync -- --refresh`.
- **Admin-entered icons can't escape the list.** `IconField` (block editor + links blocks)
  searches `ICON_NAMES` and has no free-text entry; the NFC tile and training
  `IconPicker` lists are literals in code, so they're collected automatically.
- **Gotcha:** if an icon only ever exists in the database (not in any picker or code), it
  would drop out of the subset. Every current DB value (`nfc_tiles.icon`,
  `training_categories.icon`, `link_blocks.data.icon`) is in a picker list.
  When code stops using an icon, add it to `RETIRED` in the script so saved content that names it still draws.
- **One meaning each.** `folded_hands` is prayer, `volunteer_activism` is giving, `handshake` is serving,
  `local_library` is courses, `lightbulb` is Alpha, `ad` is a popup. In Destiny One: `heart` is prayer, `giving` is
  giving, `hand` is serving, `course` is courses, `book` is the Bible, `sparkle` is DestinyAI, `star` is Favourites.
  An action that undoes another has its own icon (`unpin`, `unlock`, `unarchive`, `starOff`).

### `lib/alphaSession.ts`

`getNextAlphaSession(startDate, frequency, customIntervalDays?, now?)` — the next session
of a course (Alpha, 12:2, Bible course, CAP) as a local-midnight `Date`. Works on calendar
days: a date-only `start_date` ("2026-09-30") is parsed as that day, not UTC midnight
(which is the previous day west of UTC), and "today" is London's date. Before this, the
site banner showed US visitors the wrong weekday and threw React hydration error #418.
Covered by `tests/unit/alpha-session.spec.ts`, which runs each case in four timezones.

### `lib/maps.ts`

Opening the address in whatever map app the visitor's device has. The address
itself is **not** defined here — `lib/churchInfo.ts` owns it and this derives
from it. What lives here is the part `churchInfo` has no opinion on: which map
*app* to send someone to.

`churchInfo`'s `MAPS_URL` and `DIRECTIONS_URL` are both Google, which is the
right default and the wrong answer on Apple hardware, where Google Maps often
isn't installed and a `google.com` link strands the visitor in a browser instead
of the map app they actually use. So:

- `googleMapsUrl(query?)` — `https://www.google.com/maps/search/?api=1&query=…`.
  The cross-platform default: a plain https link, so it works on desktop, and
  Android/iOS hand it to the Google Maps app when installed.
- `appleMapsUrl(query?)` — `https://maps.apple.com/?q=…`. The right answer on
  Apple platforms. Degrades to a web map elsewhere, so it's never a dead end.
- `isApplePlatform()` — browser-only user-agent check. Also tests
  `navigator.maxTouchPoints > 1`, because iPadOS reports itself as "Macintosh".
- `deviceMapsUrl(query?)` — Apple URL on Apple devices, Google everywhere else
  (including the server, where `navigator` is undefined).

`DESTINY_CENTRE_MAP_QUERY` is what every builder here defaults to:
`` `${ADDRESS.street}, ${ADDRESS.locality}, ${ADDRESS.postcode}` `` — the postal
address, **without** `ADDRESS.venue`. That omission is deliberate and is the
whole point of the module. Hand a map app "Destiny Centre" and it searches for a
place by that name and can land anywhere; hand it a street number and it
geocodes to the building. The UI still prints the venue name — see
`components/MapsLink.tsx` under Components, which also covers why the accessible
name has to be built from the visible text rather than from the query.

Because the query is built from `churchInfo`'s `ADDRESS` rather than typed out,
editing the address in one place moves the map pin too.

---

### `lib/churchInfo.ts`

The address, phone, email and Sunday schedule, in one typed place — display strings
(`SCHEDULE.mainServiceStart` = `"11:00am"`) alongside 24-hour equivalents
(`SCHEDULE.iso.mainServiceStart` = `"11:00"`) for JSON-LD. Also `ADDRESS_ONE_LINE`,
`ADDRESS_LINES`, `MAPS_URL`, `DIRECTIONS_URL`, `PARKING_NOTE`, `BUS_NOTE`,
`VISIT_FACTS`.

Before this file, the same handful of facts were retyped independently in the
JSON-LD in `app/layout.tsx`, `/visit`, `/contact`, `/help`, and the `CHURCH_FACTS`
prose block in `lib/siteKnowledge.ts` (Smart Search's source of truth) — and they had
drifted: the JSON-LD `Organization` schema listed a different support email than
every other page on the site.

Deliberately scoped to "when, where, what to expect" — it does **not** absorb the
charity/company registration numbers, leadership names or mission statement out of
`CHURCH_FACTS`. Those have a different canonical source (`/governance`, backed by
the Charity Commission / Companies House registers), so they're still edited
directly in `siteKnowledge.ts`. `CHURCH_FACTS` quotes `churchInfo` via template
literals for the facts it does own; `tests/unit/church-info.spec.ts` pins the
internal consistency (schedule in chronological order, the phone formats agreeing,
`CHURCH_FACTS` genuinely containing the same strings rather than a hand-typed copy
that happens to match today) and — deliberately — asserts the support email equals
`admin@destinytees.uk`, the exact drift this file exists to prevent.

Consumed by `app/layout.tsx`'s JSON-LD, `app/contact/page.tsx`,
`app/help/page.tsx`'s two schedule/location FAQ answers, `components/ChurchFooter.tsx`,
`components/home/ServiceTimesBar.tsx`, and `app/visit/page.tsx`.

---

### `lib/useCourseEvents.ts`

Client-side polling for `/api/alpha-events`, factored out of Alpha, The Bible
Course, Destiny 12:2 and CAP Money — each page previously carried its own copy
of the same fetch/filter/loading-state effect, differing only in which event
`type` it kept.

`useCourseEvents(matchesType)` fetches once on mount, keeps rows where
`matchesType(event) && event.active !== false`, and returns `{ events, loading }`.
A page passes its own filter, e.g. `(e) => e.type === "cap"`, or — Alpha's one
real variation, since it runs Alpha and Youth Alpha through the same feed —
`(e) => e.type === "alpha" || e.type === "youth_alpha"`.

`summarizeCourseSession(event)` wraps `lib/alphaSession.ts`'s
`getNextAlphaSession` into the `subtitle` string every course's
`ChurchSuiteModal` shows ("Starting 12 January 2026" / "Next session 19 January
2026"), so that formatting lives in one place instead of four.

Paired with `components/courses/CourseEventCard.tsx` for the "when and where"
card each of the four pages renders per event — see *Course pages* under
Components for why the rest of each page stayed separate rather than becoming
one shared template.

---

### `lib/useFocusTrap.ts`

Focus trap + Escape + focus-restore for a dialog that can't hand its markup to
`components/ui/Modal.tsx` wholesale — `Modal.tsx` owns its panel's mount lifecycle
and unmounts the instant `open` goes false, with no room for an exit transition.
`components/give/TextToGiveCTA.tsx`'s panel needs its own 350ms scale/fade-out, so
it keeps its own markup and takes just the trap logic via this hook. `Modal.tsx`
carries the same logic inline; not deduplicated onto this hook since it isn't
broken, only *also* correct.

---

### Shop (`lib/shop*.ts`, `lib/stripe.ts`, `lib/cart-store.ts`)
- `lib/shop.ts` — client-safe types (`Product`, `ProductVariant`, `Order`, `CartItem`), `formatPrice(pennies)`, `variantPrice`, `fromPrice`, `totalStock`. Prices are integer pennies (GBP).
- `lib/shop.server.ts` (`server-only`) — public read fetchers: `getPublishedProducts()`, `getProductBySlug()`, `getAllProductsAdmin()` (via `createServiceClient()`).
- `lib/stripe.ts` (`server-only`) — `getStripe()` singleton from `STRIPE_SECRET_KEY`.
- `lib/cart-store.ts` — `useCart` zustand store persisted to `localStorage` (`destiny-cart`), plus `cartCount` / `cartSubtotal` helpers.

---

### `lib/youtube.ts`

**`CHANNEL_HANDLE` / `CHANNEL_VANITY` / `CHANNEL_URL`** — the church's YouTube
channel, in one place. The channel answers on **two different names** and they are
not interchangeable:

| Form | Value | URL |
|---|---|---|
| `@` handle | `DestinyOnlineChurch` | `youtube.com/@DestinyOnlineChurch` |
| Custom URL | `destinychurchteesvalley` | `youtube.com/destinychurchteesvalley` |

`CHANNEL_URL` is the custom-URL form and is what every public link uses (sermons
platform chips, `WatchOnYouTubeBand`, `LatestSermonSection`, the org schema's
`sameAs`). Mixing the two produced `@DestinyChurchTeesValley` — neither name, and
a dead link — which is what the org schema and the `/help` FAQ both used to point
at.

Deliberately plain constants rather than env reads: `lib/youtube.ts` is reachable
from client components, and a non-`NEXT_PUBLIC_` variable is `undefined` in the
browser bundle, which would hydrate a different `href` than the server rendered.
Live detection alone may override them server-side via `YOUTUBE_CHANNEL_HANDLE` /
`YOUTUBE_CHANNEL_VANITY`.

**`getUploadedVideos(pageToken?)`** — the /sermons archive grid's data source.
Pages the channel's uploads playlist (`"UU" + CHANNEL_ID.slice(2)`) via
`playlistItems.list` (1 unit/50 videos) rather than `search.list` (~100
units/call), then filters to items with `liveStreamingDetails` so only actual
broadcasts show up. See the `/sermons` write-up above for the full quota
story. `getAllVideos()` below still exists and is still `search.list`-based —
`/api/youtube/videos` and the mobile app's sermons endpoint still use it;
nothing else should.

**`getLatestVideo()`** (redefined September 2026) delegates to
`getUploadedVideos()` and returns its first result, rather than its own
independent `search.list?eventType=completed` query — the two could disagree,
which meant the featured card on `/sermons` could show a different video than
the top of its own archive grid.

**`getFullSermonArchive()`** (added September 2026) pages `getUploadedVideos()`
to exhaustion (capped at 1000 videos defensively) so the archive's speaker/
month filters and the sitewide Smart Search chat's `find_sermons` tool can
search or facet across every sermon rather than one loaded page. Every
`YTVideo` also now carries `speaker: string | null`, parsed from the title by
`lib/sermonTitle.ts`'s `parseYouTubeTitle()` in a single shared `toYTVideo()`
constructor used by every function on this page that builds one.

**`getPlaylistVideoIds(playlistId)` / `getGuestSpeakerVideoIds()`** (added
September 2026) — returns the `Set` of video ids in a playlist, fetching only
`part=contentDetails` (skips the snippet fields `getPlaylistVideos()` pulls,
since only membership matters). `getGuestSpeakerVideoIds()` wraps it for
`GUEST_SPEAKERS_PLAYLIST_ID`, backing the archive grid's "Guest speakers only"
filter. Fails open to an empty set so a YouTube outage hides the filter rather
than breaking the page.

**`getPlaylistSnippet(playlistId)`** (added September 2026) — a playlist's own
title/description/thumbnail via `playlists.list` (`part=snippet`). Backs the
Series feature: it's both how `lib/sermonSeries.server.ts` resolves a
configured playlist's display name, and the existence check the admin
"add series" API uses before inserting a row — a `null` return means "not
found or private" either way.

```typescript
// Wrapper around YouTube Data API v3
export async function getAllVideos(maxResults = 50): Promise<YTVideo[]> {
  const youtube = google.youtube({
    version: "v3",
    auth: process.env.YOUTUBE_API_KEY
  });
  
  // Search for videos in our channel
  const { data } = await youtube.search.list({
    part: "snippet",
    channelId: process.env.YOUTUBE_CHANNEL_ID,
    maxResults,
    order: "date",     // Newest first
    type: "video"
  });
  
  // Transform to YTVideo type with metadata
  return data.items.map((item) => ({
    id: item.id.videoId,
    title: item.snippet.title,
    description: item.snippet.description,
    thumbnail: item.snippet.thumbnails.high.url,
    publishedAt: item.snippet.publishedAt,
    // ... extract speaker, series from description/title
  }));
}

export async function getLatestVideo(): Promise<YTVideo | null> {
  const videos = await getAllVideos(1);
  return videos[0] ?? null;
}

// Livestream detection — the *real broadcast* half. Zero-quota on the happy
// path; escalates only when scraping is inconclusive. Callers want
// getLiveStatus() from lib/liveStatus.server.ts, which stamps serverTime on it.
export async function getYouTubeLiveStatus(): Promise<LiveStatus> { /* ... */ }
```

**How `getYouTubeLiveStatus()` decides, in order:**

1. **Scrape the `/live` URL**, trying all three forms of the same channel in order: `youtube.com/channel/{id}/live`, `youtube.com/@DestinyOnlineChurch/live`, `youtube.com/destinychurchteesvalley/live`. The handle and custom URL are the safety net for a missing or stale `YOUTUBE_CHANNEL_ID`, which previously made detection fail silently and permanently. A definitive verdict from any one form breaks the loop — the later forms are only tried when the earlier one came back blocked or unreadable, so the offline path stays at exactly one fetch.
2. **Parse properly.** `parseLivePage()` brace-matches the `ytInitialPlayerResponse` blob out of the HTML and reads `videoDetails.isLive` / `liveBroadcastDetails.isLiveNow` from *that object*. The old code regex-matched `"isLiveNow":(true|false)` anywhere in the page — and YouTube emits `ytInitialData`, full of recommendation shelves each carrying their own `isLiveNow`, **before** the player response. The first match was routinely an unrelated video's flag, so real broadcasts were scored offline. It also never distinguished `isLiveContent` ("was a broadcast at some point", true of every past Sunday) from `isLive` ("streaming right now").
3. **A clean "no" costs nothing.** A watch page with an `endTimestamp`, or a redirect to the channel home, returns `offline` outright — that is the path taken every minute of every day the church isn't streaming, and it must never spend quota. All four channel-home canonical forms (`/channel/UC…`, `/@handle`, `/c/name`, bare custom URL) are recognised; treating any of them as unreadable would escalate to an API call on every check.
4. **Inconclusive results escalate** — consent wall, bot check, or an unrecognised shell. First the free second opinion: `embed/live_stream?channel={id}`, a few KB rather than a few MB and not consent-gated. Then the RSS feed's recent uploads (also free). Then **one** `videos.list` call over the collected candidate ids (1 unit) for YouTube's own `liveBroadcastContent === "live"` verdict.
5. **Never `search?eventType=live`** — 100 units a call would burn the entire 10,000/day quota inside an hour of polling, taking the sermon pages down with it.

**Caching.** The scrape uses `cache: "no-store"` and `getYouTubeLiveStatus()` memoises the
result in-process instead (30s while live, 60s otherwise, with concurrent callers
sharing one detection pass). A watch page is several MB — past the 2MB ceiling on
Next's fetch data cache — so the previous `next: { revalidate: 60 }` was caching
nothing and re-scraping YouTube on every render of every page, which is both slow
and enough traffic to earn a bot check. On a detection failure the last known
answer is kept rather than yanking a running stream off the page.

**Fails closed.** Any unexpected state, or `LIVE_DISABLED=1`, returns `{ live: false }`.

**Why Supabase Storage isn't used for videos:**
- YouTube handles CDN/caching automatically
- Bandwidth costs for video are lower on YouTube
- YouTube playlist/channel management features
- Comments, engagement metrics built-in

---

### `lib/speakerOverrides.server.ts` — speaker-corrected YouTube reads

Thin wrappers around `lib/youtube.ts` (`getFullSermonArchive`, `getUploadedVideos`, `getVideo`, `getLatestVideo`, `getAllVideos`) that overlay the `speaker_overrides` table onto each returned video. Every video-serving path in the app reads through **this** module, not `lib/youtube.ts` directly, so a stored speaker correction takes effect everywhere at once and `lib/youtube.ts` stays a pure YouTube client with no Supabase dependency. Only overridden ids are replaced — a video with no override row keeps its regex-parsed speaker untouched. See the [`speaker_overrides`](#26-speaker_overrides-sermon-speaker-corrections) table for the null-vs-no-row distinction.

**`getSpeakerOverrides(ids)`** (added September 2026) — the admin-only sibling of the internal `fetchOverrides()` above: returns the raw override rows (`speaker` *and* `reviewed_by`, not just the resolved speaker value) so `components/admin/SpeakerEditor.tsx` can tell an AI-set correction apart from a manually-set one and know whether its Revert button has anything to delete. Public read paths keep using the plain wrapper functions above; this is only for the admin editor's own state.

### `lib/sermonSeries.server.ts` — playlist-backed sermon series

The `sermon_series` (Database Schema §27) read side, mirroring `lib/speakerOverrides.server.ts`'s shape: the DB only ever holds a `playlist_id` pointer, everything else is resolved live against YouTube.

```typescript
export async function getSermonSeriesRows(): Promise<SermonSeriesRow[]>   // raw DB rows, no YouTube calls
export async function getSermonSeriesList(): Promise<SermonSeries[]>      // DB rows + live title/description/videoIds
```

`getSermonSeriesRows()` is what the admin `SeriesManager` list reads, so a playlist that's gone private or been deleted still shows up (as "Unresolved") and can be removed. `getSermonSeriesList()` is what `app/sermons/page.tsx` reads for the public Series filter — it resolves each row against `getPlaylistSnippet()` and `getPlaylistVideoIds()` in parallel and silently drops any playlist that fails to resolve, the same fail-open posture as `getGuestSpeakerVideoIds()`, so one bad playlist can't take the whole page down.

### `lib/speakerReview.server.ts` — AI speaker review

Reviews the sermon archive's speaker attribution with the LLM (`SMART_SEARCH_MODEL`) and persists corrections to `speaker_overrides`. Triggered from `/admin/sermons` via `POST /api/admin/sermons/review-speakers`.

```typescript
export async function reviewSermonSpeakers(opts?: { force?: boolean }): Promise<SpeakerReviewResult>
```

- Fetches the full archive, then by default **skips** videos that already have an override row, so a re-run only costs newly published sermons. `force: true` reviews everything again.
- Batches the remaining videos (20 per LLM call) and runs a few batches concurrently (`CONCURRENCY = 3`) to stay wide of OpenAI rate limits without one giant sequential queue. Each call gets the title, the regex-parsed guess, and a 300-char description excerpt, and returns strict JSON.
- The system prompt keeps a good guess, corrects obvious garbage (a date, `"FULL SERVICE"`), returns `null` for genuinely speaker-less videos, and prefers the existing guess over inventing a name when unsure.
- Returns `{ reviewed, changed[], skipped, errors }`; `changed` only lists videos whose speaker actually moved (compared via `normalizeSpeakerName`). The route records the run in the audit log. Node runtime, `maxDuration = 300` — a full first pass is a few dozen LLM calls.

---

### `lib/liveStatus.server.ts` — the composed "are we live?"

**The one function the site should ask.** A thin wrapper over
`getYouTubeLiveStatus()` that stamps `serverTime` on the answer. The banner, the
homepage status line and the mobile app's BFF all read it.

```typescript
export async function getLiveStatus(): Promise<LiveStatus>
```

(Before the on-site `/live` page and chat were retired this also layered a
"simulated" broadcast underneath the real one; that is gone.)

---

### `lib/openaiClient.ts` — the shared AI connection

Every AI feature gets its client from `getOpenAI()` and spreads `...aiModel()` into
`chat.completions.create` instead of passing `model`.

- **Route** (`aiRoute()`): Vercel's AI Gateway whenever the site runs on Vercel or has
  `AI_GATEWAY_API_KEY`; otherwise OpenAI directly with `OPENAI_API_KEY`; otherwise `null`, and each
  feature degrades. On Vercel the gateway accepts the deployment's own short-lived OIDC token
  (`@vercel/oidc`), fetched per request because it expires.
- **Someone is waiting** (`whileSomeoneWaits()`): Smart Search and DestinyAI's answers go through this. The
  gateway has a rate limit, and the SDK's own retries wait as long as it asks, past the 30 seconds
  `/api/chat` may run, so visitors got a blank answer. A rate limit, or no start within 12 seconds, now
  fails at once and the person is told to try again; other blips get one retry. Follow-up suggestions get one try.
- **Backup:** set `AI_PROVIDER=openai` in Vercel and redeploy to bypass the gateway. This needs
  `OPENAI_API_KEY`, so keep it there. The switch is manual: if the gateway stops answering, the Smart
  Search health check turns search off and emails.
- **OpenAI only:** the gateway would also send requests to Microsoft Azure, which hosts the same
  models. `aiModel()` limits them to OpenAI because the privacy notices name only OpenAI. Adding a
  provider or a fallback model means updating those notices first (`/privacy`,
  `docs/content/*`, the Destiny One DPIA).

`tests/unit/ai-client.spec.ts` checks the routing and that no request skips `aiModel()`.

### `lib/smartSearch.ts`

Parses the LLM response and validates navigation:

```typescript
export interface SmartSearchResult {
  answer: string;              // Main prose answer
  page: string | null;         // Valid page URL (or null)
  ctaLabel: string | null;     // Button text
  options?: string[];          // For clarifying questions
}

export function parseAnswer(raw: string): SmartSearchResult {
  // Extract OPTION: lines (clarifying question choices)
  const options = Array.from(
    raw.matchAll(/^\s*(?:[-*•]\s*)?OPTION:\s*(.+?)\s*$/gim)
  )
    .map((m) => m[1])
    .slice(0, 4);  // Max 4 options
  
  // Strip OPTION/PAGE/CTA lines from prose
  const prose = raw
    .replace(/^\s*OPTION:\s*.+$/gim, "")
    .replace(/^\s*PAGE:\s*\S+/gim, "")
    .replace(/^\s*CTA:\s*.+$/gim, "")
    .trim();
  
  // If options present, this is a clarifying question
  if (options.length >= 2) {
    return { answer: prose, page: null, ctaLabel: null, options };
  }
  
  // Extract PAGE and CTA from end of response
  const pageMatch = raw.match(/^\s*PAGE:\s*(\S+)\s*$/im);
  const ctaMatch = raw.match(/^\s*CTA:\s*(.+?)\s*$/im);
  
  let page: string | null = null;
  if (pageMatch) {
    const candidate = pageMatch[1].replace(/[.,)"']+$/, "");
    // Validate against allowlist (prevents hallucinated links)
    if (ALLOWED_PAGES.has(candidate)) page = candidate;
  }
  
  let ctaLabel: string | null = null;
  if (page && ctaMatch) {
    ctaLabel = ctaMatch[1].trim();
  }
  
  return { answer: prose, page, ctaLabel };
}

export const FALLBACK_ANSWERS = {
  tooShort: "Ask me anything about Destiny...",
  unavailable: "I can't reach the assistant right now...",
  empty: "I'm not totally sure on that one..."
};

export function cooldownAnswer(): SmartSearchResult {
  // User hit rate limit
  return {
    answer: "You've made a lot of searches in a short time...",
    page: "/contact",
    ctaLabel: "Contact Us"
  };
}
```

**Key Security:**

1. **Allowlist validation** — Page URLs must be in `PAGE_INTENTS`; any hallucinated links are dropped
2. **Rate limiting** — Max 5 questions per browser per minute (`QUESTIONS_PER_MINUTE`, shared with DestinyAI)
3. **Fallback answers** — If service unavailable, still show a friendly response (never "error")

---

### `lib/ministries.ts` / `lib/giving.ts` / `lib/churchCards.ts` / `lib/churchCards.server.ts`

Structured sources for the church cards. `ministries.ts` holds Kids, Youth, Young Adults, Prayer, Recovery, Connect Groups, serve teams, baptism, child dedication and the mission partners as typed entries (facts taken from `siteKnowledge.ts` and the pages they link to; leaders looked up from `lib/team.ts`), with `findMinistries(query, topic?)`. `giving.ts` owns the bank and text-to-give defaults and `resolveGiveContent()`, used by both `/give` and the giving card so the fallback cannot drift. `churchCards.ts` is the pure side (person and visit cards, `summarizeCards` for the model, `cardsFromToolResult`, `absolutizeCards`, `courseTypesFor`) and is unit tested; `churchCards.server.ts` is the side that needs the database or a live lookup (giving, live service, course dates, jobs). Only add to these what the church has actually published: the cards are shown as fact.

### `lib/team.ts`

Single source of truth for pastors and team (id, name, aliases such as "NK", role, group, photo, email, optional bio, what they lead). `TeamSection.tsx` renders the Lead Team and Department Heads from it, `lib/siteKnowledge.ts` builds its leadership prose from `teamKnowledgeLines()`, and `findTeamMembers(query)` matches by name, alias, role or ministry for the person cards. Someone named is the only result; otherwise the words that say which area decide, so "youth pastor" finds nobody while nobody is listed as leading youth, and "pastor" alone lists the pastors. `bio` is optional on purpose: the assistant must never invent one, so a person without a bio renders as role and ministry only. Edit people here and nowhere else.

### `lib/siteKnowledge.ts`

Single source of truth for the AI assistant. Its system prompt also includes:

- **Charity/company identity guardrail:** the church's registered charity number (1119951)
  and company number (06261423), plus an explicit warning that other unrelated
  organisations share the "Destiny Church" name (notably a Scottish charity, SC017898) —
  the model is told to confirm any record it reads matches before quoting a figure from it.
- **Widened, tool-first web search guidance:** the model is told to prefer calling
  `search_web`/`extract_page` over guessing or deflecting for real-world or financial
  questions about the church (UK charities publish their accounts), reserving the
  `/contact` fallback for genuinely unpublished internals (staff pay, member data) or
  requests with no connection to Destiny at all.

```typescript
export const PAGE_INTENTS = [
  { href: "/give", cta: "Give Now", intent: "giving, donations, bank details..." },
  { href: "/visit", cta: "Plan Your Visit", intent: "visiting, first time..." },
  { href: "/sermons", cta: "Watch Sermons", intent: "sermons, messages..." },
  { href: "/shop", cta: "Browse Merch", intent: "shop, apparel, merch, buy" },
  { href: "/help", cta: "Help Centre", intent: "help, FAQ, questions" },
  // ... 17 more pages (kids, youth, Alpha, serve, connect, missions, etc.)
];

export const ALLOWED_PAGES = new Set(PAGE_INTENTS.map(p => p.href));

// System prompt sent to OpenAI (truncated here):
const SEARCH_INSTRUCTIONS = `
You are a friendly assistant for Destiny Church Tees Valley.

HOW TO REPLY:
- Write 2–5 conversational sentences
- Never restart the question or use full church name
- Append PAGE: and CTA: tags ONLY if relevant:
  PAGE: /the-path
  CTA: Short Action Label

GROUNDING (MOST IMPORTANT):
- Only state facts in the KNOWLEDGE section below
- Do NOT guess, invent, or assign roles unless listed
- If you don't know, warmly say so and point to /contact

CLARIFYING QUESTIONS:
- If a request is ambiguous, ask ONE short question with 2–4 OPTION: choices
- Do NOT ask follow-ups for simple factual questions

KNOWLEDGE:
... (church-specific facts: pastor names, service times, livestream, shop, mission, etc.) ...
`;
```

**Why this pattern?**

1. **Prevents hallucination** — Model is grounded in actual church knowledge
2. **Limits links** — Only allows pages we've defined
3. **Consistent tone** — Friendly, warm, not corporate
4. **Scalable** — Easy to update facts without retraining

---

### `lib/linkPages/*` — links pages

```typescript
// types.ts — client-safe. One zod schema per block type (BLOCK_DATA_SCHEMAS),
//   LinkBlockSchema (discriminated union + schedule check), LinkPageSchema,
//   SLUG_RE, MAIN_SLUG ('main' = /links), BLOCK_META, defaultBlockData(), blockLabel().
// theme.ts — client-safe. ThemeSchema: every field defaults (the defaults ARE
//   Destiny Light, so '{}' is a finished theme) and every field `.catch()`es, so
//   one bad value falls back alone instead of failing the page. THEME_PRESETS
//   (7), FONT_OPTIONS allowlist, themeToCssVars(), readableOn() (hover text: white, as on /help;
//   near-black only on a very light accent). Themes never carry raw CSS:
//   colours/gradients are regex-checked and url( is refused.
// urls.ts — safeHref() (http(s)/mailto/tel/site path; no javascript:, no //host,
//   no bare #), safeMediaUrl() (https or site path), toEmbed() — an allowlist:
//   YouTube (nocookie), Vimeo (dnt), Spotify, Apple Podcasts, Google Maps
//   *embed* URLs, ChurchSuite.
// socials.ts — SOCIAL_PLATFORMS (simple-icons paths + Material Symbols for
//   email/phone/website), normaliseSocialUrl().
// paths.ts — isLinksPagePath(), for the site-chrome gates.
// linkPages.server.ts — getLinkPage(slug) (noStore; schedule on the server
//   clock; event blocks resolved, finished/missing single events dropped),
//   fallbackMainPage(), listIndexableLinkPages() (sitemap), toPage()/toBlock().
// save.server.ts — validateSave(), the admin PUT's whole check.
```

### `lib/eventTargets.server.ts`

Pointing something at a ChurchSuite event, shared by `/nfc` event tiles and links page event
blocks so the two can't drift: `findSeries()` (identifier, then the more durable sequence),
`seriesEndsAt()`, `framableSignupUrl()` (anchored to the form, or null), and
`resolveEventTarget(identifier, sequence, { requireSignup })` for saves — `/nfc` requires a framable
signup (a tile *is* the form), a links page event card doesn't.

### `lib/nfcTiles.ts` / `lib/nfcTiles.server.ts`

The tile list behind `/nfc`, deliberately split in two.

```typescript
// lib/nfcTiles.ts — client-safe: types, fixtures, pure helpers
export type NfcTileMode = "embed" | "info" | "event";
export const PINNED_TILES: NfcTile[];               // Connect Card, Giving — always first
export const SIGNUP_ANCHOR: string;                 // "#form_event_signup"
export const NFC_TILE_COLUMNS: string;              // the explicit select list
export function isEmbeddable(url: string): boolean; // https, churchsuite.com or a subdomain of it

// lib/nfcTiles.server.ts — `import "server-only"`
export async function getNfcTiles(): Promise<NfcTile[]>;
```

**Why the split:** `/admin/nfc` is a client component and imports `PINNED_TILES`. Event resolution
needs `getEventIndex()` from `lib/events.server.ts`, which is `server-only` — putting the two in one
file would break the admin bundle. Keeping them apart also stops the service client being reachable
from a client bundle at all.

`getNfcTiles()` is `noStore()` + service client, returns `[...PINNED_TILES, ...activeRows]`, and
**catches everything** — a Supabase outage returns the two fixtures rather than a blank page, which
matters because the page's whole audience is holding a phone in a service right now.

`mapRow()` re-checks `isEmbeddable()` on read, not just on write: a row that somehow holds a
non-framable URL is demoted to `info` mode so the tile shows copy and a link instead of a dead white
iframe. `isEmbeddable` is the same rule as `components/events/EventSignupButton.tsx` — only our own
ChurchSuite subdomain permits framing.

**Event tiles** cost a feed fetch only when a row actually has `mode = "event"`. For each one,
`resolveEventTile()`:
- drops the tile when `event_ends_at` has passed (a *server-side* clock read — the same reason
  `EventsGrid` and `EventCard` are clock-free is why this can't move to the client);
- looks the series up by identifier, then by `event_sequence` — ChurchSuite reissues occurrence
  identifiers when a series is edited, so the sequence is the more durable key;
- on a hit, refreshes the signup URL, the slug and `event_ends_at` from the feed, and fills a blank
  subtitle with `formatKicker()` so the tile face carries the live date;
- on a miss — feed down (`fetchChurchSuiteEvents` returns `[]` on any error) or the event pulled
  from ChurchSuite — keeps the stored snapshots, which is why the signup URL is snapshotted into
  `embed_url` at write time.

---

### `lib/pageContent.ts`

Fetch dynamic content from the `page_content` table:

```typescript
export async function getPageContent(page: string, key: string): Promise<string> {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("page_content")
    .select("value")
    .eq("page", page)
    .eq("key", key)
    .maybeSingle();
  return data?.value ?? "";
}

// Used by:
export async function getGivingDetails() {
  return Promise.all([
    getPageContent("give", "account_name"),
    getPageContent("give", "sort_code"),
    getPageContent("give", "account_number"),
    getPageContent("give", "text_keyword"),
    getPageContent("give", "text_number")
  ]);
}

export async function getServiceInfo() {
  return Promise.all([
    getPageContent("general", "service_day"),
    getPageContent("general", "service_time"),
    getPageContent("general", "service_address")
  ]);
}
```

**Why key-value store?**

1. **Editable by non-technical users** — No code changes needed
2. **Centralized** — All dynamic content in one table
3. **Cacheable** — Rarely changes; can be cached aggressively
4. **Typed access** — TypeScript ensures correct key names

---

> **Note:** Role logic lives in `lib/adminRoles.ts` (not `lib/roles.ts`) — five
> independent per-user booleans stored in the `admin_roles` table, enforced by
> `middleware.ts` on every `/admin/*` and `/api/admin/*` request. See
> Authentication & Authorization below for the route → role mapping.

### `lib/smartSearch/tools.ts` — Smart Search tools

```typescript
export interface ToolContext { seenUrls: Set<string> }
export function createToolContext(): ToolContext   // one per /api/chat request

export async function executeTool(name: string, rawArgs: string, ctx: ToolContext): Promise<ToolResult>
```

- `find_products`, `get_weather`, `get_directions` — unchanged from prior behavior (see Components → `FloatingSmartSearch.tsx`).
- `find_events(query?, from_date?, to_date?)` — the live ChurchSuite calendar (`fetchChurchSuiteEventsResult` → `buildEventIndex` → `serializeEventSeries`, 5-minute revalidate), so visitors can ask "when's the next event?" or "when is Alpha?". Filters each series' occurrences to the London-date range (default from today), matches query words against name/summary/category/location, and sorts by the first *matching* date. Returns up to 40 series (12 with a query) with London-formatted dates, location, summary, sign-up link and `/whats-on/<slug>`; a feed failure returns `available: false` rather than an empty calendar. The website chat renders the first three as `EventResultCards` (`components/smartSearch/ResultCards.tsx`). Shared with Destiny One's DestinyAI, which reaches it through `executeTool` — keep `slug` + `seriesKey` in the result for its `share_event`.
- **Church cards** — `find_person(query)`, `find_ministry(query, topic?)`, `church_info(topic: visit | giving | live)` and `find_jobs()` return a `ChurchCardsResult`: `cards` (a `ChurchCardSet` for the UI) plus a plain-text `summary`. `modelPayload(result)` hands the model only the summary and a "card is already shown, answer in one or two sentences" note, so photo paths and button links cost no tokens; the client gets the full `data`. Nothing on a card is written by the model: people come from `lib/team.ts`, ministries/serve/connect/next steps/mission partners from `lib/ministries.ts`, giving from `lib/giving.ts` (admin-editable `page_content` "give" with defaults), visit from `lib/churchInfo.ts`, and the live service, upcoming course dates (`alpha_events`) and open jobs from `lib/churchCards.server.ts`. A lookup with no match returns `available: false` with an instruction not to guess.
- `search_web` — Tavily `/search` with `search_depth: "advanced"` (curated chunks, not raw page tops) and the API key sent as an `Authorization: Bearer` header (not in the body). Snippets truncated to `SNIPPET_CHARS` (1200 chars). Every result URL is recorded into `ctx.seenUrls`.
- `extract_page` — Tavily `/extract`, `extract_depth: "advanced"`. **Only** opens a URL already present in `ctx.seenUrls` for that request — this is the sole guard against the model being prompted (by a visitor or by web content) into fetching an arbitrary URL. Content truncated to `EXTRACT_CHARS` (8000 chars).
- Deliberately does **not** request Tavily's own `include_answer` summary: it was observed conflating Destiny Church Tees Valley with an unrelated Scottish charity of a similar name and reporting a wrong income figure. The model instead reads raw snippets/page content and is told (via `lib/siteKnowledge.ts`) to cross-check the charity/company number before quoting any figure.

### `lib/twoFactor.ts` / `lib/twoFactor.server.ts` / `lib/backupCodes.ts` — admin two-factor sign-in

- `lib/twoFactor.ts` (edge-safe; middleware imports it): `assuranceLevelOf(token)`
  decodes `aal` from an already-accepted access token (anything unclear reads as
  null, which middleware refuses); `hasAuthenticator(user)` (a *verified* TOTP
  factor); `safeNextPath()` for `/login/2fa?next=`; `TWO_FACTOR_CODES`;
  `backupCodesFile()` for the download.
- `lib/backupCodes.ts` (node:crypto, unit tested): generate, normalise, hash and
  sanity-check backup codes.
- `lib/twoFactor.server.ts` (server-only): `signedInAdmin()` (the caller's own
  cookie session, keeping their "keep me signed in" choice, plus roles and
  current level), `issueBackupCodes`, `spendBackupCode` (atomic single-use, DB
  lockout), `unusedBackupCodeCount`, `removeTwoFactor` (all factors + codes, via
  the admin API), and the "backup code used" / "two-factor reset" emails.

See [Two-factor sign-in](#two-factor-sign-in-admins) for the rules.

### `lib/cronAuth.ts`

`refuseCron(request, job)` is the one guard every scheduled endpoint shares
(`app/api/cron/*` and `GET /api/health/smart-search`). It returns the response
to send when the call may not run the job, or `null` when it may: 503 and a
logged warning naming the job when `CRON_SECRET` isn't set (fail closed), 401
unless the header is exactly `Authorization: Bearer <CRON_SECRET>` (compared in
constant time). A new scheduled route starts with
`const refused = refuseCron(request, "do the thing"); if (refused) return refused;`.

### `lib/jsonLd.ts`

`jsonLdHtml(data)` is the text for a `<script type="application/ld+json">`
block: `JSON.stringify` with `<` written as `\u003c`, so a value containing
`</script>` (a product name, a ChurchSuite event title, a YouTube title) can't
end the block. Every JSON-LD block on the site goes through it.

### `lib/richHtml.ts` and `lib/richHtml.server.ts`

`sanitizeRichHtml(html, stored)` (on `sanitize-html`) removes scripts, event handlers, forms and
`javascript:` links from rich text, and keeps formatting, images, video and https iframes. Content
blocks are left alone except Custom embed, whose code is cleaned too. `richHtmlForSave(value,
stored)` is what routes call: a **Super Admin's HTML is stored as written**, everyone else's is
cleaned. Embed blocks already on the page are kept, so a limited editor can fix a typo without
breaking a Super Admin's embed. Public pages share an origin with `/admin`, so without this one
limited role could run code with a Super Admin's access. Used by the posts, post templates,
training posts, jobs and products routes; any new route that stores HTML for `RichContent` must
use it.

### `lib/rateLimit.ts`

**Questions to the AI** have their own limit, `tooManyQuestions(scope, subject)`: 5 in any minute
(`QUESTIONS_PER_MINUTE` in `lib/smartSearch.ts`), for Smart Search and DestinyAI alike, checked before any
AI is called. There is no cooldown: the next question is allowed once the oldest is a minute old. DestinyAI
counts per member. Smart Search counts per browser, by a random id in the `dc-asker` cookie (httpOnly,
`/api/chat` only, an hour), because everyone in church shares one Wi-Fi address; a request without the
cookie counts against its IP and user agent, and each IP also has a limit of 30 a minute. Counted in memory over
any 60 seconds, and in the database (`rate_limit_hit`) per clock minute across every instance.

For everything else there are two limiters. `sharedRateLimit(key, max, windowSeconds)` counts in the database
(`rate_limit_hit` / `rate_limits`, `20261216_01_shared_rate_limit.sql`), which
every serverless instance shares; the public forms that send email, spend money
or guard a password use it (contact, hire, jobs, design request, bug report,
links forms, checkout, Smart Search chat, password reset, and sign-in at 10 per
email and 30 per connection per 15 minutes). Keys go through `limitKey(scope,
subject)`, which hashes the IP or email. Smart Search also has a
site-wide limit of 2,000 messages a day (`SMART_SEARCH_DAILY_LIMIT` changes it); past that it shows
its usual "unavailable" answer. It fails open: if the database can't be
reached the request goes through and the problem is logged. `checkRateLimit` is
the original per-IP sliding-window limiter with escalating cooldowns, **in-memory**
(a `Map`), per-instance on serverless; `sharedRateLimit` runs it first for
one-minute windows, and lower-stakes endpoints use it alone. Callers namespace keys (e.g. `contact:${ip}`) so endpoints don't trip
each other's limits:

```typescript
const WINDOW_MS = 60_000;      // 1-minute sliding window
const MAX_PER_WINDOW = 15;     // requests allowed per window
const COOLDOWN_MS = [5, 10, 20, 40, 60].map((m) => m * 60_000); // escalating cooldowns per offense

const rlStore = new Map<string, { timestamps: number[]; cooldownUntil: number; offenses: number }>();

export function clientIp(source: { headers: Headers } | Headers): string { /* ... */ }
// checkRateLimit(key) reads/writes rlStore, returns { limited, retryAfterMs }
```

// Used by:
// Form submissions (contact, hire, apply for job)
// `/api/chat` (Smart Search) — separate simpler per-IP counter, 20 req/min
// Login attempts (`lib/loginRateLimit.ts`, a related but distinct limiter)

---

### `lib/training.ts`

Training course management:

```typescript
export interface TrainingCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
  order: number;
}

export interface TrainingModule {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  content: string;  // Markdown or HTML
  duration: number; // Minutes
  videoUrl?: string;
  completed: boolean;
}

export async function getTrainingCategories(): Promise<TrainingCategory[]> {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("training_categories")
    .select("*")
    .order("order");
  return data ?? [];
}

export async function getUserCourseProgress(userId: string) {
  // Fetch completed modules for this user
  // Used to show progress bars and completion badges
}
```

---

### `lib/events.ts` & `lib/events.server.ts`

`lib/events.ts` is client-safe: the `EventCardVariant` union, `parseCardVariant` for the preview
routes' `?card=` param, and `RESERVED_EVENT_SLUGS` (currently `{"new"}`, because `app/whats-on/new/`
statically shadows `[slug]`).

`lib/events.server.ts` is `server-only` and holds everything touching the feed or Supabase:
- `getEventIndex()` — fetch + `buildEventIndex`, `revalidate: 300`
- `getFeaturedEvent()` — merges admin overrides over live feed data, applies the promote window and
  auto-expiry, and handles the feed-outage snapshot fallback
- `getActiveEventPopup()` — the same row projected for the popup; returning non-null is what
  suppresses the generic site popup

### `lib/audit.ts` / `lib/audit.server.ts` / `lib/auditAI.ts` / `lib/auditEmail.ts`

The audit log, split four ways along the lines that actually matter:

- **`lib/audit.ts`** — the vocabulary, client-safe. `AUDIT_ACTIONS` and
  `AUDIT_SECTIONS` are closed sets so the filter chips can be built from them and
  a typo can't invent a section nothing will ever match. Also the diffing
  (`diffRecords` only considers keys the caller actually sent, so a three-field
  PATCH produces a three-field diff and `updated_at` never counts as a change),
  the redaction (`sanitiseValue`), and the presentation helpers the page and the
  detail panel share.

  **Times are church time, everywhere.** `SITE_TIME_ZONE` is `Europe/London`, and
  `siteDateTime` / `siteDate` / `siteDayKey` / `siteDayBounds` all format and
  resolve against it. Rows are stored in UTC and Vercel runs in UTC, so anything
  formatted without naming a zone reads an hour early from late March to late
  October — which is exactly wrong for a record of *when* things happened. The
  zone is pinned to the church rather than the reader's device so the AI's
  answer, the list, the detail panel and the weekly email all say the same time
  as each other. The detail view names the zone on screen (`GMT+1`) because
  ambiguity there is the whole problem. `siteDayBounds` exists so a "today"
  filter covers today *here*: compared against UTC midnight, through BST it would
  quietly include the last hour of yesterday evening.

  **Nothing reaches a screen as a column name.** `fieldLabel` (columns) and
  `humanise` (values) map the schema to words — `is_published` → "Published",
  `base_price_pennies` → "Price", `one_off` → "One-off", `super_admin` →
  "Super Admin", the role labels coming from the one `ROLE_LABELS` map in
  `lib/adminRoles.ts` that the users page shares. The two maps are separate on
  purpose: `body` is the column "Content", but "body" as a *value* is just the
  word. `formatValue` tidies a value only when it is plainly an identifier
  (lowercase words joined by underscores), so emails, URLs, slugs and prose are
  never mangled.
- **`lib/audit.server.ts`** — `recordAudit()`, the only writer. Three rules it
  exists to enforce: it never throws (an audit write failing must not fail the
  thing the admin was doing), it never stores a secret, and it costs one insert —
  the actor comes from headers `middleware.ts` already set (`AUDIT_ACTOR_HEADERS`),
  so logging a change doesn't add an auth round trip to every save. `readForAudit()`
  is the "read it before you change it" helper that gives entries their before-state
  and their human label.
- **`lib/auditAI.ts`** — the tools and prompt shared by the ask box and the weekly
  report. The model never sees the whole log: `search_audit_log` and
  `count_audit_log` run real queries and return bounded slices, so answers are
  grounded in rows and a year of history doesn't need to fit in a context window.
  **Timestamps reach the model already formatted** in church time, and the prompt
  tells it to quote them verbatim. It shipped once being handed raw UTC and asked
  to "write it naturally", and spent BST answering an hour early; a model can't
  get a conversion wrong that it is never asked to do. Bare `YYYY-MM-DD` filter
  arguments are resolved through `siteDayBounds` for the same reason.
- **`lib/auditEmail.ts`** — the weekly report email. Same brand as `lib/hrEmail.ts`
  (orange rule, rounded card) but a different shape inside — a stat strip over a
  written report rather than labelled rows — so the two are deliberately not forced
  into one template. Includes a deliberately tiny markdown renderer: the output has
  to be inline-styled, table-safe HTML, which a general-purpose renderer doesn't emit.

> **Adding a section that writes to the database.** Call `recordAudit()` from the
> handler, with a `summary` written as a sentence naming the thing
> (`Added the product "Faith Hoodie" to the store`) — that sentence is what the
> search matches and the only thing the AI reads. Write it the way you'd say it:
> run enum values through `humanise()` and dates through a formatter, so a
> summary never reads `(one_off, 2026-09-14)`. `tests/unit/audit-coverage.spec.ts`
> fails the build if a mutating route under `/api/admin` neither logs nor carries an
> `audit-exempt: <why>` comment, because a log with holes in it is worse than no log:
> it teaches people to trust an answer that is silently missing the change they were
> looking for.

---

### `lib/engagement.ts` / `lib/engagement.server.ts` / `lib/botDetect.ts` / `lib/track.ts` / `lib/vercelAnalytics.server.ts` / `lib/linksSteps.ts` / `lib/useEngagementRollup.ts`

The click-analytics feature behind `/admin/analytics` — the writers and shared
vocabulary around the `engagement_events` table (see Database Schema §24),
plus the whole-site traffic panel and the client hook the page's three tabs
share. Modelled closely on the audit log, split the same way.

- **`lib/engagement.ts`** — the vocabulary, client-safe (touches neither the
  database nor `next/headers`). Closed sets so the page's filters can be chips:
  `ENGAGEMENT_SOURCES` (`redirect` / `nfc` / `links` / `links_view` / `post_view`, each with its own noun —
  "click" vs "tap" — icon and blurb), `SRC_TAGS` (`qr` / `nfc` / `print` /
  `social`, the `?s=` values that separate "scanned the flyer" from "clicked the
  post"), and `IP_CATEGORIES` (`apple_private_relay` / `vpn` / `tor` /
  `datacenter` — see Database Schema §24b; `ipCategoryLabel()` names Private
  Relay distinctly from "VPN" rather than lumping default-on iPhone privacy in
  with something that reads as suspicious). Re-exports `AUDIT_RANGES` as
  `ENGAGEMENT_RANGES` so the range chips match the audit log's exactly. Also
  the wire-format types (`EngagementRollup`, `EngagementBucket`, `TrackBeacon`)
  and the display helpers the page shares — `countryName`, `regionName` (UK
  regions read "England", not "ENG"), `referrerName` ("facebook.com" →
  "Facebook"), `compactNumber` (1200 → "1.2k").
- **`lib/engagement.server.ts`** — `server-only`. `recordEngagement()`, the only
  writer, with the same first rule as `recordAudit()`: **it never throws** — a
  failed analytics write must never break the redirect the visitor was actually
  following. `readRequestContext(headers)` reads everything off the request
  headers (Vercel geo, referrer, UA, IP, `visitor_hash`, prefetch detection) and
  returns a plain serialisable object, because the caller invokes
  `recordEngagement()` from inside `after()` where `headers()` throws — so the
  headers must be read during render and handed in. **Prefetches are dropped**
  (Next prefetches every `<Link>` in view; counting them would make the most
  linked-to slug top the chart for no reason). `visitor_hash` is warned about,
  never silently defaulted, when `ANALYTICS_HASH_SALT` is unset — an unsalted
  sha256 of an IPv4 is brute-forceable in seconds. `readCampaignParams()` pulls
  `?s=` and UTM params off a resolved `searchParams`.
- **`lib/botDetect.ts`** — the single most load-bearing piece: telling a person
  from a link-preview crawler. Dependency-free (a page of regexes, not a
  megabyte UA-parser) with the same instinct as `lib/cn.ts`. `isBot()` matches
  ~50 patterns — messaging-app preview fetchers first (WhatsApp,
  facebookexternalhit, Slack, Telegram…), then search/AI crawlers, monitors, and
  CLI agents, with generic catch-alls last; a missing UA counts as a bot.
  `detectDevice()` / `detectOs()` / `detectBrowser()` read a device off the UA,
  ordered around the fact that every browser lies (Chrome's UA contains "Safari",
  iPadOS reports as macOS, in-app Facebook/Instagram browsers claim to be both).
- **`lib/track.ts`** — client-side. `trackClick(source, targetKey, targetLabel)`
  for the two surfaces where the click happens in the page rather than as a
  server redirect (`/nfc`, `/links`). Uses `navigator.sendBeacon` (falling back
  to `fetch({ keepalive: true })`) so the report survives the navigation that
  fires it, and sends `text/plain` because `application/json` is not
  CORS-safelisted for beacons. **`redirect` is deliberately absent from
  `BeaconSource`** — a security boundary, not an oversight: shortlink numbers
  decide print spend, so they may only ever be written server-side, never from a
  browser anyone could `curl`. Stores nothing on the device — no cookie, no
  visitor id.
- **`lib/vercelAnalytics.server.ts`** — `server-only`. `fetchSitePanel(since,
  until)` wraps the Vercel Web Analytics REST API (public since May 2026) for
  the page's "Whole site" tab. Deliberately **not Google Analytics**:
  `@vercel/analytics` is already installed and already consent-gated
  (`AnalyticsGate.tsx`), so this reads data already being collected rather than
  standing up a second tracker. Returns a discriminated union —
  `{ ok: true, data }` or `{ ok: false, reason: "not-configured" | "auth" |
  "plan" | "error", message }` — because an empty chart could mean "nobody
  visited" or "the Vercel plan's reporting window doesn't reach back that far",
  and those need to read differently on screen. The five dimensions (`day`,
  `route`, `country`, `deviceType`, `referrerHostname`) are fetched with
  `Promise.allSettled`, so one dimension failing doesn't blank the rest; only
  the totals call failing takes down the whole panel. Cached via Next's fetch
  cache at `revalidate: 300`.
- **`lib/linksSteps.ts`** — client-safe. `LINKS_STEPS`, the six Next Steps
  `/links` used to hardcode. No longer what `/links` renders (that's
  `link_pages` now); kept as `fallbackMainPage()`'s content for when the
  database can't answer, and still accepted by `POST /api/track` as `links`
  targets because that fallback reports clicks against their hrefs. `links`
  clicks are otherwise keyed by `link_blocks.id`, and `links_view` rows (page
  views, keyed by `link_pages.id`) are written server-side by
  `components/links/LinkPageRoute.tsx`.
- **`lib/useEngagementRollup.ts`** — client hook. One fetch/loading/error
  effect behind every tab that reads `engagement_events`
  (`ShortLinksPanel`/`InPersonPanel`), rather than three copies of it. The
  fetch runs inside an async IIFE — including the first `setLoading(true)` —
  so every `setState` call happens inside a callback rather than synchronously
  in the effect body; a bare synchronous `setLoading(true)` at the top of the
  effect trips `eslint-plugin-react-hooks`'s `set-state-in-effect` rule on a
  component small enough for it to fully analyse (`app/admin/audit/page.tsx`
  uses the same shape but is large enough that the rule's analysis appears to
  give up on it — not a pattern worth copying).

---

### `lib/governance.server.ts`

`server-only`. The single place the site talks to either regulator, powering `/governance`.

- `getGovernanceData()` — the only public entry point. Fetches Companies House and the Charity
  Commission concurrently and returns registration details, officers, filings, trustees, five-year
  financial history and annual-return submissions, plus a `sources` flag marking each regulator
  `"live"` or `"fallback"`.
- Exports `CHARITY_NUMBER` (1119951), `COMPANY_NUMBER` (06261423), the two public register URLs, and
  the `formatRegisterDate` / `formatCurrency` helpers the section components share.

Two rules shape the implementation:

1. **Never look up by name.** Several unrelated organisations are also called "Destiny Church" —
   notably Scottish charity SC017898, "Destiny Church Trust". Every request is a direct lookup by the
   hardcoded number, and each response is checked to confirm the number returned matches the number
   requested. A mismatch is discarded and the section falls back, so a wrong-entity record can never
   reach the page. The same warning lives in `lib/siteKnowledge.ts` and `lib/smartSearch/tools.ts`.
2. **Never throw.** Same contract as `lib/events.server.ts`: a missing key, timeout, non-OK status or
   malformed payload resolves to `null`, and the page renders a stored snapshot instead of 500-ing.
   The two regulators degrade independently — a Companies House outage leaves charity data live.

Auth differs per regulator: Companies House uses HTTP Basic with the API key as the username and a
blank password; the Charity Commission uses an `Ocp-Apim-Subscription-Key` header. Charity Commission
responses are read through a case- and underscore-insensitive `field()` helper because their payload
casing has shifted between endpoint revisions and the full schema sits behind the developer-portal
login — a casing change upstream degrades one field rather than the whole section.

Caching is weekly (`revalidate: 604800` on every fetch, matching the page), which keeps both keys far
inside their rate limits (Companies House allows 600 requests per 5 minutes).

### `lib/jobs.ts` & `lib/hr.ts`

Similar patterns for job listings and HR management. `lib/hr.ts` also carries the
shared HR types (`Staff`, `LeaveRequest`, …), the `dayCount()` / `fullName()` /
`formatDate()` helpers and the `LEAVE_TYPE_LABELS` / `REVIEW_TYPE_LABELS` label
maps used by both the admin UI and the notification emails.

### `lib/staffPortalAuth.ts`

`server-only`. The authorisation boundary for the staff self-service portal
(`/portal`, `/api/portal/*`) — deliberately separate from the admin RBAC in
`lib/adminRoles.ts`. A portal user's identity is "does this auth user have a
linked `hr_staff` row", **not** an access-level boolean, and must never become
one: conflating it with `admin_roles` would let "can see my own payslip" leak
into "can manage HR".

- `isLinkedToStaff(supabase, authUserId)` — cheap boolean for `middleware.ts`.
- `readPortalUser()` — returns `{ userId, staff }` or `null`; every `/api/portal/*`
  handler calls it (never trusting middleware) and scopes every query to
  `staff.id`, never to a client-supplied id.
- `resolvePostLoginPath(supabase, userId)` — used by `adminSignIn` to route an
  admin to `/admin`, a linked-but-non-admin staff member to `/portal`, else `null`.

### `lib/hrEmail.ts`

`server-only`. HR notification emails via Resend — leave requested, leave
decision, and the review-reminder digest — over one shared badge/heading/rows/CTA
card template (generalised from the job-application email in `app/jobs/actions.ts`).
Sends to `HR_NOTIFICATIONS_EMAIL` (falling back to the recruitment inbox). Called
from `/api/portal/leave`, the admin leave routes, and `/api/cron/hr-review-reminders`.

### `lib/designTickets.ts` / `lib/designTickets.server.ts`

The design request queue. `designTickets.ts` is **client-safe** — both admin
pages are `"use client"` and the requester's tracker renders the same labels —
so it holds only the vocabulary and the rules: status/category/priority types,
`DESIGN_STATUS_LABELS` / `_TONE` / `_BLURB` (the last being what the *requester*
is told a status means, as opposed to the shorthand people who live in the queue
read), `ticketRef()` → `"DT-0007"`, and `canTransition(from, to, actor)`.

`canTransition` is the whole workflow, and it is checked twice: once by the UI to
decide which buttons exist, once by `applyTransition` to decide whether to honour
a POST. Only the second is a guarantee. `tests/unit/design-tickets.spec.ts` pins
the matrix — in particular that a requester can never reach `delivered`, which
would send a "your files are ready" email for a ticket with no files.

`designTickets.server.ts` is `server-only` and holds:

- **`applyTransition()`** — the single writer of `design_tickets.status`. It
  re-reads the row rather than trusting a status the caller passed, checks
  `canTransition`, applies the side effects (assignee on claim, `revision + 1` on
  a change request, `delivered_at`/`closed_at`), writes the event row, and
  conditions the UPDATE on the status it read so a second designer clicking in
  another tab gets a clean 409 instead of silently winning. It also enforces the
  two rules the UI can only suggest: no delivering without a file at the current
  revision, and no change request without a note or past `MAX_CHANGE_REQUESTS`.
- **`resolveRequesterIdentity()`** — priority, verification and the staff link,
  derived from the session cookie and an `hr_staff` lookup, **never** from the
  submitted form. Fast-track means a linked `hr_staff` row (this codebase's own
  definition of "staff", read rather than folded into `admin_roles`), or failing
  that any admin role — which covers a designer with a login and no HR record,
  whose requests would otherwise queue behind the public. A signed-out staff
  address is soft-linked by email so `/portal` stays complete, but is *not*
  fast-tracked and *not* blocked: a domain proves nothing, so refusing it would
  buy no safety while turning away a real request. When a signed-in user has a
  linked staff row, their stored email is overwritten with the staff record's —
  otherwise someone could aim their own tracking link at another inbox.
- **`requesterView()`** — the hand-built response for both requester surfaces.
  Deliberately not a `select("*")` passthrough: the defence against leaking the
  next column added to the table is that this function must be edited for a field
  to become visible.
- **`DESIGN_DELIVERABLES_BUCKET`** (`"design-deliverables"`) and
  **`deleteDeliverableStorage()`** — the storage constant shared by the upload
  and download routes, and the one helper that knows how to free a deliverable's
  bytes by `storage_kind`: remove the object from the Supabase bucket for a
  `'supabase'` row, delete the asset for a legacy `'playbook'` row, and no-op a
  `'link'` row (nothing of ours to delete). Used by the delete route and the
  purge cron so the cleanup logic lives in exactly one place.

### `lib/playbook.server.ts`

The Playbook (dev.playbook.com) DAM client. It used to be the delivery mechanism
for design deliverables, but Playbook's upload endpoint sends no CORS headers,
which silently blocked every direct browser upload — so uploads moved to Supabase
Storage (image/PDF) or a pasted share link (video), and this module now only
mints signed **download** URLs for the legacy Playbook-backed rows that predate
the switch (`getTemporaryDisplayUrl`). `lib/directUpload.ts`, the browser-side
resumable-upload half, was deleted with the change: nothing PUTs straight to
Playbook any more.

The file was itself deleted with the `/media` gallery in `e7d7687` and restored
here, trimmed: the board-picker reads (`listBoards`, `listBoardAssets`,
`searchAssets`) have no counterpart in this feature, and **`requestPermalink` /
`ensurePermalink` were left out on purpose.**

That omission is load-bearing. Playbook offers two URL lifetimes, and only one
suits this feature: `display_url` is signed and expires in ~24h, while
`permalink` is permanent but **plan-capped (Pro = 1,000 for this org)**. A design
deliverable is only ever fetched by someone following a fresh link from their own
ticket, so it never needs a permanent URL, and spending a finite permalink on one
would be waste. `tests/unit/design-access.spec.ts` fails the build if any route
in the module reaches for one, and asserts this file exports no way to.

The legacy "Design Tickets" Playbook board still exists for the rows
minted before the switch, cached per-ticket in `playbook_board_token`. No new
Playbook assets are created, so this is history rather than an active write path.

### `lib/emailCard.ts` / `lib/designEmail.ts`

`server-only`. `emailCard.ts` is the one transactional card — orange rule, badge,
heading, intro, label/value rows, optional CTA — extracted verbatim from
`lib/hrEmail.ts` when the design queue became the fifth trigger on top of it.

`designEmail.ts` holds the design senders: request received (the only place a
share token is ever emailed), the new-request alert, claimed, delivered, changes
requested, closed and cancelled.

**Team notifications are addressed by role, not by config.** `designRecipients()`
reads every `admin_roles` row holding **both** `design_admin` and `super_admin`
on each send — the two together, deliberately, not either alone. A design admin
who isn't also trusted with everything else doesn't get the mail; a super admin
who hasn't specifically been given the design role doesn't either. Granting both
on `/admin/users` is all it takes to put someone in the loop — a second, manual
step to also add their address is exactly the step that doesn't get done, and the
failure is silent. `DESIGN_NOTIFICATIONS_EMAIL` survives only as a fallback for
when nobody qualifies, so an empty result degrades to "someone still gets it"
rather than "requests quietly stop being announced".

A change request also reaches the assignee even if they've since lost either
role — they still want to hear that the thing they were working on has come back
— which
is why recipients go through `uniqueEmails()` (`lib/designTickets.ts`). It
deduplicates case-insensitively and drops blanks: the assignee is usually already
on the team list, `admin_roles.email` is nullable, and an empty recipient makes
Resend reject the whole send. Two rules hold throughout: every send is
fire-and-forget in a `try/catch` at the call site, so a Resend outage can never
turn into a failed claim or a rejected delivery; and **a deliverable's URL is
never in an email** — signed URLs expire, so a link mailed on Tuesday is broken by
Thursday and reads as lost work. Emails link to the tracking page, which mints a
fresh URL per click.

---

### D1 Admin — the Mac app (`apps/d1-admin`)

Destiny One for leaders and admins on macOS, built from the design canvas "The One App — Mac".
Tauri 2 (Rust shell, `src-tauri/`) around a React + Vite UI (`src/`). Its own npm project, like the
Expo app; imports `@destiny/shared` through a `file:` link.

**Who can use it.** After sign-in it calls `GET /api/app/v1/one/me` and
`GET /api/admin/destiny-one/whoami`. Leaders (any `D1LeaderRole`) and anyone with an admin role get in;
anyone else sees "use the phone app". An admin whose Destiny One account isn't active gets in without
Messages (`chat: false` on the ready session, which also turns off the chat queries and Realtime). The Admin
area is filtered by role: Destiny One Admin → Access
requests, People, Invites, Communities, Feedback, App settings; Safeguarding Admin → Reports, Paused
groups, Audit log. Leaders get chat and can manage groups they lead. Every route still checks for itself.

**Areas** (`src/lib/areas.ts`, `components/Rail.tsx`, `components/AreaSidebar.tsx`). A rail down the left: Today,
Messages, Church, Website, Store, Team, Admin, each shown only if a role opens something in it. `areas.ts`
lists every section with its role (keep in step with `lib/adminNav.ts`), named by its address on the website.

**The website's admin, in the app.** `features/site/pages.tsx` maps each address to its page: `features/church`
(Watch, What's on), `website` (Posts, Sermons, Training, Courses, Announcements, Links, NFC, Redirects, Song
requests, Talent show, Analytics, Status, Refresh), `store` (Orders, Products, Hero), `team` (Design, HR) and
`system` (Users, Audit log, Help). `openSite(href)` turns any admin link (a notification, a search result, a
schedule entry) into the page and the thing to open in it, and only falls back to the browser for an address
the app has no page for. To add a section: a page, a line in `pages.tsx` and `areas.ts`, and its API in
`lib/desktopApi.ts`.
- `src/lib/site.ts` talks to `/api/admin/*`: `useSite` reads, `useSiteFresh` reads something about to be edited,
  `send(method, path, body, confirm?)` changes it and refreshes what's shown, `upload` sends a file. Pass
  `confirm` for anything that deletes or changes who has access, so Touch ID is asked for.
- `components/kit.tsx` has `Resource` (the list, search, tabs, side panel and forms most sections are made of),
  `components/form.tsx` the fields, `components/Prose.tsx` the writing editor. It keeps website blocks in a page
  untouched and shows them as boxes. `useUnsaved` in `lib/nav.ts` is why leaving a changed form asks first.
- Files shared with the website are imported as `@web/…` (link themes, course and role names, audit labels,
  status components, help videos). CI installs only this folder's packages, so import only files that need
  nothing from the website's `node_modules` (`zod` is aliased to this app's own).
- **Search** (Cmd-K, `features/search/Palette.tsx`): pages, quick actions, `/api/admin/search`, messages and
  DestinyAI. HR and safeguarding records are never in it.

**Today, Inbox and Schedule** (`src/features/today/`, data in `src/lib/siteData.ts`) read the website's
`/api/admin/{dashboard,health,notifications,schedule}` with the bearer token, plus church
events from `/api/app/v1/one/events`. `useWaiting` (`src/lib/waiting.ts`) counts what's waiting once for the rail's
dots, the sidebars and Today. Days are London days.

**Touch ID** (`src/lib/locks.ts`). The app opens straight in. Touch ID or the Mac's password is asked for by:
chats the person locks (padlock in the chat header; contents are also hidden from the list, Today, search,
banners and the menu bar), Reports and the Safeguarding log, and sensitive actions. Actions are wrapped in
`src/lib/api.ts` (`protect`), so a new button can't skip the check; add new destructive calls there. Escalating a
report is left out on purpose. One confirmation covers actions for 2 minutes, and everything locks again
after 2 minutes away or on sign-out. Choices live in this Mac's preferences: this protects an open Mac and
isn't a permission.

**How it talks to the backend.**
- Chat: `createDestinyOneClient` (`/api/app/v1/one/*`), exactly as the phone app.
- Admin: `createDestinyOneAdminClient` (`/api/admin/destiny-one/*`) with the Supabase token as a bearer
  (see "Destiny One admin API").
- Both go through Tauri's HTTP plugin (`src/lib/native.ts` `apiFetch`), so the website needs no CORS and
  the token can only reach hosts in `src-tauri/capabilities/default.json`.
- Supabase is used only for auth and Realtime; the session is stored in the macOS Keychain
  (`keychain_*` commands in `src-tauri/src/lib.rs`).

**Native pieces** (`src-tauri/src/lib.rs`): Touch ID / Mac password (`touch_id.rs`,
LocalAuthentication, see "Touch ID" above); a menu bar item with a count and a popover window
(`menubar.html` → `src/menubar/`); closing the window hides it so notifications keep coming; open at
login (autostart plugin, starts hidden). The popover holds no session: the main window sends it state
and acts for it over Tauri events (`src/lib/menubarTypes.ts`, `src/lib/live.ts`).

**Notifications** (`src/lib/live.ts`) only while the app or its menu bar item is running — no APNs.
New messages come over Realtime (same hub as the phone app, `src/lib/realtime.ts`); reports and access
requests refresh on a timer (1 and 2 minutes). Banners respect mute, "Show message previews" and
"Pause notifications for 1 hour".

**Keyboard and menus** (`src/lib/shortcuts.ts`, `src/components/Floating.tsx`, `ContextMenu.tsx`,
`EmojiPicker.tsx`). One window-level key listener holds the shortcuts (Cmd-K search everything, Cmd-0 Today, Cmd-N new group,
Cmd-1 to 9 open the Nth chat in sidebar order via `orderedGroups`, Option-Up/Down previous or next chat,
Cmd-I group info, Cmd-comma settings, Cmd-slash lists them); the list shown in the shortcuts sheet is the
same `SHORTCUTS` array, so the two can't drift. Right-clicking a message opens `ContextMenu` (quick
reactions, Reply, Copy text, Open file, Report, Delete). `Floating` is the shared popover: it opens at a
point, clamps itself inside the window, and closes on Escape, outside click, page scroll or blur. The
emoji picker is a curated list in `src/lib/emoji.ts` (no dependency) and serves both reactions and the
message box; reactions accept any emoji (the API only limits length to 16 characters).

**Composing** (`src/features/chat/Conversation.tsx`, `Sheets.tsx`). The message box takes up to 10 files at
once (dropped, pasted or picked): each goes as its own message, the text and reply with the first, and
sent files leave the tray one by one so a failure keeps only what's left. Typing `@` suggests the other
members of the group (`mentionQuery` / `mentionSuggestions` from `@destiny/shared`); on send,
`findMentions` turns the names into ids for the API, and `mentionSegments` draws them bold. The plus
button offers files or a poll (`validatePoll` rules, sent with `poll` on `api.send`); polls in the list
are tappable and update at once (`castVote`, undone if the server refuses). "Forward" in the right-click
menu opens a sheet to pick up to 5 chats (`api.forward`; polls and deleted messages can't be forwarded).

**DestinyAI** (`src/lib/assistantStream.ts`, `features/chat/AssistantStreaming.tsx`). The assistant chat belongs
to no community, so it comes from `api.assistant()` (`useAssistant`) and sits at the top of the sidebar; the
realtime hub joins its channel with the other groups. While it answers, the server broadcasts
`assistant_status` (what it's doing) and `assistant_delta` (the text so far); `applyEvent` feeds the
in-memory stream and the chat draws it as a bubble (dots and a label, then the words with a blinking bar).
The finished `message` event from `DESTINY_AI_ID` clears it. Nothing is stored. The chat is text-only (no
files, polls or mentions) and has no group info pane.

**Look (liquid glass).** The main window is transparent with a native window effect
(`tauri.conf.json` → `windowEffects`: `liquidGlassRegular`, falling back to the `sidebar`
vibrancy material before macOS 26). The sidebar (`.side`) sits straight on that glass and
the page floats beside it as one rounded `.panel` (the group inspector sits inside it).
Menus, sheets, the message hover bar, the mention list and the composer use the CSS
`.glass` / `.glass-pop` classes in `src/styles.css` (backdrop blur, bright top rim, soft
shadow; solid again under Reduce Transparency). `main.tsx` adds `html.native` inside Tauri
so the page background turns clear; in a browser (`npm run dev`) a soft gradient stands in.
The Light / Dark choice in Settings is also passed to the window (`setWindowTheme` in
`lib/native.ts`), so the native glass matches the page. The menu bar popover's window is
content-sized, so it keeps a solid fill with the glass rim (`.menubar-pop`).

**Building.** `npm run tauri:dev` / `npm run tauri:build` on a Mac (Rust + Xcode command line tools).
The build is universal (Apple silicon and Intel) and goes out as a `.dmg` on GitHub releases, tagged
`d1-admin-v<version>` and built by hand. It's ad-hoc signed (`signingIdentity: "-"`), which stops macOS
calling a download "damaged", but not notarised, so the first open goes through System Settings >
Privacy & Security. The DMG's install window is drawn in `src-tauri/dmg/background.html`
(`npm run dmg:background` renders it to `background.tiff`). See `apps/d1-admin/README.md`.

### Destiny One app — look and feel (`apps/destiny-one/src`)

Polished to Apple's Human Interface Guidelines. The pieces, and why they exist:

- **Storage and data** (Profile → Storage and data, `src/app/storage-data.tsx`), modelled on
  WhatsApp's screen. All personal to the phone (`src/state/dataSettings.ts`, AsyncStorage
  `d1.data.v1`). Sections:
  - *Free up storage* (`src/app/storage.tsx`, `src/lib/storage.ts`): size of the app's cache
    folder (downloaded photos, voice messages, opened files, photos prepared for sending) and of
    the saved-messages cache, free space on the phone, and **Clear downloaded media**. Files
    written in the last 10 minutes are kept, in case one is still uploading. Downloaded podcast
    episodes (`src/lib/podcastDownloads.ts`, in the documents folder, so clearing media leaves them)
    are listed with their sizes, to remove one by one or all at once. Each has a small `.json` beside
    it holding its title, so the list has names offline.
  - *Network usage* (`src/app/network-usage.tsx`, `src/state/networkUsage.ts`, `d1.usage.v1`):
    media sent and received per kind (photos, voice messages, documents) and Wi-Fi vs mobile
    data, since the last reset. Counted by the app from attachment sizes (uploads in
    `upload.ts`, first loads via `noteLoaded`, file downloads in `media.ts`); phones don't
    expose per-app counters to Expo Go apps.
  - *Upload quality* (Standard or HD, default Standard): `cleanImage(…, { quality })` scales chat photos
    to 1280px / JPEG 0.7 or 2048px / JPEG 0.85. Avatars and group icons always use HD.
  - *Media auto-download* for Photos and Voice messages (Never / Wi-Fi / Wi-Fi and mobile data;
    defaults: photos always, voice on Wi-Fi), plus reset. A photo that shouldn't load shows a
    download button with its size; a voice message that should is fetched ahead
    (`player.replace` on mount), otherwise it loads on play as before. Own media and anything
    loaded once (`d1.data.downloaded.v1`, last 3000 ids) always shows. The connection type comes
    from `expo-network` (`src/lib/network.ts`, one listener for the app; unknown counts as mobile).
  - Left out on purpose: "use less data for calls" (no calls), proxy, auto-download *quality*
    (the server keeps one copy of each photo) and video (not an attachment type).

- **Personal appearance** (Profile → Appearance, `src/app/appearance.tsx`). Each person picks the
  colour of the messages *they send* and a conversation wallpaper (a pattern, a stock photo, or
  their own photo). Kept on the phone only (`src/state/appearance.ts`, AsyncStorage,
  `d1.appearance.v1`: `wallpaper`, `dim`, `blur`, `customFile`), so it changes nothing for anyone
  else. `useTheme()` (`src/theme/tokens.ts`) folds the choice in as `t.send`, `t.onSend`,
  `t.onSendCard` and `t.wall`, so bubbles, the send button, poll bars and the message-actions
  preview all follow it.
  The screen (redesigned 2026-10-29) leads with a live preview drawn like a real chat (Liquid Glass
  header and message box over the wallpaper; a new wallpaper cross-fades in and settles, a new send
  colour pops the sent bubbles), then Theme (four little phones drawn in code,
  `ThemeModePicker` in `src/components/AppearancePicker.tsx`), the
  send colours, and the wallpapers as a Photos / Patterns segmented control over a phone-shaped
  grid (3 across, 5 on a wide screen). Selection is a ring that springs onto the choice plus a tick
  (`SelectRing`, `Tick`). Removing your photo and Reset ask first.
- **App icon** (Profile → App icon, `src/app/app-icon.tsx`). Thirteen choices: the original and twelve
  where the same mark is made of something else (Fluffy, Stitched, Glitter, Knitted, Daisies, Sequins,
  Sprinkles, Wood, Mosaic, Bricks, Autumn, Beads). The mark's shape, folds, size and position never
  change, so it's always recognisably the church's. The phone keeps the choice, not us
  (`src/state/appIcon.ts` asks it), so it's per phone, not per account.
  - Native side: `expo-alternate-app-icons` (pinned), set up in `app.json`. **Icons are built into the
    app**, so adding or changing one needs a new store build. On iPhone it's Apple's
    `setAlternateIconName`, which always shows its own "You have changed the icon" alert. On Android
    each icon is an `activity-alias`, and the launcher can take a few seconds to catch up.
  - The module is looked up optionally: a build without it hides the row rather than crashing.
  - To add one: put a 1024 SVG in `assets/app-icons/source`, run `node scripts/make-app-icons.mjs`
    (writes the iPhone, Android and preview images), then add it to `app.json`, `src/lib/appIcons.ts`
    and `src/theme/appIconFiles.ts`. `tests/unit/destiny-one-app-icons.spec.ts` fails until they all
    agree. Never rename one that has shipped: phones using it would lose it.
- **The choices are a curated list, not a colour picker** (`src/theme/appearance.ts`, pure data, no
  React Native). A free picker can't promise legibility. Every send colour is chosen so its text is
  at least 4.5:1 and the bubble is at least 3:1 against the page and every wallpaper, in light and
  dark; every wallpaper keeps body text at 7:1 and timestamps at 4.5:1. `tests/unit/destiny-one-appearance.spec.ts`
  checks every combination, so adding a colour or wallpaper that fails turns the tests red. The
  default light send colour is a deeper orange (`#BF5200`, white text) because the brand orange
  (`#F58021`) is only 2.6:1 against white. Dark mode also uses white text, on a deep orange
  (`#C25400`, 4.6:1); the Contours and Waves dark line colours were darkened a touch so that bubble
  still clears 3:1 against every wallpaper.
- **Wallpapers** (`src/components/Wallpaper.tsx`) are drawn in code with `react-native-svg`
  (gradient, hills, dots, contours, sunburst, waves), not shipped as photos: sharp at any size,
  near-zero weight, and each has light and dark colours. Applied to conversations only; list and
  settings screens stay plain so text is always on a known background.
- **Photo wallpapers** are never uploaded and never touch Supabase. Two sources: ten stock photos
  shipped in `assets/wallpapers/` (Unsplash licence, free to use, no credit required; 1290x2796
  crops, the Pro Max screen at full resolution, with a 450x975 `-thumb` each sized for the
  3-across picker grid at 3x, so the picker doesn't decode ten full-size images; about 6.3 MB
  added to the app; source photo ids are listed in `photoWallpapers.ts`; wired up in `src/theme/photoWallpapers.ts`, ids are `photo:<key>`), and
  the person's own photo (`src/lib/customWallpaper.ts`): picked with `expo-image-picker`,
  re-encoded with `expo-image-manipulator` (shorter side 1200 px, JPEG 0.75, which also strips GPS
  and other metadata), then copied into the app's documents folder with `expo-file-system` as
  `wallpaper-<timestamp>.jpg`. Only that file *name* is remembered, because iOS can move the
  app's folder between updates; the path is rebuilt from `Paths.document` each time, and a missing
  file falls back to plain. Nothing to moderate, so none of the Apple 1.2 user-generated-content
  duties apply (sharing a wallpaper with other members would change that).
  A photo can't be contrast-checked like a gradient, so it is made safe two ways. The **Dim** slider
  (0 to 90%, labelled **Fade** in light mode) lays the page colour over the photo, so in dark mode it
  darkens and in light mode it lightens; the **Blur** setting (`Image.blurRadius`, up to 24) softens
  detail. And everything that would sit bare on a photo (times, sender names, the day and "New
  messages" dividers, "This message was deleted", the empty state) goes on a chip in the page colour
  at 90% opacity (`photoChip()` in `MessageBubble.tsx`, `PHOTO_CHIP_ALPHA`). The unit tests check
  that chip against pure black and pure white behind it in both modes (7:1 body, 4.5:1 muted).
  Blur is an on/off switch (`BLUR_ON` in `src/app/appearance.tsx`), not a slider: a dragged slider
  fought the swipe-back gesture. Stored values stay numeric. `Backdrop` (`Wallpaper.tsx`) draws
  whichever wallpaper is active and is used by the chat and the live preview.
- **Three looks: Light, Dark, True dark** (Settings > Appearance > Theme; `ThemeMode` is `system | light | dark | black`). **Dark** is a warm tint of the brand orange (`#1A110A` page, `#26190F` cards). **True dark** (`black`) is near-black and neutral (`#0B0B0C` page, `#151517` cards, `#1C1C1F`/`#28282C` fills), deliberately not pure `#000` (harsh against white text); surfaces step up in small even lightness steps. True dark is a dark scheme to the phone (`applyMode`), so System still maps a dark phone to warm Dark. Page colours live in `PAGE_BG`; each wallpaper has `light`/`dark`/`black` tones and send colours reuse their `dark` tone for `black`, all covered by the contrast tests. The splash screen stays warm (it can't know the mode). **OLED black easter egg:** tapping the True dark tile 10 times in a row (each within 1.5s) toggles the persisted `oled` flag in `Appearance`; with `mode === "black"` and `oled`, `useTheme` uses `oledDark` (pure `#000` page, slightly lifted cards). Not advertised in the UI.
- **Bubbles** (`MessageBubble.tsx`) join in runs (the corner facing the sender flattens between
  neighbours) and the last one in a run gets a small curved tail. The time shows once per run.
- **Ticks** (`SentLine` in `MessageBubble.tsx`, rules in `src/lib/sendStatus.ts`): beside the time under my own
  messages. Nothing for the first second of sending (so quick sends don't flicker), then a clock; two grey ticks
  once our server has it; two orange ticks once **everyone** who was there and shares read receipts has read it;
  an alert icon with "Not sent. Tap to retry." if it failed. Grey means "Sent" and is never called "Delivered":
  nothing tells us a message reached a phone. With my own receipts off, ticks stay grey.
  In my own DestinyAI chat everything up to its latest answer counts as read (`answeredMark`), whatever my receipts setting.
- **Pull to refresh** lists (Chats, Upcoming events) use `useSettleList` (`src/lib/useSettleList.ts`): iOS leaves the
  spinner's gap open if you go to another screen mid-refresh, so the list goes back to the top when you return.
- **Gestures** (`src/components/Swipe.tsx`): swipe a message left to reply (`SwipeToReply`, left as in Telegram so it can never clash with swipe-back);
  swipe a chat row left for More and Archive, or right for Read/Unread and Pin (`SwipeActions`, `leading` for the right-swipe side). Both track the finger 1:1, rubber-band
  at the edge, and spring on from the release velocity; `SwipeActions` snaps using where the flick
  was heading (`project()`), and only one row is open at a time. Plain `PanResponder` + `Animated`,
  no extra native module. Long-press still opens the actions sheet, which springs up from the message's side.
- **Chat peek** (`(tabs)/chats/index.tsx` `ChatRow`): press and hold a chat in the list to preview it,
  as in WhatsApp. It uses expo-router's native `Link.Preview` / `Link.Menu` (a UIKit context menu)
  with Mark as read (or unread) / Pin / Mute / Group info underneath; tapping the preview opens the chat. The
  conversation screen checks `useIsPreview()` and renders read-only in the peek: no read receipt,
  no `setOpenGroup`, no composer or header buttons, no receive haptic, no notification prompt.
  expo-router reuses one native preview view per row, and UIKit crashed the app if the row was held
  again before the last preview had finished closing (fixed in 0.23.14). The fix is
  `patches/expo-router+58.0.23.patch`, applied by `patch-package` on `npm install` (`postinstall`).
  When upgrading expo-router, check whether Expo has fixed `PreviewViewController` in
  `LinkPreviewNativeView.swift`; if so delete the patch, otherwise recreate it with
  `npx patch-package expo-router`.
- **Chat list actions** (0.16, `src/lib/chatActions.ts`): Read, Unread, Mute, Pin and Read all, shared by the
  swipe actions, the peek menu, the More sheet and Select mode. **More** opens `app/chat-options.tsx`, a
  form sheet like WhatsApp's (Mute, Group info, Lock chat, Add to Favourites, Pin, Mark as read/unread,
  then Leave group and Delete chat). The **...**
  button top left of Chats offers **Select chats** (tick several, then Read/Unread or Archive them from a
  bar above the tab bar) and **Read all**; the **+** (New group, leaders) is orange.
  **Pin** and **Mark as unread** are kept on the phone only (`src/state/chatPrefs.ts`, AsyncStorage, per
  member, wiped on sign-out), so they only follow you to an iPhone set up from a backup. Pinned chats sit under
  Announcements in their community card (`orderedGroups(c, pinned)`), at most 3 per community (a fourth
  unpins the oldest). A chat marked unread shows an orange dot, counts on the Chats tab badge and in
  the Unread filter, and clears when opened or marked read.
  **Favourites** get their own filter chip on Chats. **Lock chat** (`src/state/chatLock.ts`,
  `components/ChatLockGate.tsx`): opening a locked chat, from anywhere, asks for Face ID / Touch ID or the
  passcode, and it stays open until the app goes to the background (a chat left on screen locks again too, 0.19.2). Every screen that shows a chat's content is wrapped in `withChatLock`, so a new one must be too (0.21); its row shows "Locked chat" with no
  preview or draft, and it has no peek. Locking and unlocking also ask first. The lock is stored on the
  server (`d1_group_members.locked_at`, `POST groups/[id]/lock`), so it follows the member to another phone,
  and `push.server.ts` still notifies them but with "New message" under the group name instead of the
  sender and text (a mention too; muting still wins). **Delete chat** (ordinary groups only): hides the chat and forgets its saved messages,
  media and downloads on this phone (`forgetChatLocally`) without leaving the group; it reappears when a
  newer message arrives (`isDeletedChat`). There's no server-side delete, so reopening it loads its history again.
  Favourites and deleted chats are phone-only, in `chatPrefs` with the pins.
- **Progressive blur** (`src/components/ScrollEdgeBlur.tsx`, `expo-blur`): Chats, Church and Profile blur
  content scrolling under the status bar and header buttons, strongest at the top and easing out
  below the bar, with a small centred title once the large one has scrolled away. expo-blur has no
  masked blur, so it stacks four `BlurView` bands of falling height over a background gradient; it
  fades in over the first 16pt of scroll so the resting screen is unchanged. Android gets the gradient
  only. On Chats the header buttons now stay fixed over the list instead of scrolling with it.
- **Morphing top buttons** (`src/components/TopButtons.tsx`, `src/state/topButtons.ts`): the round buttons along the top are
  drawn once, above the navigator, so they stay while pages slide under them. On iOS 26 every full screen shares them
  (0.24.1): one SwiftUI bar from the local Expo module `modules/glass-header`, a `GlassEffectContainer` whose groups keep
  their glass IDs from page to page, so symbols replace each other, a pill splits or closes up, and new buttons grow out of
  their neighbour. Back is a UIKit glass button, because on Chats the same button opens a menu. A page says what it wants
  with `<HeaderButtons right={…}>` (`FloatingBack` and `ChurchPage`'s `corner` use it), keyed by its route. Where the
  shared bar can't show, `HeaderButtons` draws its own in the same place: Android, older iPhones, half of a split view, and
  anything on or over a sheet, which iOS puts in a layer above the whole app. `src/lib/sheetScreens.ts` lists the sheets;
  a unit test fails if one is added to `app/_layout.tsx` and not there. Elsewhere only Chats and a chat share theirs,
  cross-fading our icons. They change as soon as a page starts to be swiped or dragged away, and change back if it's let
  go of (`setLeaving`, from the root stack's `screenListeners`, 0.24.2): the stack itself only drops the page once the
  animation has settled.
- **Zoom from cards into pages** (`src/components/Zoom.tsx`, 0.24.2, iOS 18 and later; elsewhere the page opens the usual way):
  Apple's own zoom, through expo-router's `Link.AppleZoom` (still marked alpha). `<ZoomLink href>` hands its child an `open`
  function, `<ZoomFrom radius background>` goes round what grows, and `<ZoomTo>` round the same picture on the page. Used by
  sermons (the picture becomes the player, which shows that picture until YouTube has loaded), events, notes, the New note
  button and a sermon's "My notes" card. Event cards in chats still slide. Don't use `Link asChild` round a `Pressable`
  directly: it drops style functions and calls the button a link to VoiceOver. A note that moved to another group while it was open has no row to
  go back to, so it fades to the middle. The note editor stops being editable while its page is leaving, or the swipe counts
  as a tap and brings up the keyboard.
  `patches/react-native-screens+4.30.0.patch` lets a push or pop interrupt a zoom. Without it, a card tapped just after closing
  another waits about a second (expo/expo issue 42797). Check it again when upgrading react-native-screens.
- **Haptics** (`src/lib/haptics.ts`, `expo-haptics`), always tied to an action: tab and filter
  changes, primary buttons, each code digit, sending, a message arriving while the chat is open,
  reacting, poll votes, a gesture reaching its threshold, opening the message menu, pull to
  refresh, a warning when a destructive confirm dialog opens, success when a form goes through,
  and an error with every new `FormError`. Never on scroll.
- **Emoji** (`src/components/Emoji.tsx`): renders an emoji at 1.4x and shrinks it with a static transform, so ancestor scale animations (press-grow, spring overshoot) do not stretch the emoji bitmap and blur it. Use it for any emoji inside an animated view.
- **Motion** (`src/components/Motion.tsx`): shared spring primitives on RN `Animated` with the
  native driver (no Reanimated, so no new binary). `PressableScale` shrinks under the finger and
  springs back (`holdMs` makes a long-press target squeeze over the delay, used by bubbles);
  `Appear` springs content in on mount (`once` keys stop recycled list cells from re-entering);
  `Pop` bounces on a value change (unread badges, reaction counts, code digits); `Shake` for a
  "no" (form errors, a wrong code); `animateLayout()` for filter changes. Bubbles that arrive
  while the chat is open spring in (sent ones rise from the composer, received ones from the
  sender's side); poll bars spring to their new share; confirm dialogs spring in. All of it
  drops the movement under Reduce Motion.
- **Easter eggs** (`src/components/EasterEggs.tsx`): purely cosmetic hidden touches (App Store
  guideline 2.3.1, listed in the App Review notes). Holding your picture on Profile shows Psalm
  139:14; the Chats title gets a line on Easter Day, Pentecost and Christmas Day (Easter worked
  out on the phone with the Anonymous Gregorian algorithm). No server calls, no unlocked features.
- **Text size**: chrome text (tab labels, chips, badges, reactions) caps its scaling with
  `maxFontSizeMultiplier` and controls use `minHeight`, so large Dynamic Type sizes grow the
  layout instead of clipping it. Body text scales freely.
- **Pressed states** respond on touch-down with a small spring scale (`PressableScale`), not just an opacity change.

### `lib/destinyOne/*` — Destiny One backend

`storeLinks.ts` — `IOS_STORE_URL` / `ANDROID_STORE_URL` (env `D1_IOS_STORE_URL`, default TestFlight;
`D1_ANDROID_STORE_URL`, default the `uk.destinytees.one` Play listing) for the app's update prompt
(`/one/config`), and `webStoreLinks()` for the `/app` page, which only returns links that were set
on purpose (https), so the website never links to TestFlight or an unpublished listing.

Part 2 additions: `onboarding.ts` (pure: `onboardingState`, `ONBOARDING_MESSAGES`,
`adultOnForDecision` — turns an admin's adult/under-18 choice + optional DOB into `adult_on`, and
refuses a mismatch), `settings.server.ts` (`getSettings`, `retentionDays`), `adminData.server.ts`
(admin reads: members with email, groups with counts, community/group people, invites),
`adminTypes.ts` + `adminClient.ts` (client-safe shapes and `adminSend` for the admin pages),
`inviteEmail.server.ts`. `identity.server.ts` now exports `onboardMember`, `submitAccessRequest`
and a ChurchSuite-only `resyncMember`.

- `http.ts` — `oneJson`/`oneError`/`OneError`, `oneRoute` (turns a thrown `OneError` into the error
  response), `fromDbError` (maps the SQL functions' SQLSTATEs: `P0001` → 422 `rule_violation`, `42501` →
  403, `P0002` → 404; anything else is logged and reported generically), `readBody` (zod), `limit`
  (per-member `lib/rateLimit.ts` wrapper).
- `auth.server.ts` — `authenticate` (Bearer → Supabase user), `requireMember` (the three gates), `toMe`.
- **Message encryption** — `sealing.ts` (pure, unit-tested in `tests/unit/destiny-one-sealing.spec.ts`)
  and `crypto.server.ts` (loads the keys, knows which fields are sealed). Message bodies, poll
  questions and option labels, and report reasons are sealed by the API before they reach Supabase and
  opened on the way out, so a database dump or a backup / PITR snapshot on its own shows only
  ciphertext. **Not end-to-end encryption**: the API holds the key, which is what keeps safeguarding
  review (transcripts, reports, takedowns), search and push previews working. Since 2026-10-06 the keys
  live in **Supabase Vault**, not Vercel: anyone with full SQL access or the service key can fetch them
  (`d1_message_keyring()`), as can code running in the API, so they can read everything. Push
  previews still pass through Expo and Apple in plain text. Attachments are not encrypted yet (private
  bucket + signed links, as before).
  - Format: `d1e:<keyId>:<iv>.<ciphertext+tag>` (base64url), AES-256-GCM, fresh 12-byte IV, AAD
    `"<msg|report>:<groupId>"`, so a value only opens in its own group and as its own kind of thing.
    `open` passes unsealed values through (only rows from before the backfill); one that won't open
    is logged and shown as "This message couldn't be decrypted." rather than failing the whole page.
  - Keys: three Vault secrets, `d1_msg_keys` (`v1:<base64 32 bytes>`, comma-separated during a
    rotation), `d1_msg_key_current`, `d1_search_key` (HMAC only). They were generated inside the database
    by migration `20261006_00_destiny_one_keys_in_vault.sql`, so they've never been on a laptop. The API
    reads them through `d1_message_keyring()` (service role only): `loadMessageKeyring()` once per server,
    refreshed every 10 minutes, awaited by `oneRoute` and the safeguarding routes before anything is
    sealed or opened. Every environment shares them automatically, because they share one Supabase
    project. The `D1_MSG_KEYS` / `D1_MSG_KEY_CURRENT` / `D1_SEARCH_KEY` env variables are only a fallback
    when Vault has no keys (local dev against another database). **Losing the keys loses every message**:
    Vault is backed up with the project, but consider an offline copy too. Rotation: append `,v2:<key>`
    to `d1_msg_keys` and set `d1_msg_key_current` to `v2` (`vault.update_secret`); servers pick it up
    within 10 minutes. Old values keep opening with `v1` until it is removed, which needs a re-seal pass
    first.
  - Search: a blind index. Each word's prefixes (1–24 characters) become an HMAC under a per-group key
    derived from `D1_SEARCH_KEY`, stored in `d1_message_terms`; a query hashes each typed word the
    same way, for each group searched, and a message must have them all. Prefix matching survives
    ("pra" finds "prayer"); English stemming and stop words from the old tsvector do not. Bodies only,
    as before.
  - Live delivery: `broadcastNewMessage` in `chat.server.ts` sends the opened message on
    `d1-group:<id>` through Realtime's REST broadcast (private), which does not store it.
  - One-off backfill for rows from before: `scripts/destiny-one/encrypt-messages.ts` (`--dry-run`
    first), then migration `20261004_02`.
- `churchsuite.ts` (pure, unit-tested) — `toPerson`, the **data-minimisation allow-list**: a ChurchSuite
  record becomes `{ kind, id, displayName, email, adultOn, status }` and nothing else — no phone,
  address, medical notes or DOB ever leave it. Children-module records are always minors.
  `pickByEmail` (exact, active, and *ambiguous* on a shared family email → stays pending). PKCE,
  `seal`/`unseal` (AES-256-GCM with expiry), `isAllowedAppRedirect`.
- `churchsuite.server.ts` — ChurchSuite API v2: client-credentials token (cached), contact/child
  lookups, auth-code exchange, current user. Throws `ChurchSuiteUnavailable` on outage so callers treat
  it as "no change".
- `emailChange.ts` / `emailChange.server.ts` — changing your own sign-in email: the sealed code ticket (pure, unit-tested in `tests/unit/destiny-one-email-change.spec.ts`; sealed with `DESTINY_ONE_SECRET`, falling back to the Supabase secret key) and the send / confirm steps behind `me/email`.
- `identity.server.ts` — `onboardMember` (invite → active; optional ChurchSuite sign-in → verified; else `pending`), `submitAccessRequest`, `resyncMember` (ChurchSuite-verified members only; outages never downgrade).
- `chat.server.ts` — reads shaped into `@destiny/shared` types: community list, group detail (adult flags
  only for managers), message pages with signed attachment URLs; deleted messages returned without body.
- `push.server.ts` — Expo push: title = group name, body = `pushPreviewText()` ("Sender: first line", 100 chars, from `@destiny/shared`), `data.groupId`; prunes dead tokens. Previews pass through Expo/APNs/FCM — see docs/destiny-one-gdpr.md §3.
- `schemas.ts` — zod request schemas (limits mirror the SQL CHECKs). `admin.server.ts` —
  `requireSafeguardingAdmin`. `signin.server.ts` — ChurchSuite hand-off constants.
- `packages/shared/src/destinyOne/policy.ts` — the rules as pure functions (`adultOnFromDateOfBirth`,
  `canCreateGroup`, `checkComposition`, `canPost`, `REQUIRED_CONSENTS`, …) for early refusals in the
  API and button-hiding in the app. The database is the authority; this is a copy.

## Authentication & Authorization

### Supabase Auth Flow

1. **User signs up/in:**
   - Email + password sent to Supabase
   - Returns JWT token
   - Token stored in secure HTTP-only cookie (via `@supabase/ssr`)

2. **On every request:**
   - Next.js middleware checks for valid token
   - If valid, attached to request context
   - If expired, refresh token is used automatically

3. **On protected routes:**
   - Server component checks if user exists
   - Redirects to login if not authenticated

4. **Server actions & API:**
   - Get user ID from token
   - Query database with service role (not user role)
   - Apply RLS policies based on table settings

### "Keep me signed in"

The login form (`app/login/LoginClient.tsx`) has a "Keep me signed in" checkbox
(`name="remember"`, checked by default). `app/login/actions.ts`'s `adminSignIn`
reads it and:

- Passes `{ remember }` into `utils/supabase/server.ts`'s `createClient`, which
  strips `maxAge`/`expires` from the Supabase auth cookies it writes when
  `remember` is `false`, turning them into browser-session cookies.
- Sets a small side cookie, `sb-remember` (`utils/supabase/sessionCookie.ts`),
  recording the choice — `"1"` with a 400-day `maxAge` when remembered, `"0"`
  as a session cookie when not.

This side cookie exists because `@supabase/ssr` unconditionally re-applies its
own 400-day default `maxAge` every time it refreshes the auth cookies — which
happens on every `/admin/*` request via `utils/supabase/middleware.ts`. Without
it, a "don't remember me" session would silently become persistent the moment
middleware refreshed the token. Middleware reads `sb-remember` on each request
and re-strips `maxAge` on any cookies it sets when the value is `"0"`. A missing
`sb-remember` cookie (e.g. sessions created before this feature) defaults to
remembered, so existing sessions aren't unexpectedly downgraded.

`adminSignOut` deletes the `sb-remember` cookie alongside signing out of Supabase.

### Authorization Layers

Access levels live in `lib/adminRoles.ts` + the `admin_roles` table — eleven
independent per-user booleans (`training_admin`, `event_admin`, `store_admin`,
`site_admin`, `hr_admin`, `design_admin`, `sermon_admin`, `safeguarding_admin`,
`destiny_one_admin`, `super_admin`; see [admin_roles](#10b-admin_roles)). Auth *and*
role enforcement both happen centrally in `middleware.ts`, not in
`app/admin/layout.tsx` (which is a client component purely responsible for the
sidebar/header shell; it does not check auth or roles itself).

<a id="two-factor-sign-in-admins"></a>
**Two-factor sign-in (admins).** A password alone opens nothing in the admin.
For any account holding at least one admin role, `middleware.ts` requires the
session's JWT to be `aal2`, which Supabase only issues after a code from the
account's authenticator app (a Supabase Auth TOTP factor) has been verified.
It runs after the role lookup and *before* `hasAccess`, so a password-only
session learns nothing about what it could open:

- `/admin/**` pages redirect to `/login/2fa?next=<path>`.
- `/api/admin/**` returns 401 with `code: "two_factor_required"` (has an app) or
  `"two_factor_setup_required"` (hasn't set one up). The D1 Admin desktop app
  reads these: it asks for the code itself, or tells the person to set up on the
  website first (setting up and backup codes only happen on the website).
- The bearer path (D1 Admin desktop, the sections in `lib/desktopApi.ts`) is checked
  the same way, against the token `getUser()` just accepted.
- Accounts with no admin role (Destiny One leaders asking `whoami`) are not asked.
- `/api/admin/logout`, `/admin/forgot-password` and `/admin/reset-password` stay
  reachable. Supabase won't change a password from a password-level session once
  two-factor is on, so `/admin/reset-password` answers `insufficient_aal` with a
  link to `/login/2fa?next=/admin/reset-password`.

Backup codes: 8 per admin, `XXXX-XXXX-XXXX-XXXX` from a 31-letter alphabet (no
0/O/1/I/L), about 79 bits each, stored only as SHA-256 hashes
(`admin_mfa_recovery_codes`). Each works once; using one removes the
authenticator so a new one is set up on the spot (the usual reason is a lost
phone), emails the person and writes the audit log. Admins can make new codes on
`/admin/profile`; a Super Admin can reset someone's two-factor from `/admin/users`.
Code: `lib/twoFactor.ts` (edge-safe, used by middleware), `lib/twoFactor.server.ts`,
`lib/backupCodes.ts`.

Supabase has built-in recovery codes behind an experimental client flag
(`auth.mfa.recoveryCodes`); this uses its own table instead so it doesn't depend
on a feature that can change. Worth revisiting once that is stable.

<a id="admin-own-email-change"></a>
**Changing your own sign-in email (admins).** On `/admin/profile`, without a
Super Admin. Rules in `lib/adminEmailChange.ts` (effects injected, tested in
`tests/unit/admin-email-change.spec.ts`), real calls in
`lib/adminEmailChange.server.ts`:

- *It's really them:* a fresh authenticator code, not the password. Every admin
  session is already `aal2`, so everyone has an app, and the risk left is an
  unlocked computer, where the browser may fill the password in.
- *The new address is theirs:* a 6-digit code emailed there, with a sealed
  15-minute ticket (Destiny One's `emailChange.ts`). The ticket is bound to the
  account and its current email, so Destiny One's own tickets don't work here
  and any email change kills outstanding ones. "Already has an account" is only
  said after the right code.
- *Guessing:* 5 tries a minute, counted in the database (`d1_rate_limit`), and
  wrong codes count towards the backup-code lockout (`admin_mfa_lockouts`: five
  in 15 minutes locks both for 15).
- *Copies kept in step:* `admin_roles.email` (Users page; safeguarding, outage,
  design and audit emails), `hr_staff.email` on the linked record only if it was
  the same address, and `design_tickets.assignee_email`. If `admin_roles` can't
  be updated the login is put back. Audit and design history keep the old
  address. Roles, two-factor, HR and reviewer links key on the auth user id, so
  they need nothing.
- *Not covered:* `AUDIT_REPORT_EMAIL` and `EMERGENCY_LOGIN_EMAIL` are environment
  variables and don't follow the change.

The project must have **App Authenticator (TOTP)** enabled under Supabase
Authentication → Multi-Factor (it is on by default for hosted projects).

**Route → role mapping** (`ROUTE_RULES` in `lib/adminRoles.ts`; `super_admin`
always passes and isn't repeated per rule; anything under `/admin` or
`/api/admin` that isn't listed is Super Admin only — fail closed):

| Role | Admin pages | API routes |
|---|---|---|
| `training_admin` | `/admin/training/**` | `/api/admin/training/**` |
| `event_admin` | Courses (`alpha`, `recovery`, `bible-course`, `cap-money`, `featured-course`) + Announcements except Banner (`popup`, `featured-event`, `event-popup`, `nfc`) | `/api/admin/{alpha-events,events,featured-course,featured-event,popup,nfc}`, plus `/api/admin/banner` for course banner types only (the course pages' "Show banner" toggles); the handler refuses the sitewide banner to anyone but a Super Admin |
| `store_admin` | `/admin/store/**` | `/api/admin/{store,shop-hero}/**` |
| `site_admin` | `/admin/posts`, `/admin/redirects`, `/admin/analytics`, `/admin/status` | `/api/admin/{posts,redirects,analytics,status}/**` |
| `hr_admin` | `/admin/hr/**` (staff, leave, jobs, applications, documents, reviews, checklists) | `/api/admin/hr/**` |
| `design_admin` | `/admin/design/**` (the design ticket queue) | `/api/admin/design/**` |
| `super_admin` | Everything, plus Banner, Clear Cache, `/admin/users` and `/admin/audit` | `/api/admin/{banner,revalidate,users,audit}/**` |

**`OPEN_PATHS`** — reachable by any authenticated admin regardless of role:
`/admin` (the dashboard), `/api/admin/logout`, `/api/admin/me`,
`/api/admin/me/roles`, `/api/admin/me/two-factor` (the caller's own backup codes),
`/api/admin/me/email` and `/api/admin/me/email/confirm` (the caller's own sign-in email)
and `/api/admin/search`.

The first four are trivially safe: a signed-in admin's own identity and roles
tell them nothing they don't already have. **`/api/admin/search` is the one that
needs care.** It is open because every admin needs the ⌘K palette, but it is not
unguarded — the route re-reads the caller's roles from the service client and
only queries the sections that role can open, so a Store Admin's results contain
orders and products and nothing else. If you add a section to that route, gate
its query on a role the same way. HR is deliberately not searched at all — its
records are the most sensitive in the admin (staff records, leave reasons,
applicant CVs), so they don't belong in a fuzzy search box regardless of role.

`/admin/users` (Super Admin only, `app/api/admin/users/**`) is where roles are
assigned — a tickbox per role per user — and where a user's email can be changed
(`PATCH /api/admin/users/[id]` updates the auth login and `admin_roles.email`
together, confirmed immediately, and audits the old and new address; passwords
are untouched). `GET /api/admin/me` (and the older
`/me/roles`) lets the sidebar, header and palette know which sections to show;
that's a UI convenience only, not an authorization boundary. What a user is
*shown* comes from `lib/adminNav.ts`, which must stay in step with the table
above — `tests/unit/admin-nav.spec.ts` enforces it.

**One thing `getRoles` will not tell you it got wrong.** It spells its column
list out by hand rather than `select *`, so adding an access level is a
deliberate act — but the cost is that forgetting that one line makes the new role
read as `false` for everyone, everywhere, with no error and nothing in the UI to
explain why the section never appears. `tests/unit/design-access.spec.ts` asserts
every `ADMIN_ROLES` entry appears inside that `.select(` string; it is the only
guard there is.

**A third authorization mode: share tokens.** Alongside admin RBAC and portal
staff-linkage (`lib/staffPortalAuth.ts`), the design queue authorises a requester
by a 128-bit `share_token` in the URL — `/design-request/<token>` and
`/api/design-request/<token>/**`. There is no session involved, because most
requesters aren't staff and shouldn't need an account to collect a poster. What
makes that safe is scope, not secrecy:

- The token resolves to exactly one ticket. Every nested route re-derives the
  ticket from the token and matches child rows against it, so a valid token for
  ticket A cannot download a deliverable belonging to ticket B.
- `requesterView()` in `lib/designTickets.server.ts` hand-builds the response.
  It is deliberately not a `select("*")` passthrough — the defence against
  leaking the next column someone adds is that the function has to be edited for
  a field to become visible. Internal notes, the assignee's email and the
  requester IP hash are all dropped there.
- The two moves a requester can make are enforced by `canTransition(..., "requester")`
  server-side, so posting `{"to": "delivered"}` to their own ticket is rejected.

> **Adding an access level.** Add it to the `AdminRole` union, `ADMIN_ROLES` and
> `NO_ROLES` in `lib/adminRoles.ts`, give it `ROUTE_RULES` entries (without them
> the new section is Super Admin only), add labels in `app/admin/users/page.tsx`
> and a nav entry in `lib/adminNav.ts` (which now drives the sidebar, the header
> breadcrumbs, the dashboard grid and the ⌘K palette) — and add the column to the **hand-written
> `.select(...)` string in `getRoles()`**, plus the matching line in the object it
> returns. That last one is the trap: it isn't `*`, so a role missing from it
> silently reads as `false` everywhere and the feature dies quietly.

##### The audit log — the record of what everyone did with all of the above

Every change made through `/api/admin` is written to `audit_log` by
`recordAudit()` (`lib/audit.server.ts`), along with sign-in and sign-out, which
happen outside that prefix. `middleware.ts` forwards the actor it has already
resolved on the request headers (`AUDIT_ACTOR_HEADERS`), so an entry knows who
made it without a second auth round trip per save.

**What it records:** changes — creates, edits, deletions, uploads, approvals,
moderation, cache clears, role grants, sign-ins (including failed ones on a real
address). Each entry carries a plain-English sentence, the field-by-field diff,
and the roles the actor held at the time.

**What it doesn't:** reads. Nobody is logged for *opening* a page, running a ⌘K
search or asking the audit assistant a question — the admin doesn't log reads
anywhere, and logging questions about the log would feed it its own traffic.
Onboarding progress is exempt for the same reason (it fires several times a
minute and touches nothing). Free-text HR values — leave reasons, one-to-one
notes, staff notes — are recorded as *changed* but their contents are redacted,
the same instinct that keeps HR out of the ⌘K search.

Reading it is Super Admin only, by omission from `ROUTE_RULES` rather than by a
rule: the log spans every section, so any narrower grant would leak one team's
activity to another. See [audit_log / audit_reports](#23-audit_log--audit_reports).

##### The staff portal — a second auth boundary

`/portal` and `/api/portal/*` (staff self-service — own profile, leave,
documents) are **not** part of the `admin_roles` RBAC above. `middleware.ts`
matches them but applies a different test: the caller must be signed in **and**
have a linked `hr_staff` row (`lib/staffPortalAuth.ts` → `isLinkedToStaff`),
checked independently of `hasAccess()`. A signed-in admin with no staff record
cannot reach the portal, and a staff member with no admin role cannot reach
`/admin` — the two boundaries are deliberately orthogonal. Every `/api/portal/*`
handler re-derives identity with `readPortalUser()` and scopes queries to that
staff id, so the portal never trusts request state it can't verify itself.

#### Layer 1: Middleware (`middleware.ts`)
```typescript
// Matcher: "/admin/:path*", "/api/admin/:path*", "/portal/:path*", "/api/portal/:path*"
//          (+ a "/lite" redirect helper, unrelated to auth)
export async function middleware(request: NextRequest) {
  const { supabase, supabaseResponse } = createClient(request);
  const { data: { user } } = await supabase.auth.getUser();

  if (pathname === "/api/admin/logout") return supabaseResponse;      // always reachable
  if (pathname === "/admin/login") return NextResponse.redirect(new URL("/admin", request.url)); // stale bookmark

  // Public admin auth pages must stay reachable while logged out
  if (["/admin/forgot-password", "/admin/reset-password"].some((p) => pathname.startsWith(p))) {
    return supabaseResponse;
  }

  if (!user && pathname.startsWith("/api/admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  // Access levels — see lib/adminRoles.ts for the route → role mapping.
  const roles = await getRoles(createServiceClient(), user.id);
  if (!hasAccess(roles, pathname)) {
    if (pathname.startsWith("/api/admin")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/admin?forbidden=1", request.url));
  }

  return supabaseResponse;
}
```

#### Layer 2: Database (RLS)
```sql
-- Example: Only service role can read HR staff
CREATE POLICY "service only" ON hr_staff USING (false);
```
API routes use the service role key for reads/writes (RLS is bypassed), relying on the
middleware gate above rather than per-table role checks. `admin_roles` itself follows
the same deny-all pattern — read only via `createServiceClient()`.

**`SECURITY DEFINER` functions need explicit grants.** Postgres gives `PUBLIC`
EXECUTE on every new function, and PostgREST exposes everything in `public` at
`/rest/v1/rpc/<name>`. A definer function runs as its owner and bypasses RLS, so
unless you revoke that grant, anyone with the anon key can call it. The pattern:

```sql
-- Server-only (called through createServiceClient()):
revoke all on function public.my_fn(...) from public, anon, authenticated;
grant execute on function public.my_fn(...) to service_role;
```

A helper that an RLS policy calls runs as the querying role, so that role needs
EXECUTE. Put it in the non-exposed `private` schema instead of `public` . Trigger functions don't need the caller to hold
EXECUTE. Run `get_advisors` (security) after any migration that adds a function:
lints 0028/0029 flag definer functions that anon or authenticated can reach.
Current example: `decrement_variant_stock`.

**Why two layers?**
- **Defense in depth** — the middleware gate is the single source of truth for "is this
  visitor allowed into this `/admin` section"; RLS (deny-all + service role) means even a
  bug in the app layer can't expose sensitive tables to the anon key.
- **Fail closed** — a new admin page that isn't added to `ROUTE_RULES` is Super Admin
  only by default, rather than accidentally open to everyone.

#### Layer 0: abuse limits on the two public surfaces (ahead of both layers above)

The admin login form and the Smart Search chat API are the two public surfaces most worth
abusing — password-guessing on one, OpenAI/Tavily spend on the other. Neither runs a bot
challenge (an earlier Cloudflare Turnstile gate was removed); each leans on cheaper,
server-side limits instead:

- **`/login`** (`LoginClient.tsx` + `app/login/actions.ts`) is protected by a per-IP
  login rate limit (`lib/loginRateLimit.ts`) checked inside `signInCore()` before any
  `signInWithPassword` call — repeated failures from one IP are throttled with a
  "try again in N minutes" message, and successful sign-ins reset the counter.
- **Smart Search** (`FloatingSmartSearch.tsx` → `POST /api/chat`) is protected by a
  limit of 5 questions a minute per browser (30 per IP, 429 past either) and strict message-shape validation: only
  `user`/`assistant` roles are accepted (blocks injected `system` turns), each message is
  capped at 2000 chars, and the final message must be a user turn ≤300 chars. The
  per-request `ToolContext` also confines `extract_page` to URLs a prior `search_web` call
  in the same request actually returned.

---

### Destiny One member identity (`/api/app/v1/one`)

Separate from admin auth: app members are Supabase Auth users with **no admin_roles row** and
**no cookies** — the Expo app keeps its session in the iOS Keychain / Android Keystore
(`expo-secure-store`) and sends a Bearer token. Two sign-in methods, neither with a phone number:
Sign in with ChurchSuite (OIDC, the main way in once configured) and email one-time code / password
(Supabase), which is for Destiny Admin users only once ChurchSuite is configured (Kai, 2026-12-04).

**Staff verify people, not ChurchSuite.** After sign-in, `onboardMember` (`identity.server.ts`):
existing member → as is; an open invite for the email → active with the invite's name, age, roles
and communities; Sign in with ChurchSuite → linked to the contact/child and, per
`CHURCHSUITE_AUTO_APPROVE`, active from it;
anyone else → `pending`. `D1Me.onboarding` tells the app which screen to show
(`request_needed` → the access request form, `POST /me/access-request`; `request_submitted`;
`invite_only` when `d1_settings.allow_access_requests` is off; `suspended`; `active`), with
`onboardingMessage` copy served from the server (`lib/destinyOne/onboarding.ts`). A Destiny One
Admin approves requests as adult or under 18 at `/admin/destiny-one/requests`. Members must also
accept the current privacy / terms / chat-review notices. Leader roles (`admin`,
`cg_leader`, `senior_leader`) are set by a Destiny One Admin. Supabase's phone auth provider should be
**disabled**; the database refuses to activate an account with a phone number regardless.

### Session Management

- **Session storage:** Secure HTTP-only cookie (managed by `@supabase/ssr`)
- **Token refresh:** Automatic when expired (hooks in Providers.tsx)
- **Logout:** Clear cookie, redirect to home
- **CSRF protection:** Next.js built-in (automatic for POST requests)

---

## Configuration

### Song requests (Spotify)

`SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` (from a Spotify developer app). Optional `SPOTIFY_REDIRECT_URI`
(defaults to `<origin>/api/admin/song-requests/spotify/callback`; register it in the Spotify app) and
`SONG_REQUEST_SALT` (salts the stored device/IP hashes). The church Premium account authorises once from
`/admin/song-requests`; its refresh token lives in `song_request_spotify` (service-only).


### `next.config.ts`

```typescript
const nextConfig: NextConfig = {
  // Server actions default to a 1MB body. The jobs form takes a CV up to 4MB
  // (app/jobs/actions.ts MAX_CV_BYTES) — Vercel itself caps a function request
  // at 4.5MB, so a larger limit here would never be reachable.
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },

  // Permanent redirects (handled at edge)
  async redirects() {
    return [
      { source: "/prayer-request", destination: "/connect-card", permanent: true },
      { source: "/prayer-requests", destination: "/connect-card", permanent: true },
      // Retired 2026-08-06; /governance now carries its financial content
      { source: "/annual-report-2025", destination: "/governance", permanent: true }
    ];
  },
  
  // Security headers
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()"  // Disable dangerous features
          }
        ]
      },
      // Long-lived cache for static assets (immutable = only update if filename changes)
      {
        source: "/img/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" }
        ]
      }
    ];
  },
  
  // Image optimization
  images: {
    formats: ["image/avif", "image/webp"], // AVIF where the browser accepts it, else WebP
    minimumCacheTTL: 2592000, // 30 days
    // Allow images from these domains
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },      // YouTube thumbnails
      { protocol: "https", hostname: "storage.buzzsprout.com" },  // Podcast images
      { protocol: "https", hostname: "cdn.churchsuite.com" },     // ChurchSuite events
      { protocol: "https", hostname: "lwmnrbglbtbyypzcenzf.supabase.co" },  // Our Supabase bucket
      // ... more patterns
    ]
  }
};
```

### Styling: Tailwind v4, no `tailwind.config.ts`

This project uses **Tailwind CSS v4**, which has no JavaScript config file.
Everything lives in `app/globals.css`:

```css
@import "tailwindcss";          /* establishes @layer theme, base, components, utilities */

:root {
  --background: #ffffff;
  --foreground: #363f48;
  --surface: #ffffff;
  --surface-muted: #f5f7fa;
  --surface-overlay: rgba(255, 255, 255, 0.92);
  --border-subtle: rgba(0, 0, 0, 0.05);
  /* Motion literals live here, not in @theme, so both the utilities below AND
     hand-written animation CSS elsewhere in this file can reference them —
     see "Radius, elevation, hairline, motion" below. */
  --motion-ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
  --motion-ease-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --motion-ease-overshoot: cubic-bezier(0.34, 1.56, 0.64, 1);
  --motion-dur-fast: 200ms;
  --motion-dur-base: 300ms;
  --motion-dur-slow: 500ms;
}

@theme inline {
  --color-destiny-orange: #f58021;
  --color-destiny-orange-dark: #d96d10;
  --color-destiny-red: #fd0000;
  --color-destiny-blue: #0857ba;
  --color-destiny-green: #028002;
  --color-destiny-purple: #8106b1;
  --color-destiny-grey: #363f48;
  --color-destiny-white: #ffffff;
  --color-destiny-black: #000000;
  --color-destiny-brown: #2c1a0e;
  --color-destiny-brown-light: #3d2b1a;
  --color-muted: #5b6570;   /* 5.9:1 on white — see "Accessible text" below */
  --color-subtle: #6b7580;  /* 4.7:1 on white */
  --color-surface: var(--surface);
  --color-surface-muted: var(--surface-muted);
  --color-hairline: rgb(0 0 0 / 0.07);
  --color-divider: rgb(0 0 0 / 0.12);
  --font-sans: var(--font-roboto), system-ui, -apple-system, sans-serif;
  --font-heading: Arial, "Helvetica Neue", sans-serif;
  --font-admin-heading: var(--font-anton), Arial, "Helvetica Neue", sans-serif;
}
```

(Trimmed for readability — the real file also carries 50–900 shade ramps per
hue, the `success`/`warning`/`danger`/`info` semantic aliases, and
`--radius-card`/`--radius-panel`/`--radius-shell` and `--shadow-card`/
`--shadow-card-hover`, all covered in their own subsections below.)

Tokens declared in `@theme inline` become utilities automatically, so
`--color-destiny-orange` gives you `text-destiny-orange`, `bg-destiny-orange`,
`border-destiny-orange` and so on. Add a colour or font by adding a variable
here — there is no config file to edit.

Fonts are loaded by `next/font` in `app/layout.tsx` — Roboto (body), Anton
(display/hero), Playfair Display (serif accent), Poppins (loaded site-wide;
`/twelvetwo` is its only current caller) — and exposed as `--font-roboto` /
`--font-anton` / `--font-playfair` / `--font-poppins`.

#### Colour ramps and semantic tokens

Each brand hue above also has a full 50–900 shade ramp (`--color-destiny-orange-50`
… `-900`, and the same for red/blue/green/purple/grey), generated by mixing the
flat base colour toward white (tints, 50–400) and toward black (shades,
600–900) so lightness stays monotonic regardless of how light or dark a given
brand hue already is (green's base is much darker than orange's, and both
still ramp correctly). **The existing flat token is always identical to that
colour's `-500` step** — nothing that already used `bg-destiny-orange` etc.
changed colour when the ramps were added.

On top of the ramps sit semantic aliases — `--color-success`/`-bg`/`-fg`,
`--color-warning`, `--color-danger`, `--color-info` (each `-bg`/`-fg` pair) —
so "this is a good outcome" is one concept (`bg-success/10 text-success`)
reused everywhere instead of every call site hand-picking which green to use.
`Badge`'s tone map and `MetricCard`'s chip tone (`components/admin/AdminUI.tsx`,
`app/admin/page.tsx`) both read from these rather than a brand colour directly.

#### Accessible text — `text-muted` / `text-subtle`

The site's idiom for secondary text used to be an opacity modifier on the
brand grey — `text-destiny-grey/60`, `/50`, `/40` — which reads as "quieter"
but doesn't survive a contrast check: `#363f48` is 10.5:1 on white, but at
60% opacity that drops to 3.4:1 and at 40% to 2.1:1, both below the WCAG AA
floor of 4.5:1 for normal-size text. `/40` was also the *single most common*
secondary-text value in the codebase before this was fixed.

Two solid-colour steps replace it, each measured on white and pinned by
`tests/unit/contrast.spec.ts`:

| Token | Hex | Ratio on white | Use |
|---|---|---|---|
| `text-muted` | `#5B6570` | 5.9:1 | Secondary body copy, card descriptions |
| `text-subtle` | `#6B7580` | 4.7:1 | Metadata, captions, eyebrow labels — the quietest allowed to carry meaning |

On dark surfaces the equivalents are alphas rather than solid colours,
because the backdrop varies: `text-on-dark-muted` (`rgb(255 255 255 / .82)`,
7.8:1 over `--color-destiny-grey`) and `text-on-dark-subtle` (`/.72`, 6.4:1).
Over **photography** neither is sufficient by itself — the fix there is a
stronger scrim, not a lighter text colour, and is applied by hand per hero.

A codemod moved 602 occurrences across 152 files onto these two tokens.
**Not** touched: `/admin` and `/portal` (each light class there commonly
pairs with a `dark:` sibling, which needs checking against both themes as
its own pass) and any `material-symbols-rounded` icon span (decorative;
darkening a large empty-state glyph to the AA floor would be a visual
regression, not a fix).

#### Radius, elevation, hairline, motion

Four more scales exist for the same reason as the two above: each replaced a
handful of near-identical values that had drifted apart from being
independently invented per call site.

| Token(s) | Values | Replaces |
|---|---|---|
| `rounded-card` / `rounded-panel` / `rounded-shell` | 20px / 24px / 32px | `rounded-2xl`, `rounded-3xl`, `rounded-[20px]`, `rounded-[24px]` all meaning "a card" |
| `shadow-card` / `shadow-card-hover` | the two-layer contact + soft shadow | The literal `shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_-8px_rgba(16,24,40,.10)]`, pasted verbatim into 16 files |
| `border-hairline` / `border-divider` | `rgb(0 0 0 / .07)` / `rgb(0 0 0 / .12)` | Six notations in use for a hairline: `border-black/5`, `/6`, `/8`, `/10`, `/15`, `/[0.07]` |
| `ease-standard` / `ease-expo` / `ease-overshoot` (utilities); `--motion-dur-fast/base/slow` (`:root` only — Tailwind has no duration namespace to hang a utility on) | see `:root` literals above | `cubic-bezier(0.16,1,0.3,1)` was written two different ways (with and without spaces) across 23 sites, alongside two other curves and five ad-hoc durations |

`components/ui/Card.tsx` and `components/ui/Section.tsx`/`Container.tsx` (see
Components, above) are the primitives built on these; adopting one usually
means adopting the others.

#### Dark mode — `/admin` only

> **Currently switched off (September 2026).** Destiny One's admin pages were
> never checked in dark and it read as broken rather than dark, so
> `ADMIN_DARK_MODE_ENABLED` in `lib/adminTheme.ts` is `false`: `useAdminTheme()`
> always resolves to light (whatever is stored or the OS prefers) and
> `AdminThemeToggle` renders nothing. Everything below still describes how it
> works — the `dark:` classes are left in place, dormant — so re-enabling it is
> flipping that constant once each admin page has been checked in dark.

Tailwind v4's default `dark:` variant follows `prefers-color-scheme`, which
would flip the whole *site* dark the moment a visitor's OS is set to dark —
wrong for a public church site whose brand is deliberately light. `globals.css`
redefines the variant instead:

```css
@custom-variant dark (&:where(.dark, .dark *));
```

so `dark:` utilities do nothing anywhere a `.dark` class doesn't exist. The
only place that class is ever applied is the `/admin` shell's own wrapper div
(`app/admin/layout.tsx`), driven by `lib/adminTheme.ts`'s `useAdminTheme()`
hook — so the public site is structurally unaffected; there is no code path
that can put `.dark` on anything outside `/admin`.

`useAdminTheme()` stores the choice (`"light" | "dark" | "system"`) under the
`dc-admin-theme` localStorage key, following the exact `useSyncExternalStore`
pattern already used by the sidebar's remembered-dropdown-state store
(`AdminSidebar.tsx`) — a stable server snapshot avoids a hydration mismatch,
and a same-window custom event keeps every reader in step. It returns a
`themeClass` string (`"dark"` or `""`) for the caller to render directly,
**not** an imperative `document.documentElement.classList` mutation: that
element is shared with the whole page, and toggling it directly would leave
`.dark` stuck on `<html>` with no natural cleanup on client-side navigation
away from `/admin`. `AdminThemeToggle.tsx` is the 3-way (light/dark/system)
control, mounted in `AdminHeader.tsx` and the mobile bar in `AdminSidebar.tsx`.

`components/admin/AdminUI.tsx`'s own header comment documents the `dark:`
mapping every token in that file follows (`bg-white` → `dark:bg-destiny-grey-800`,
`text-destiny-grey` → `dark:text-white`, etc.) — since every one of the
~30 admin pages imports its shared strings (`cardClass`, `primaryBtn`, `Modal`,
…) rather than writing its own classes, this one file's dark-mode support
propagates to all of them with no per-page changes.

The mobile tab bar is glass too, but the *other* way round: `.admin-tabbar`
(`app/globals.css`) is a theme-aware tint — frosted white over the light admin,
frosted grey over the dark one — because unlike the surfaces below it is
persistent chrome that sits on screen the whole time, not an overlay announcing
itself. It deliberately omits `glass-refract`: the displacement filter is
already dropped below 768px on GPU cost, and that bar only ever renders below
768px.

**Two surfaces deliberately don't react to the toggle at all.** `AuditAsk`'s
answer panel and the ⌘K command palette (`AdminCommandPalette.tsx`) use the
public site's `.glass`/`.admin-glass` classes instead — the same fixed,
near-black frosted treatment the onboarding tour already uses, chosen because
both are overlays (a one-off AI answer, a page-dimming search modal), not
persistent chrome, and a fixed identity reads the same recognisable way
regardless of the admin's own theme. This also sidesteps a real wiring
problem: `AdminCommandProvider` (and `DialogProvider`, mounted site-wide in
`components/Providers.tsx`) render their modals as siblings of the whole app
tree, not descendants of `/admin/layout.tsx`'s `.dark`-carrying wrapper — a
`dark:` class there would never match its ancestor selector. `DialogProvider`'s
own dialog *does* need to react to the theme (it's a plain confirm/prompt, not
a distinct "AI" moment, and is also used by `/portal`, which has no theme
toggle and must always stay light), so it carries its own `.dark` class
computed from `useAdminTheme()` directly rather than relying on inheriting one.

#### Cascade layers — read this before adding global CSS

`@import "tailwindcss"` establishes `@layer theme, base, components, utilities`.
**Unlayered CSS beats every layered rule regardless of specificity**, so a
global style written outside a layer will silently outrank every Tailwind
utility, and no amount of specificity in the utility will win.

Two rule sets in `globals.css` were unlayered and caused exactly that:

- `h1, h2, h3 { font-family: var(--font-heading) }` beat every `font-*`
  utility, so a utility could never change a heading's font. Now in
  `@layer base`.
- The `.rte-content` prose rules beat every utility used inside rich-text
  content, which made content blocks impossible to style. Now in
  `@layer components`.

When adding global CSS, put it in the right layer. Base element defaults go in
`@layer base`; reusable classes go in `@layer components`. Leave it unlayered
only when you genuinely intend it to beat everything.

Note that `@layer base` still loses to utilities, which is why blocks that want
a non-Arial heading set `style={{ fontFamily: FONT_ROBOTO }}` — an inline style
beats layered CSS entirely. See `components/blocks/tokens.ts`.

### `tsconfig.json`

- `strict: true` — Strict type checking
- `jsx: "react-jsx"` — React 17+ JSX transform
- `@/*` — Path alias for imports (e.g., `@/components/Button`)

### `.env.local` Template

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# YouTube
YOUTUBE_API_KEY=AIza...
YOUTUBE_CHANNEL_ID=UCxx...
YOUTUBE_CHANNEL_HANDLE=DestinyOnlineChurch       # optional; overrides the CHANNEL_HANDLE constant (the @ name) for live detection
YOUTUBE_CHANNEL_VANITY=destinychurchteesvalley   # optional; overrides the CHANNEL_VANITY constant (the custom URL)
LIVE_DISABLED=                              # set to 1 to force the live banner off air

# Buzzsprout (sermon podcast audio)
BUZZSPROUT_API_TOKEN=<token from the Buzzsprout account's My Account page>   # /admin/sermons upload flow only — reading the feed needs no key
BUZZSPROUT_PODCAST_ID=268765                                                  # the podcast id in both the RSS feed URL and the write API's base URL

# Email
RESEND_API_KEY=re_...
PAGE_AUDIT_FROM=Destiny AI <noreply@support.squaremediagroup.org>  # from-address for system alert emails
SMART_SEARCH_ALERT_RECIPIENT=malachi@squaremediagroup.org          # Smart Search down/recovered alerts
HR_NOTIFICATIONS_EMAIL=techteam@destinytees.uk                     # optional; inbox for HR leave/decision + review-reminder emails (lib/hrEmail.ts). Falls back to techteam@destinytees.uk
DESIGN_NOTIFICATIONS_EMAIL=techteam@destinytees.uk                 # optional FALLBACK only; design notifications go to admins holding BOTH design_admin AND super_admin. Used when nobody qualifies, so requests cannot arrive unannounced
DESIGN_IP_SALT=<random string>                                     # optional but recommended; salts the sha256 of a requester's IP. Without it the hash is brute-forceable — the IPv4 space is small

# Playbook (dev.playbook.com) — the DAM that USED to hold design ticket
# deliverables. New image/PDF deliverables now go to Supabase Storage and video
# is a pasted Drive/Playbook link, so this is only needed to serve legacy
# Playbook-backed deliverable downloads. Nothing else uses it.
PLAYBOOK_TOKEN=<bearer token, write scope>
PLAYBOOK_ORG_SLUG=dctv                                             # optional; defaults to dctv (the Pro workspace). The account also has an unrelated free-plan "destinytees" workspace, which is why this isn't guessed at request time

# AI (Smart Search, Alpha Ask, DestinyAI, speaker review, post suggestions, audit assistant)
# On Vercel nothing is needed: the site signs in to the AI Gateway as itself.
AI_GATEWAY_API_KEY=                              # local development, to use the gateway
OPENAI_API_KEY=sk-...                            # the backup; also used locally when there's no gateway key
AI_PROVIDER=                                     # set to openai to bypass the gateway

# Regulator APIs for /governance (optional — page falls back to a stored snapshot without them)
COMPANIES_HOUSE_API_KEY=                         # HTTP Basic, key as username + blank password
CHARITY_COMMISSION_API_KEY=                      # sent as the Ocp-Apim-Subscription-Key header

# Smart Search tools (optional — each degrades gracefully without its key)
NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY=AIza...   # get_directions embed
TAVILY_API_KEY=tvly-...                          # search_web + extract_page

# Stripe (shop checkout)
STRIPE_SECRET_KEY=sk_live_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
SHOP_TEST_BYPASS=            # leave unset in production — enables /api/store/checkout/bypass

# Error tracking (Sentry, optional — without a DSN nothing is sent). Set up in
# instrumentation.ts (server/edge), instrumentation-client.ts (browser) and
# sentry.shared.ts (shared options: errors only, no tracing or replay, all
# personal-data collection off, email addresses scrubbed from messages).
SENTRY_DSN=https://...@....ingest.sentry.io/...           # server + edge
NEXT_PUBLIC_SENTRY_DSN=https://...@....ingest.sentry.io/... # browser (same value)
SENTRY_ORG=                  # build-time, with SENTRY_AUTH_TOKEN: uploads source maps
SENTRY_PROJECT=              # so stack traces show real file names
SENTRY_AUTH_TOKEN=

# GitHub (CI/CD + "Report a Bug" footer form — used by components/report-bug/actions.ts
# to open issues on SquareMediaGroup/destinychurch via the GitHub REST API)
GITHUB_TOKEN=ghp_...

# Cron bearer token — gates the jobs declared in vercel.json:
#   /api/cron/analytics-anonymise    (daily 03:00) — anonymises engagement_events IPs
#   /api/cron/hr-review-reminders    (daily 06:00) — HR review digest to HR_NOTIFICATIONS_EMAIL
#   /api/cron/audit-weekly-report    (Sun 20:00)   — AI admin-activity report to every Super
#                                                    Admin, then the audit-log retention purge
#   /api/cron/ip-reputation-refresh  (Mon 05:00)   — refreshes the VPN/Tor/datacenter/Private
#                                                    Relay range lists behind ip_category
#   /api/cron/design-deliverables-purge (daily 04:00) — deletes design deliverables the
#                                                    requester confirmed >=48h ago
# and the self-healing Smart Search health check (GET /api/health/smart-search),
# which .github/workflows/smart-search-health.yml calls hourly.
# All of them share one guard, refuseCron() in lib/cronAuth.ts.
CRON_SECRET=            # every /api/cron job and the health check FAIL CLOSED (503) if unset

# Audit log (both optional)
#   AUDIT_REPORT_EMAIL   — comma-separated override for who gets the weekly report.
#                          Unset, it goes to every Super Admin in admin_roles.
#   AUDIT_RETENTION_DAYS — how long entries are kept (default 365). Purged at the
#                          end of the weekly cron, once the week has been reported.
AUDIT_REPORT_EMAIL=
AUDIT_RETENTION_DAYS=365

# Click analytics — /admin/analytics, engagement_events (see Database Schema §24)
#   ANALYTICS_HASH_SALT          — salt for visitor_hash. Without it, a sha256 of
#                                  an IPv4 is brute-forceable, so hashes are NOT
#                                  pseudonymous; recordEngagement() warns loudly.
#   ANALYTICS_IP_RETENTION_DAYS  — days before engagement_anonymise_ips() nulls a
#                                  row's raw IP in place (default 90). visitor_hash
#                                  survives, so uniques stay correct.
ANALYTICS_HASH_SALT=
ANALYTICS_IP_RETENTION_DAYS=90

# Whole-site traffic on /admin/analytics — lib/vercelAnalytics.server.ts. All
# optional: omitting VERCEL_API_TOKEN or VERCEL_ANALYTICS_PROJECT_ID shows a
# setup card rather than an empty chart, never silently. Not Google Analytics —
# @vercel/analytics is already installed and consent-gated (AnalyticsGate.tsx),
# so this reads data already being collected.
#   VERCEL_API_TOKEN            — a Vercel account token (Account Settings → Tokens)
#   VERCEL_ANALYTICS_PROJECT_ID — the Vercel project id
#   VERCEL_ANALYTICS_TEAM_ID    — only if the project belongs to a team
VERCEL_API_TOKEN=
VERCEL_ANALYTICS_PROJECT_ID=
VERCEL_ANALYTICS_TEAM_ID=

# Destiny One (the Expo messaging app's backend, /api/app/v1/one)
#   ChurchSuite: setting the ONE pair below (a ChurchSuite OAuth App's Client Identifier + Secret,
#   docs/churchsuite-setup.md) turns on Sign in with ChurchSuite, makes email sign-in admins-only and
#   gives the server API access. Unset, Destiny One runs on email sign-in and staff approvals.
#   CHURCHSUITE_CLIENT_ID / _SECRET        — the OAuth App. Client credentials for the API (scopes:
#                                            CHURCHSUITE_SCOPES, default addressbook/calendar/
#                                            smallgroups read+write, children.read) AND OIDC sign-in
#   CHURCHSUITE_OAUTH_CLIENT_ID / _SECRET  — optional separate app just for sign-in
#   CHURCHSUITE_SIGNIN_SCOPES              — default "openid profile email"
#   CHURCHSUITE_ACCOUNT                    — default destinytees (destinytees.churchsuite.com)
#   CHURCHSUITE_WELCOME_FLOW_ID / _STAGE_ID — optional; newcomer flow whose stage sends the My
#                                            ChurchSuite invite (POST /auth/join)
#   CHURCHSUITE_NEW_CONTACT_SITE_IDS       — optional comma list; default all sites
#   CHURCHSUITE_AUTO_APPROVE               — all (default) | adults | none
#   CHURCHSUITE_LOGIN_EMAIL_DOMAIN         — default members.destinytees.uk (placeholder account emails)
#   D1_EMAIL_SIGN_IN                       — admins | everyone (default admins once ChurchSuite is on)
#   D1_JOIN_URL                            — "I'm New" link when no welcome flow is set
#   DESTINY_ONE_SECRET                     — 32+ random chars; seals the OAuth state cookie and the
#                                            one-time sign-in hand-off code
#   D1_MESSAGE_RETENTION_DAYS              — default 365 (placeholder pending safeguarding sign-off)
#   EXPO_ACCESS_TOKEN                      — optional; only if Expo push security is enabled
#   D1_APP_STORE_URL / D1_PLAY_STORE_URL   — optional; store links in the invite email once published
#   CRON_OPS_ALERT_RECIPIENT               — optional; who is emailed when a non–Destiny One cron fails
#                                            (lib/cronOpsAlert.server.ts). Falls back to D1_OPS_ALERT_RECIPIENT
#                                            then SMART_SEARCH_ALERT_RECIPIENT
#   D1_OPS_ALERT_RECIPIENT                 — optional; who is emailed when the nightly purge or sync fails
#                                            (lib/destinyOne/opsAlertEmail.server.ts). Falls back to
#                                            SMART_SEARCH_ALERT_RECIPIENT
CHURCHSUITE_CLIENT_ID=
CHURCHSUITE_CLIENT_SECRET=
CHURCHSUITE_OAUTH_CLIENT_ID=
CHURCHSUITE_OAUTH_CLIENT_SECRET=
DESTINY_ONE_SECRET=
D1_MESSAGE_RETENTION_DAYS=365
#   D1_MSG_KEYS / D1_MSG_KEY_CURRENT / D1_SEARCH_KEY — NOT NEEDED: the message encryption keys live in
#                                            Supabase Vault (lib/destinyOne/crypto.server.ts). Only a
#                                            fallback for local dev against a database without them.
D1_MSG_KEYS=
D1_MSG_KEY_CURRENT=
D1_SEARCH_KEY=
EXPO_ACCESS_TOKEN=
D1_APP_STORE_URL=
D1_PLAY_STORE_URL=
CRON_OPS_ALERT_RECIPIENT=
D1_OPS_ALERT_RECIPIENT=

# Feature flags (also toggleable via the `service_status` DB table, e.g. 'smart_search')
ENABLE_SMART_SEARCH=true
```

---

## Deployment & Performance

### Deployment Target: Vercel

**Why Vercel?**
- **Next.js first-party** — Built by Vercel team
- **Edge functions** — Faster redirects, rate limiting
- **ISR (Incremental Static Regeneration)** — Cache pages, revalidate on-demand
- **CDN** — Automatic global distribution
- **Analytics** — Built-in performance monitoring

**Rolling back a bad deploy:** see [`docs/deployment-rollback.md`](docs/deployment-rollback.md)
(Vercel Instant Rollback, telling members via /admin/status, then fixing forwards; migrations
are not rolled back with the code).

### Caching Strategy

| Content | Strategy | TTL | Invalidation |
|---------|----------|-----|--------------|
| Static assets (`/img`, `/fonts`) | Immutable | 1 year | Filename change |
| Home page | ISR | 30 seconds (`revalidate = 30`) | `revalidatePath("/")` |
| Sermon archive | ISR | 30 minutes (`revalidate = 1800`) | `revalidatePath("/sermons")` |
| Dynamic pages (`/[slug]`) | ISR | 24 hours | `revalidatePath("/[slug]")` |
| Redirects | Edge | Infinite | Deploy |
| API responses | None | - | Fresh on every request |
| Images | Browser cache | 30 days | `next/image` optimization |

### Performance Optimizations

1. **Image optimization:**
   - `next/image` component auto-resizes
   - Served as AVIF where the browser accepts it, WebP otherwise (`images.formats` in `next.config.ts`)
   - Source photos in `public/img` stay WebP, at most 2560px wide; the optimiser re-encodes them per request, so AVIF source files would gain nothing
   - Photo backgrounds use `next/image` `fill` + `object-cover`, never CSS `background-image: url('/img/...')`, which skips the optimiser and ships the full original
   - Lazy loading by default

2. **Code splitting:**
   - Dynamic imports for heavy components
   - Suspense boundaries for loading states

3. **Database queries:**
   - No N+1 queries (use `select()` joins)
   - Cache at Supabase level (pg_cache extension)
   - Use materialized views for complex queries

4. **Edge caching:**
   - Long TTLs on assets
   - Geography-aware CDN (UK origin)

5. **Monitoring:**
   - Sentry — server, edge and browser errors (`instrumentation.ts`, `instrumentation-client.ts`,
     `sentry.shared.ts`); inert until `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are set
   - Vercel Analytics — tracks Web Vitals
   - Vercel Speed Insights — performance timeline
   - Custom events logged to analytics

---

## Key Design Decisions & Rationale

### Decision 1: Service Role Key for Backend

**Why:** Instead of client tokens accessing database directly:

- **Security** — Client can't be trusted; always use server role for writes
- **RLS consistency** — Service role bypasses RLS; we apply auth in app code
- **Error messages** — Can give user-friendly feedback (vs. RLS "you don't have permission")
- **Audit logging** — API routes log who did what; database doesn't

### Decision 2: Supabase for Database

**Why:** Not a custom Node/Express API:

- **PostgreSQL power** — JSON, full-text search, PostGIS for geo (future)
- **RLS built-in** — Security at database layer
- **Real-time** — Subscriptions for live updates (not currently used)
- **Managed** — No DevOps overhead

### Decision 3: Server Components Over Client

**Why:** Use React server components wherever possible:

- **SEO** — Content rendered server-side, searchable
- **Security** — Secrets stay on server (not in browser)
- **Performance** — Less JavaScript shipped to client
- **Simplicity** — No useState/useEffect for data fetching

### Decision 4: AI Knowledge Base Over Retrieval

**Why:** Single `siteKnowledge.ts` instead of RAG:

- **Reliability** — Model grounded in actual facts; no hallucination risk
- **Control** — Easy to edit facts without retraining
- **Cost** — Fewer API calls (no embedding search)
- **Speed** — Lower latency (fewer round-trips)

### Decision 5: TipTap for Rich Text

**Why:** Not Slate, Draft.js, or Lexical:

- **Smaller bundle** — ~50KB gzipped (vs. 150KB+)
- **Extensions** — Underline, highlight, image, YouTube, placeholder
- **Prosemirror foundation** — Battle-tested
- **No config** — Works out of box

---

## File Manifest

### Public Pages
- `app/page.tsx` — Home (hero, latest sermon, CTAs)
- `app/sermons/page.tsx` — Sermons (video-first featured message, video archive grid)
- `app/sermons/[id]/page.tsx` — Sermon detail (video, next steps)
- `app/about/page.tsx` — About church
- `app/beliefs/page.tsx` — Statement of faith
- `app/kids/page.tsx` — Kids ministry
- `app/youth/page.tsx` — Youth ministry
- `app/young-adults/page.tsx` — Young adults
- `app/missions/page.tsx` — Missions partners
- `app/serve/page.tsx` — Volunteer opportunities
- `app/connect/page.tsx` — Connect groups
- `app/give/page.tsx` — Giving & donations
- `app/visit/page.tsx` — Plan a visit
- `app/new-here/page.tsx` — First-time visitor guide
- `app/hire/page.tsx` — Venue hire enquiry
- `app/contact/page.tsx` — Contact form
- `app/connect-card/page.tsx` — Prayer requests
- `app/alpha/page.tsx` — Alpha course
- `app/whats-on/page.tsx` — Events (ChurchSuite embed)
- `app/jobs/page.tsx` — Job listings
- `app/jobs/[slug]/page.tsx` — Job detail
- `app/shop/page.tsx` — Store (product grid)
- `app/shop/[slug]/page.tsx` — Product detail (variants, gallery)
- `app/shop/cart/page.tsx` — Shopping cart (Zustand + localStorage)
- `app/shop/checkout/page.tsx` — Stripe Payment Element checkout
- `app/shop/checkout/success/page.tsx` — Order confirmation
- `app/baptism/page.tsx` — Baptism information & registration
- `app/child-dedication/page.tsx` — Child dedication requests
- `app/safeguarding/page.tsx` — Safeguarding & child protection
- `app/governance/page.tsx` — Charity/company registration, trustees, finances & filings (live from both regulators)
- `app/help/page.tsx` — Help centre & FAQ
- `app/training/page.tsx` — /training resource library
- `app/volunteer/page.tsx`, `app/links/page.tsx`, `app/twelvetwo/page.tsx`, `app/dckids/page.tsx` — Volunteer sign-up, next-steps links, recovery info, kids camp campaign
- `app/accessibility/page.tsx`, `app/privacy/page.tsx`, `app/terms/page.tsx`, `app/data-gdpr/page.tsx` — Preferences & legal pages
- `app/[slug]/page.tsx` — Dynamic catchall (posts table)

### Admin Pages
- `app/login/page.tsx` — Staff sign-in (there is no `app/admin/login`; that path is a stale-bookmark redirect to `/admin`)
- `app/admin/page.tsx` — Admin home (dashboard)
- `app/admin/destiny-one/**` — Destiny One: overview, access requests, invites, app members, communities & groups (Destiny One Admin), safeguarding (Safeguarding Admin), app settings
- `app/admin/banner/page.tsx` — Banner management
- `app/admin/popup/page.tsx` — Pop-up management
- `app/admin/redirects/page.tsx` — Redirect management
- `app/admin/cache/page.tsx` — Cache invalidation
- `app/admin/alpha/page.tsx`, `app/admin/bible-course/page.tsx`, `app/admin/cap-money/page.tsx`, `app/admin/recovery/page.tsx` — Course event management; four-line wrappers over `components/admin/CourseAdminPage.tsx`
- `app/admin/featured-course/page.tsx` — What's On featured course picker
- `app/admin/store/page.tsx` — Store management
- `app/admin/store/products/new/page.tsx` — Create product
- `app/admin/store/products/[id]/page.tsx` — Edit product (variants, stock)
- `app/admin/store/orders/page.tsx` — Orders list
- `app/admin/store/orders/[id]/page.tsx` — Order detail (fulfillment)
- `app/admin/store/hero/page.tsx` — Shop hero slides (add/edit/reorder rotating hero)
- `app/admin/sermons/page.tsx` — Publish sermon audio to Buzzsprout; manage playlist-backed series; AI or manual speaker correction (Sermon Admin)
- `app/admin/users/page.tsx` — Admin logins and access-level roles (Super Admin only)
- `app/admin/audit/page.tsx` — Audit log: ask it in plain English, or search/filter and read the field-by-field detail. Second tab holds the weekly AI reports (Super Admin only)
- `app/admin/analytics/page.tsx` — Click analytics: Short links, In person (`/nfc` + `/links`), Whole site (Vercel Web Analytics)
- `app/admin/posts/page.tsx` — Standalone pages; search, status filter, sort, bulk publish/delete
- `app/admin/training/page.tsx` (+ `[categoryId]`, `[categoryId]/[subgroupId]`) — Training categories → sub-groups → posts

### Component Directory
- **~120 components** organized by feature:
  - Global: Header, Footer, Providers, CookieBanner, Analytics, FloatingSmartSearch
  - Admin: Sidebar, AdminHeader, AdminUI (the shared kit — PageHeader, Badge, Modal, EmptyState, SearchInput, FilterChips, ListToolbar, SortHeader, skeletons, Toggle, BulkBar; every token dark-mode aware, see "Dark mode" under Styling), AdminThemeToggle (light/dark/system control), AdminCharts (Sparkline, MiniBarRow — hand-rolled data viz, no charting library), AdminCommandPalette (⌘K + global shortcuts; its own fixed dark-glass surface, independent of the admin theme toggle), AdminTabBar (mobile bottom tab bar — glass, role-derived, view-transitioned),
    RichTextEditor (shared editor), Sheet (mobile bottom sheet), blocks/ (palette, inspector, outline, tools), posts/training/hr editors, audit/ (AuditAsk, AuditDetail, AuditReports)
    - `components/admin/hr/HrUI.tsx` is now a re-export shim over `AdminUI`. The kit used to live there, under a feature folder, with its page header named `HrHeader` — which Posts and Training both imported, reading as if those pages were part of HR. `HrHeader` remains as an alias for `PageHeader`; new code should import from `@/components/admin/AdminUI`.
  - Ministry-specific: Kids, Youth, Young Adults, Alpha
  - Governance: registration cards, trustees/directors, financial history, filings, source note
  - Shop: ProductCard, ShopProductGrid, ShopHero, cart, checkout
  - Forms: ConnectCard, ContactForm, HireForm
  - Content: Training, Jobs, HR

### Libraries (`lib/`)
- **~40 utility files** including:
  - Supabase clients (admin, browser)
  - API wrappers (YouTube, OpenAI, Resend, Stripe, Companies House + Charity Commission)
  - Domain logic (sermons, jobs, HR, training, shop)
  - Email templates
  - Rate limiting (in-memory), auth is handled by `middleware.ts` (no `roles.ts`)
  - Feature flags (`serviceStatus.ts`)
  - Admin shell: `adminNav.ts` (the one navigation registry), `useAdminList.ts`
    (list search/filter/sort), `useAdminSession.ts`, `adminRecents.ts`, `csv.ts`,
    `adminTheme.ts` (light/dark/system theme store)
  - Audit log: `audit.ts` (vocabulary + diffing + redaction), `audit.server.ts`
    (`recordAudit()`, the only writer), `auditAI.ts` (tools + prompt),
    `auditEmail.ts` (the weekly report email)
  - Notification center: `notify.server.ts` (`recordNotification()`, the one
    writer — writes the row then Broadcasts it, never throws), `useNotifications.ts`
    (the client bell hook — fetch + per-role Realtime subscription)
  - Click analytics (`/admin/analytics`): `engagement.ts` (vocabulary + wire
    format), `engagement.server.ts` (`recordEngagement()`), `botDetect.ts`
    (crawler/device/OS/browser detection), `track.ts` (client `sendBeacon`),
    `vercelAnalytics.server.ts` (Vercel Web Analytics API wrapper),
    `linksSteps.ts` (the `/links` database-down fallback, shared with the beacon validator),
    `useEngagementRollup.ts` (the fetch hook the page's tabs share)

### API Routes (`app/api/`)
- **Admin endpoints:** Banners, redirects, pop-ups, cache revalidation, posts, training, alpha-events, featured-course, HR, store management,
  plus `me` (signed-in identity + roles), `search` (role-filtered cross-section record search behind the ⌘K palette),
  `notifications` (the notification bell's feed: `GET` for the role-filtered list with the caller's read state folded in,
  `/[id]/read` and `/read-all` to mark read — every admin may call it and it narrows the rows itself, like `search`),
  `audit` (the audit log: list, `ask` for the plain-English answer, `reports` for the weekly ones — Super Admin only)
  and `analytics` (`engagement_rollup` for Short links/In person, `analytics/site` for the Vercel panel — Site Admin or Super Admin)
- **Cron endpoints (`/api/cron/*`, `CRON_SECRET`-gated, scheduled in `vercel.json`):** `analytics-anonymise` (daily,
  nulls old `engagement_events` IPs), `hr-review-reminders` (daily),
  `audit-weekly-report` (Sunday evening — writes and emails the week's admin-activity report, then
  runs the audit-log retention purge and `purge_old_notifications()`), `ip-reputation-refresh` (weekly — refreshes the VPN/Tor/
  datacenter/Private-Relay range lists behind `engagement_events.ip_category`), `design-deliverables-purge`
  (daily — deletes design deliverables the requester confirmed at least 48h ago)
- **Public endpoints:** `/api/chat` (Smart Search tool-calling chat, per-IP rate-limited), YouTube (videos/status/thumbnail/live), Alpha info, training unlock + read timer (`/api/training/posts/[id]/timer`), `/api/track` (click-analytics beacon for `/nfc` and `/links`)
- **Store endpoints:** Stripe checkout + Payment Element, order management
- **Webhooks:** Stripe only (`/api/webhooks/stripe`) — no GitHub or Vercel deployment webhook route
- **App BFF (`/api/app/v1/*`):** Backend-for-frontend routes serving the native iOS app. Because the
  Swift client cannot import `@destiny/shared`, every one of these routes fully normalises its payload
  server-side (absolute URLs, timezone-qualified timestamps, sanitised HTML, real booleans) and wraps
  it in a versioned envelope (`{ status: "ok"|"degraded", generatedAt, data, notice }`) via
  `lib/appApi.ts` + `lib/appSerializers.ts`. Absolute URLs are stamped from `SITE_ORIGIN`, which
  resolves in order `NEXT_PUBLIC_SITE_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → the Vercel literal
  (`https://destinychurch.vercel.app`), so emitted thumbnail/event/`.ics` links always point at the
  origin that serves this app rather than the church's `destinytees.uk` nginx site. Seven endpoints:
  - `config` — remote config for the More tab (ChurchSuite form links, service times, venue, giving
    URL, `minSupportedBuild` kill switch); `revalidate = 300`.
  - `home` — the whole Home screen in one request (featured event, next service, live status, latest
    sermon, latest podcast episode) to avoid five cold-launch round trips.
  - `events` / `events/[slug]` — the events feed, built with `buildEventIndex` so app and web share the
    same slugs; the full payload ships in the list response so the detail screen needs no network.
  - `sermons` — YouTube sermon videos; a quota trip degrades (with a "Watch on YouTube" link) rather
    than errors.
  - `podcast` — the DCTV Buzzsprout feed (direct-MP3 `audioUrl` for AVPlayer range streaming).
  - `live` — live-stream status, polled every 30s, mirroring `contexts/LiveContext.tsx`'s offline grace.
  - A degraded response overrides the caller's cache down to `s-maxage=30` so a ChurchSuite blip isn't
    pinned in the edge cache for the full TTL. Dev-only `?simulate=degraded|empty|error` exercises the
    app's non-happy states (hard-disabled in production). The legacy `/api/app/events` route is removed.

### Mobile App (Native SwiftUI iOS)
The Expo/React Native scaffold was removed in favour of a **native SwiftUI app** (commits `3f68680`
onward). The app lives in `mobile/` and is a pure renderer over the `/api/app/v1/*` BFF — it does no
feed normalisation of its own, because the BFF already does all of it.
- **Project & build.** Swift 6 with `SWIFT_STRICT_CONCURRENCY: complete`, built against the iOS 26 SDK
  (which opts standard components into Liquid Glass) with an iOS 18 deployment target. The Xcode project
  is **generated, not committed**: `mobile/project.yml` is the XcodeGen source of truth (sources are
  globbed, so adding a Swift file needs no project edit), and `mobile/Makefile` wraps the
  `xcodegen generate` + `xcodebuild` flow (`make project` / `make build` / `make test` / `make launch`).
  Bundle id `uk.destinytees.app`, portrait-only, iPhone + iPad. `DC_API_BASE` is set per-configuration
  (`http://localhost:3000` in Debug, `https://destinychurch.vercel.app` in Release). The Release base
  points at the Vercel origin that actually serves this Next.js app, **not** the church's public
  `destinytees.uk` domain (currently an nginx site that 404s every `/api` route); it moves back to the
  public domain only once that domain is pointed at Vercel.
- **Structure** (`mobile/DestinyChurch/`):
  - `App/` — `DestinyChurchApp` entry point and `RootTabView`, the five-tab shell
    (**Home / Sermons / Events / Give / More**). Live is deliberately *not* a tab — it surfaces as a
    Home hero card, a Sermons badge, and a More row instead.
  - `Features/` — one folder per tab (`Home`, `Sermons`, `Events`, `More` incl. `GiveView`), each with
    its SwiftUI views and an `@Observable` model.
  - `Networking/` — `APIClient` (the single network entry point; `Endpoint` enum is the only place a
    path string appears), `Envelope` (decodes the BFF's status/notice wrapper), `APIError`, `LoadState`.
  - `Models/` — `Codable` mirrors of the BFF payloads (`AppConfig`, `EventSeries`, `Sermon`,
    `PodcastShow`).
  - `Design/` — `Brand` (colours), `Typography`, `GlassSurface`, `StateContainer` (loading/empty/error
    scaffolding), `ComingSoonView`.
  - `Web/` — `BrowserView`, an in-app browser for ChurchSuite forms opened from the More tab.
  - `Resources/` — `Info.plist`, `config-fallback.json` (a baked-in copy of `/api/app/v1/config` so the
    first launch has content before the network returns), and the generated `Assets.xcassets`.
- **Generated assets.** `scripts/generate-ios-assets.mjs` (`npm run gen:ios-assets`) rasterises the app
  icon and launch logo from the brand SVGs in `public/` and emits colorsets from
  `packages/shared/src/design/tokens.ts`, so the app's colours can never drift from the website's.
- **Remote config.** The More tab, giving link, service times and venue all render from
  `/api/app/v1/config`, so changing a ChurchSuite form slug is a server-side JSON edit, not an App Store
  release; `minSupportedBuild` in that payload is a kill switch for a bad build.
- **`packages/shared/`** (`@destiny/shared`) is an npm workspace of framework-agnostic
  types/logic shared by the web app and the App BFF (the native app consumes it only indirectly, via
  the BFF's JSON). It ships raw TypeScript
  (Next transpiles it via `transpilePackages: ["@destiny/shared"]`). Modules:
  - `src/churchsuite/events.ts` — `ChurchSuiteEvent`, `deduplicateEvents`, `fetchChurchSuiteEvents`,
    `churchSuiteEventUrl`, `eventSignupUrl`, `stripEmoji`, `eventDescriptionText`, and `eventImage`.
    Two feed shapes to be careful with: `images` is an empty **array** when an event has no artwork,
    and the `thumb/sm/md/lg` entries are *objects* whose URL sits on `.url` (only the `original_*`
    keys are bare strings) — always go through `eventImage`, which guards both.
  - `src/churchsuite/dates.ts` — `parseFeedDate` and friends. The feed sends
    `"2026-07-30 00:00:00"` (a space, not `T`), which Safari parses as Invalid Date, so **every**
    read of a feed timestamp goes through `parseFeedDate` and that fix lives in one place.
    `isUpcoming` compares `datetime_end`, so a multiday event already in progress stays visible.
  - `src/churchsuite/series.ts` — `buildEventIndex`, the single source of truth for event slugs
    (grid, cards, detail pages, sitemap and the admin picker all read it).
    Groups occurrences by `sequence ?? id` — ChurchSuite's `sequence` is the series key, so the
    seven "Destiny 12:2" rows collapse to one entry. Slugs are assigned in date order, so the
    soonest event wins a contested name and later claimants take an identifier suffix.
  - `src/churchsuite/sanitize.ts` — `sanitizeEventHtml`. An allowlist rewriter that drops every
    attribute except a validated `href`, because the live feed carries `class="branded"` and
    `style="color:#f9c100"` (invisible on white) written against ChurchSuite's own stylesheet.
    Any `<` or `>` left in a text run is written as an entity, so a tag the feed never closed
    can't be completed by the closing tags the rewriter adds (`tests/unit/event-html.spec.ts`).
    Dependency-free on purpose: `isomorphic-dompurify` drags jsdom into the server bundle, which is
    the trap commit `2185023` had to unwind at the 250MB function limit.
  - `src/churchsuite/ics.ts` — `buildIcs`. Emits local wall-clock times with `TZID=Europe/London`
    plus a `VTIMEZONE` block rather than converting to UTC, so DST is the calendar client's problem.
  - `src/design/tokens.ts` — canonical DC brand palette/typography (pillar colours, accent,
    gradient), matching `app/globals.css`.
- **`docs/mobile-app-scope.md`** (+ printable `docs/mobile-app-scope.pdf`) remains the scoping
  document — BFF architecture, a self-hosted Matrix homeserver for group chat with safeguarding
  constraints (adult/minor boundary via ChurchSuite DOB data), ChurchSuite API integration, and
  payments/sermon-feed reuse. It now also includes **Appendix A (ChurchSuite API v2 technical
  reference)** and **Appendix B (Apple Human Interface Guidelines considerations)**. Phase 1
  (the native SwiftUI tab shell over the `/api/app/v1` BFF) is now built. **Chat has since moved
  off Matrix** — see Destiny One below.

### Destiny One (Expo, iOS + Android) — `apps/destiny-one/`
The members' messaging app — "WhatsApp Communities" with department sub-groups, under the
safeguarding rules in the `d1_*` schema (§29). **Separate from the Swift app in `mobile/`**, which
remains the content app (sermons/events/give). Chat was scoped on a self-hosted Matrix homeserver;
it was built on Supabase instead (Postgres + triggers + Realtime Broadcast) because it needed
shipping urgently, needs no new server to run and patch, and the safeguarding rules sit in the
same database as the data rather than in a separate Synapse module.
- **Status: every screen built on the complete backend.** Built from the Claude Design prototype
  (`DestinyOne.dc.html`, project "Destiny One") and `docs/destiny-one-ui-spec.md`. Chosen variants:
  **1B "Cards and filters" chat list** (All / Unread / Favourites / News chips, one rounded card per
  community with "See all", count badges; the community with the newest message comes first, `newestFirst` in
  `src/lib/chatOrder.ts`, as the server sends them in no set order; Archived is the last row) and **1F "Avatars" conversation** (bubbles; the sender's avatar beside the last
  message of a run and their name above the first). Not yet run on a device: there's no Xcode on
  the dev Mac, so it has only been checked with `expo export` and a web preview on mock data.
- **Routes (`src/app/`):** `index` (launch gate → `routeFor(me)`), `welcome` (A1), `email` (A2),
  `code` (A3), `request` (A5), `waiting` (A6–A8, copy from `me.onboardingMessage`), `notices` (A9),
  `(tabs)/{chats,find,profile}` with a floating glass tab bar (Chats / Search / Profile; there's no
  Groups tab, since Chats already shows every community and "See all" opens `community/[id]`), `group/[id]` (B3 conversation),
  `group/[id]/info` (B6; leaders: rules panel, make admin / remove), `group/[id]/media` (Photos and files: a photo grid that opens the viewer and a file list, where voice messages play in place and videos open in the app's player, newest first, older pages on scroll; cached as `["media", groupId]`, kept current by the same Realtime events as the chat), `group/[id]/edit` (C4),
  `community/[id]` (B2), `new-group` (C1, modal, with its own stack: `new-group/people` is Add people), `add-people` (C2; `?groupId` adds to a group,
  `?communityId` picks for New group), `notifications` (D2 + per-group mute), `search` (full-screen search opened from a chat; the
  Search tab `(tabs)/find` uses the same `SearchView` component), `report` + `report-sent` (B5), `feedback` (D5, Profile → Send feedback, where they pick a problem or an idea;
  `?kind=problem|idea` picks for them; also reached by shaking the phone, see below), `chat-safety`,
  `help` (Profile → Help: short answers grouped by topic, one open at a time, with Report a problem underneath), `whats-new` (Profile → Support, or tap the version once: release notes by version, `RELEASES` in `src/lib/releases.ts`), `release` (the release splash, a full-screen modal shown once per release: every X.X release, and an X.X.X patch only if its `RELEASES` entry has `splash: true`; last-seen kept in AsyncStorage `d1.releaseSplash.seen.v1`, new members are marked seen when they accept the notices; logic in `src/lib/releaseSplash.ts`), `update-available` (optional update prompt, a fit-to-content form sheet pushed over Chats once per version when `latestVersion`'s X.X is newer than the app's; patch numbers ignored; never blocks; waits for setup and the release splash; seen-state in AsyncStorage `d1.updatePrompt.seen.v1`, marked as it opens; Update opens `storeUrl`, Not now closes), `beta` (hidden: tap the version at the bottom of Profile 10 times within 2s gaps; "Become a beta tester?" modal that sends a request to the feedback inbox so an admin adds the person's email to the nightly TestFlight group; asked-state kept on the phone in AsyncStorage `d1.betaRequested.v1`), `viewer`, `message-info`, `forward`, `share`, `events`, `send-event` (v0.8, see below), `delete-account` (D3, type DELETE), `accounts` (account switcher, a fit-to-content form sheet), `add-account` (Profile → Add account: Add child / Add admin account, a form sheet), `password` (password sign-in) and `set-password` (Profile → Password).
- **Profile tab** (`(tabs)/profile/index.tsx`) is grouped like iOS Settings: the name card (tap the
  picture to change it, the name to open `edit-name`), then headed sections Account (email,
  password, add/switch account), Preferences (notifications, appearance, app icon), Privacy and safety
  (read receipts, blocked people, chat safety), Support (help, what's new, send feedback, and `about`: the privacy
  notice, terms and Bible copyright) and Your data. Download my data saves a dated `.json` file to the cache folder and opens
  the share sheet on it (iOS); Android's share sheet can't take a file URL, so it still shares the text.
- **Notification actions** (`src/lib/notificationActions.ts`): message pushes carry `categoryId:
  "message"`, so they offer **Reply** (a text field; needs the phone unlocked, `isAuthenticationRequired`)
  and **Mark as read**, neither of which opens the app. The push's `data` has `groupId`, `messageId` and
  `memberId` (which account it's for). A notification for another account on the phone uses that
  account's own API client (`apiFor`). iOS delivers the response to the listener in `_layout.tsx`;
  Android to a background task (`expo-task-manager`, `registerTaskAsync`). A reply that fails posts a
  local "Your reply wasn't sent" notification rather than vanishing.
- **Share into Destiny One** (`share.tsx`, `+native-intent.ts`): `expo-sharing` adds an iOS share
  extension (target `expo-sharing-extension`, app group `group.uk.destinytees.one`; EAS provisions both)
  and Android share intents. Text, one link, up to 5 photos or one PDF. The extension opens the app on
  an `expo-sharing://` link, which `+native-intent.ts` sends to `/share`: a preview of what's coming in,
  then every chat you can post in (active, and Announcements only where you're an admin). Pick one and
  it's sent, then that chat opens. Photos go through `cleanImage` like any other; anything else is
  refused with a reason. Signed out: "Sign in first".
- **Church tab** (`(tabs)/church/index.tsx`, sections in `components/ChurchHome.tsx`, shared pieces in `components/ChurchParts.tsx`; redesigned in 0.23, see "Destiny One 0.23: the Church tab" below; on iOS 26 it sits in a one-screen stack, `components/NativeHeaderStack.tsx` (as Search and Profile do), for the system large title and scroll edge effect).
  Giving opens the website's `/give` in the phone's browser, outside the app, for App Store Guideline 3.2.2. The tab bar is Chats, Church, Search, Profile; Search no longer lists events.
- **Team checklists** (0.15.0, design B "Today's shift", picked by Kai 2026-12-17; `components/Serving.tsx`,
  `checklists.tsx`, `checklist/[slug]/index.tsx` and `finish.tsx`): on the ChurchSuite rota this week, the
  Church tab shows a dark "You're serving today: Sound" card (progress ring, who else is on, Start /
  Carry on) and "Open a different checklist". Not on the rota, or ChurchSuite down: a Serving list of
  teams that open to their checklists (design A1, Kai: "If churchsuite is down allow them to use A1").
  The checklist shows one part at a time (Before / During / After) with big tick rows and Next; Finish
  lists what's not ticked, who served with you (from the rota, editable), any numbers, three questions,
  and sends to the team's leaders. Ticks and answers live on the phone per account, checklist and day
  (`state/checklistProgress.ts`, AsyncStorage) until sent.
  The Church icon is our own (`assets/tabs/church*.png`, template images), because Apple has no
  church symbol. The Profile icon is your photo, drawn by `TabAvatar.tsx` once per photo and tint.
  iOS returns no image if that happens as the app leaves the screen, so an empty snapshot is never
  used: it's retried, and the person symbol shows until a real one arrives.
- **Service plan and songs** (built as 0.20.0, shipped in 0.22.1; `service-plan/[id].tsx`, `songs.tsx`): from ChurchSuite Planning. On the
  rota this week, the Church tab's serving section has a "Service plan" row (with or without a checklist) that
  opens the running order, with my own team's notes picked out; it refreshes every 2 minutes while open.
  Everyone gets "Songs from Sunday" above Give after the service. Both are hidden when Planning can't be read.
- **Event page and RSVPs** (`event/[slug].tsx`, `components/Rsvp.tsx`): picture, when and where,
  Going / Maybe (tap again to take it back; `answerEvent()` in `queries.ts` updates the list straight
  away and rolls back on failure), summary, Share to a chat, Full details on the website. Adult leaders
  also see who's going and who might (`useRsvpPeople`). Opened from the Church tab, Upcoming events and
  an event card in a chat (which passes `webUrl`, so a finished event can still open on the website).
- **Upcoming events** (`events.tsx`, `send-event.tsx`, `src/lib/events.ts`): the whole calendar,
  searchable, pull to refresh, from the Church tab's See all. Tap for the event page; press and hold for
  Share to a chat (`send-event`) or View details. Cached as `["events"]`, stale after 5 minutes (it
  carries RSVP counts and the calendar isn't on Realtime). `EventRow` is shared with the composer's
  event picker and shows your answer.
- **Typing** (`src/state/typing.ts`): a memory-only store fed by the `typing` event (never me, never
  someone I've blocked). Each event shows that person for 6 seconds; their message arriving clears them.
  The chat header's subtitle swaps the member count for "Leah is typing…" / "Leah and Sam are typing…" /
  "3 people are typing…". `typingPing` throttles the API call to once every 4 seconds per group.
- **Bad connections.** Every API call gives up after 30 s (`timeoutMs` in `createDestinyOneClient`; forward
  and data export get 2 minutes) and fails as `network`, so a message turns to "not sent" instead of
  sitting on "sending". A retry reuses the message's `clientId`, so it can't post twice
  (`useConversation`, `send-event`, `share`). `share.tsx` also remembers how far each chat got and
  carries on from there.
- **Photo zoom on Android** is our own pinch and drag (`PinchPhoto` in `viewer.tsx`, sums in
  `src/lib/zoom.ts`, unit-tested): Android's scroll view can't zoom. iPhone uses the native one.
- **Camera and microphone permission text** (`app.json`) is set by several plugins (`expo-image-picker`,
  `expo-camera`, `expo-audio`) and must be the same in each: `false` in one deletes what another wrote.
  That crashed the in-app camera on iPhone and removed the camera permission on Android. Checked by
  `destiny-one-permissions.spec.ts`. A change here needs a new native build.
- **Photo viewer** (`viewer.tsx`, a transparent full-screen modal): tapping a photo in a chat opens it
  on black. Pinch or double-tap to zoom (the native scroll view's zoom), swipe sideways through every
  photo the chat has cached, swipe down to close, tap to hide the bars. Save to Photos asks for add-only
  access on iOS (`expo-media-library`, `savePhotosPermission`; it can't read the library); Android
  opens the share sheet instead, so the app never needs Google Play's photo-access permission
  (`granularPermissions: []`, and `READ_MEDIA_VISUAL_USER_SELECTED` / `WRITE_EXTERNAL_STORAGE` are in
  `blockedPermissions`). Share downloads the file to the cache folder first (`src/lib/media.ts`),
  since attachment links are private and short-lived. The message menu has Share for any photo or
  file. PDFs still open in the in-app browser.
- **Leaked passwords.** With Supabase's leaked password protection on (Auth settings, Pro plan), a
  new password found in a known data breach is refused with `AuthWeakPasswordError` (reason `pwned`).
  `setPassword` (`src/lib/auth.ts`) turns that into `PasswordRejectedError`, and `set-password` shows a
  card saying the password has been leaked, clears the field and asks for a different one. Signing
  in with an existing password that has since leaked still works, but Supabase flags it
  (`weakPassword`), so `password` offers "Change password", which opens `set-password?leaked=1` with
  the same card. The wording is `passwordRejection()` in `@destiny/shared` (unit-tested), shared with
  the website's `/admin/reset-password`.
- **State:** `src/state/session.tsx` (auth session, `me`, the communities list, the Realtime hub,
  catch-up, `routeFor`, `errorMessage`); `src/state/picker.ts` (Add people selection for New group).
- **Bible (app).** `components/VerseCard.tsx` under a message (and in sermon notes and the Verse
  screen): the reference, about six verses (cut at eight lines with Read more, opening `app/passage.tsx`; whether it was cut is
  measured, not guessed from the length), the
  version and copyright on one line (YouVersion asks for it near the words; tapping it, or Profile → Bible
  copyright, opens the whole notice in `app/bible-copyright.tsx`), and **Read in Bible App** (`lib/bible.ts` `openInBibleApp`: the bible.com
  link, a universal link the YouVersion app claims, so it opens the app when installed and the browser
  otherwise). Words come from `api.passage` via `usePassage` (cached an hour on the phone). "Couldn't load
  this verse" when unavailable; a verse the version doesn't have says so instead. References being typed are looked
  up once typing stops (`lib/useSettled.ts`), to spare YouVersion's hourly limit. The + menu has **Verse** (`app/verse.tsx`: tap a book, chapter and verse or range in
  `components/VersePicker.tsx`, or type a reference; see it, and send it as a message, which gets a card. Verse
  counts are built in, `packages/shared/src/destinyOne/bibleVerses.ts`); the message menu has **Remove verse card** on your own. Chats shows
  **Verse of the day** (`components/VerseOfTheDay.tsx`) under the Welcome checklist: a slim strip (reference and
  one line) that a tap morphs into the full card. Hidden from
  Appearance (`state/verseOfDay.ts`) or the card's **More** button, and silently when it can't load. The words are
  set in a serif over one of the bundled wallpaper photos, a different one each day, with **Read**, **Send**
  (to a chat), **Share** (system share sheet: words, reference, version and bible.com link) and **More**
  underneath; the card and **Read** open the whole chapter (`/passage?whole=1`), with section headings and
  verse numbers (`bible/passage?layout=1`, parsed by `packages/shared/src/destinyOne/bibleLayout.ts`, falling back
  to plain text), whose Bible App button carries on from the next chapter; the passage screen has
  **Share to a chat** (`app/share-verse.tsx`, which asks before sending). **Sermon notes** (Church → Watch and listen → Sermon notes, `app/notes/`,
  `state/notes.ts`): on the phone (and in an iPhone's iCloud backup, see **iCloud Backup**), per member, wiped on sign-out; since 0.24 laid
  out like Apple Notes: one page whose first line is the title, and a glass formatting bar over the keyboard
  (`components/NoteToolbar.tsx`: text styles, checklist, verse, photo, bold, italic, underline, strikethrough, highlight,
  link, lists, quote, alignment, move line up or down). The editor is the phone's own text view, from the native library
  `react-native-enriched-html`, so adding or updating it needs a new build. It has no tables, indents or drawing. A note
  is stored as the editor's HTML (`html`), with `title` and `body` kept beside it as plain words for the list, search, verse
  cards and sharing; `lib/noteHtml.ts` (pure, unit-tested) reads and rewrites that HTML a line at a time. Notes from before
  0.24 have no `html` and are converted when opened ("# " headings, "- " bullets), then saved with it once changed.
  Photos (`lib/notePhotos.ts`) are shrunk, stripped of location and kept in `note-photos/<member>/` in the documents folder,
  saved in the note by that relative path because iOS moves the app's folder; ones no note uses are deleted. A note left
  empty isn't kept. **Verses in place** (`lib/noteVerses.ts`): a typed reference of up to 8 verses gets its words in a quote
  under its line, with "John 3:16 NIVUK" after them, once you leave the line or pause after a reference on its own.
  What was placed is kept in the note's `verses` (so deleting a quote doesn't bring it back) with the copyright line,
  which shows at the end while the quote is there. References in the title, a quote or a numbered list, longer passages,
  and ones that can't load show as verse cards at the end instead. **Add verse** adds a reference under the line you're on.
  **Sermon timestamps** (`lib/noteMoments.ts`): with a podcast episode open, the bar's clock puts a link like "12:34"
  (`destinyone://player?episode=…&at=…`) at the start of the line. Tapping it while reading plays from there; while
  editing it offers **Play from 12:34**. The mini-player shows at the foot of a note you're reading. YouTube videos
  can't be marked. **Share** sends the words (not photos, nor the verses we put in) to a chat as one message, whose first
  reference gets the card. The list (`app/notes/index.tsx`) is searchable, with pinned notes first and the rest grouped by
  date (`lib/noteGroups.ts`): swipe left to pin, move or delete. **Folders** (`state/noteFolders.ts`,
  `notes/folder` to name one) are chips along the top; deleting one keeps its notes. **Recently deleted** (`notes/bin`)
  keeps notes 30 days (`deletedAt`), photos included. A sermon
  card in chat has **Take notes**, which starts a note titled with the sermon and date. The Church tab's
  "Take notes" waits for the Church tab (V1).
- **Discover groups (app).** The Search tab has a **Discover groups** row above the results
  (`app/discover.tsx`). Since 0.23.6 it shows the Church tab's Connect Groups in the same cards
  (`components/ConnectGroupList.tsx`, shared with `connect-groups/index.tsx`). Chats open to new people come first,
  under "Chats you can join", only when there are any: **Ask to join** opens `app/join-request.tsx` with an optional
  note; a waiting request shows Request sent with Undo, a declined one when they can ask again. Leaders get, on Group info,
  **Discover groups** (`group/[id]/discover-settings.tsx`: on/off, one-line description, meeting day, area;
  it says whether a safeguarding admin has marked the group suitable for under-18s) and **Requests to
  join** with a count (`group/[id]/join-requests.tsx`: name, note, Add to group or Decline). The Welcome
  checklist's group step now mentions Discover.
- **Prayer requests (app).** The composer's + menu has **Prayer request** (`app/group/[id]/prayer.tsx`,
  500 characters, with a short note on what the group will see; sent from the chat through
  `state/prayerDraft.ts` and `useConversation.sendPrayer`, so a failure shows "Not sent. Tap to retry.").
  `PrayerCard` in `MessageBubble.tsx` shows the text, an **I prayed** button for everyone but the author
  (optimistic, `useConversation.pray`), the count ("12 people prayed"; tap it for names,
  `app/group/[id]/prayed.tsx`) and, for the author, **Mark as answered**
  (`app/group/[id]/prayer-answer.tsx`, optional update). Realtime `prayer_tap` and `prayer_answered`
  keep every phone in step (`lib/queries.ts`). Group info has a **Prayer** row
  (`app/group/[id]/prayers.tsx`: open, then answered, newest first, "Show in chat"). Notifications has
  the **Daily prayer summary** switch, off by default.
- **Scheduled messages and poll deadlines (app).** Holding Send in the composer offers **Schedule**
  (leaders and group admins; with other accounts signed in it sits above "Send as"). That opens
  `app/group/[id]/schedule.tsx`, fed by `state/scheduleDraft.ts` (what the composer or the Poll screen
  had), with a day-and-time `components/WhenPicker.tsx` built on `@react-native-community/datetimepicker`
  (two compact pickers on iPhone, the platform dialogs on Android, which has no combined one; a native
  module, so a dev build is needed). The time is shown in UK time (`formatUkTime`) whatever the phone's zone
  is. When it succeeds the chat's message box empties (`scheduleDraft.done` clears the draft and ticks
  `useScheduleDone`, which remounts the Composer). A **Scheduled** row at the top of the chat shows how
  many are waiting and opens `app/group/[id]/scheduled.tsx` (tap to change the time, Send now, Delete).
  The **Poll** screen gained **Closes** (no deadline, in 1 hour, end of today, tomorrow, or a chosen time),
  **Pin the result** (leaders and admins) and **Schedule for later**. A poll shows "Closes Sat 14 Nov,
  18:00" and then "Closed" (it flips by itself at the deadline, and on the `poll_closed` realtime event),
  and its options stop taking taps; the message menu has **Close poll** for its author, leaders and admins.
  The Schedule screen also composes: the message text is editable there, **Add photo** (picked, cleaned
  by `cleanImage` and uploaded when it is scheduled) or **Add event** (the event picker with `?for=schedule`
  hands its choice to `scheduleEventTarget(id)`, not the chat underneath), and the Scheduled list has
  **Schedule a message** to start one from scratch. A waiting message's time and text can be changed.
  Small external stores hand things between screens: `pollDraft.ts` and `eventPick.ts` (a poll or
  event composed on its own screen, sent by the chat that opened it), `topButtons.ts` (what the shared top buttons do on the current screen), `jump.ts` (a search result
  asking its chat to show one message) and `notificationTap.ts` (a tapped notification waiting for
  the app to be ready). Each is addressed to one group id, because more than one chat can be mounted
  at once (chat A → info → search → chat B) and each would otherwise act on it.
- **Drafts** (`src/state/drafts.ts`): leave a chat half-way through a message and the text is still
  in the box when you come back, and the chat list shows "Draft: …" on that chat. Memory only (nothing
  typed is written to the phone), keyed by member and group, forgotten on sign-out. The composer saves
  on every keystroke silently; the list hears about it once, when the chat closes.
  `src/lib/useConversation.ts` owns a chat: paging, optimistic sends with "Not sent. Tap to retry.",
  uploads, reactions, deletes, read receipts.
- **Welcome checklist** (`src/state/welcomeChecklist.ts`, `src/components/WelcomeChecklist.tsx`): a
  card under the Chats title with four first steps that tick themselves: add a profile picture,
  turn on notifications, open a first group chat, read "How your chats are kept safe". The picture
  (`me.avatarUrl`) and notifications (`Notifications.getPermissionsAsync`, re-checked on focus and
  when the app returns) are read live; only "opened a group" and "read the safety screen" are stored,
  with the time the card was first shown and whether it was dismissed (its close button, or a swipe). That record is on the phone
  only (AsyncStorage `d1.welcome.v1.<member id>`), so there is no server or database work, and it is
  forgotten on sign-out. The card shows for 14 days from the first time a member opens the version
  that has it (members have no sign-up date, so existing members see it once too), goes when all four
  are done, and a swipe hides it for good. Under-18s see the same steps. Unreadable storage hides the
  card. A peek from the chat list does not count as opening a group.
- **Data cache — instant screens, database-driven updates.** All app data lives in one TanStack
  Query cache (`src/lib/queryClient.ts`), saved to AsyncStorage (one file per account,
  `d1.cache.v2:<member id>`; see Accounts below) and restored at
  launch, so the app opens straight onto the last known chat list and any chat opened before
  renders on its first frame. `staleTime: Infinity`: **nothing is re-fetched because a screen
  mounted or a tab was pressed.** Keys and hooks are in `src/lib/queries.ts` (`["me"]`,
  `["communities"]`, `["community", id]`, `["group", id]`, `["messages", groupId]`; directory
  searches are memory-only). Data changes reach the app in three ways:
  1. **Realtime events** — `src/lib/realtime.ts` runs one hub that joins `d1-member:<me>` and
     `d1-group:<id>` for *every* group in the chat list (not just the open chat). `applyEvent()`
     patches the cache straight from the payload: a new message updates that chat's messages, the
     row's last message, and its unread count (not for my own messages or the chat on screen);
     deletes, reactions and pause state patch in place; member changes, joins/leaves and
     `group_updated` (rename, description, icon) mark the affected entries stale so they re-fetch in
     the background. No database change was needed: everything goes through `d1_emit`.
  2. **Catch-up** — Broadcast doesn't replay, so the whole cache is marked stale (on-screen entries
     re-fetch quietly, others when next opened) on cold start, on returning after more than 30s
     in the background, and when the member channel re-joins after a socket drop. A re-fetched
     message page is **merged** by id; if it doesn't overlap the cached messages the old copy is
     replaced, so a long absence can't leave a silent gap. The newest page can't show that an *older*
     cached message was deleted, so catching up (and each launch) also runs `syncDeletions()`, which
     applies `GET deletions` to every cached chat and remembers how far it got (`["deletionsSeen"]`,
     saved with the cache). And once the chat list has come fresh from the server, `dropLeftChats()`
     drops the saved messages, media and files of any chat that isn't in it (removed while offline);
     a chat on screen at that moment is dropped as it closes.
  3. **The app's own writes** update the cache from the server's reply or optimistically (sends,
     reactions, leave group/community, mute, edit, new group). Nothing waits on a chat-list refresh.
  Rows prefetch on touch-down (`prefetchGroup`). Only the newest 60 messages per chat are saved to
  disk, never unsent ones. Sign-out, and a different member signing in, wipe that account's cache
  (`clearCache`). `gcTime` is `Infinity` on purpose: a finite 30 days overflows `setTimeout`'s
  24.8-day limit and fires at once, dropping every chat not on screen.
- **Accounts: several on one phone, quick switching** (`src/lib/accounts.ts`, `accounts` route).
  **Double-press the Profile tab** to hop to the most recently used other account (two accounts simply
  toggle), with a "Switched to X profile" banner (`SwitchBanner`, picture included, 2.5 s, Reduce
  Motion fades instead of sliding); hold the Profile tab, or Profile → Switch account, for the full
  list. Each account has its own "slot": its own
  Supabase client and session under its own Keychain key (`d1.auth.<slot>`; slot `0` keeps
  supabase-js's default key, so single-account installs carry straight over). Switching changes the
  active slot and never signs anyone out or moves tokens between clients. Only the active slot
  auto-refreshes and holds Realtime channels. Rules worth knowing:
  - **Order of a switch** (`runSwitch` in `session.tsx`): save the cache now → activate the other
    slot → cancel in-flight queries and empty memory → restore that account's file. Anything
    fetched after activation runs as the new account; requests from the old one are cancelled
    rather than landing in the new cache.
  - **Cache writes are keyed by the data's owner**, not "whoever is active": `serialize` prefixes
    the `me` id and the storage wrapper writes to that account's file. The persister throttles, so
    a write queued just before a switch can land after it; this keeps it in the right file. Data
    with no `me` is never saved. The old `d1.cache.v1` is handed to slot `0` once.
  - **Add account** (Profile, under the name) offers **Add child** and **Add admin account**. Both are
    ordinary sign-ins to accounts that already exist, in "add mode": the current account stays
    active until the new one has passed `auth/link` and `checkAddedAccount` (child needs `isAdult`
    false; admin needs `D1Me.isStaff`, computed server-side from `admin_roles`). A wrong kind is
    dropped from this phone only (no global sign-out) and the current account is untouched. The kind
    is a label on the saved account (`Account.kind`), never a permission.
  - **Listed but signed out** (0.23.2): the active slot can have a saved account and no session. The
    session lives in the Keychain for this device only and the list doesn't, so a phone restored from
    a backup starts this way. Accounts then shows "Signed out. Tap to sign in" with **Remove**;
    `removeAccount` only refuses the active slot while someone is signed in to it.
  - **Send as** (`Composer` hold-Send, `SendAsMenu`, `useConversation.sendAs`): holding Send (350 ms,
    with a haptic) offers your other signed-in accounts that are in this group, and the message is
    posted with that account's own token (`accounts.apiFor(slot)`), so authorship, membership,
    freezes and reports are exactly as if it sent from its own phone. **Never from or as a child
    account** (`canSendAs` / `sendAsCandidates`, which also treat any under-18 account as a child,
    whatever its label); the hold is only wired when another account exists and the active one is
    not a child, so a slow tap on Send still just sends.
  - **Pure rules** live in `packages/shared/src/destinyOne/accountRules.ts` (double-press window
    300 ms, owner-check grace 60 s, next account, add-account check, send-as, password rules, the
    single sign-in failure message), pinned by `tests/unit/destiny-one-accounts.spec.ts`.
  - **Face ID / passcode before switching** (`confirmOwner`, `expo-local-authentication`), so a
    child handed an unlocked family phone can't walk into a parent's chats. Skipped on a device
    with no passcode. Adding an account needs its email code as normal.
  - **Push follows the active account.** After a switch the device's token is re-registered
    (`movePushToActiveAccount`, never prompts); the server keeps one owner per token, so the
    account you left stops getting notifications.
  - **Add account** signs into a pending slot through `signInClient()` / `signInApi`, so the
    current account stays active and untouched until the code checks out. Signing into an account
    already on the phone replaces its old slot (locally; a server sign-out would end both).
  - **Sign out** (Profile) asks: "Sign out" ends this phone's session only, "Sign out on all devices"
    ends every session the account has (and its notifications on every phone). Deleting the account
    always does the latter. Either way the app switches to the next account on the phone, or shows
    Welcome if none. If the server can't be told (offline, or the session was ended from another device),
    the phone unregisters itself from notifications and keeps the token and member id
    (`d1.push.releases.v1`) to send to `me/push-tokens/release` when next online
    (`releasePush`/`flushPushReleases`, `src/lib/push.ts`). Files saved or shared from chats, picker
    and recorder leftovers and any data export are deleted from the cache folder
    (`src/lib/downloads.ts`), also when access is lost; a deleted message takes its own file with it. If the server can't be
    reached the phone still forgets the account (cache, drafts, saved session). Holding an account in
    the switcher signs that one out.
    A session revoked elsewhere is forgotten on its next use. Up to 5 accounts.
- **UI kit:** `src/theme/tokens.ts` (the prototype's light/dark tokens), `src/components/ui.tsx`
  (the rotating orange **beam** border on primary buttons and focused fields — a spinning linear
  gradient in a clipped frame, since RN has no conic-gradient — plus buttons, fields, cards,
  dialogs, and pulsing loading skeletons — `SkeletonGroup`, `Bone`, `SkeletonRows` — used by
  Chats, Community, Group info and Edit group while data loads; `ModalForm` frames the modal forms
  — Feedback, Report, New group, Invite, Edit group, Poll, Add people — so the pinned bottom button rises
  above the keyboard, passing the page sheet's gap from the top of the screen as the keyboard offset;
  `lib/useKeyboardShown.ts` drops the home-indicator padding under bottom bars while the keyboard is up;
  fixed-height boxes use `minHeight` or a `maxFontSizeMultiplier` cap so the largest Dynamic Type sizes don't clip), `Icon.tsx` (the design's line icons via `react-native-svg`), `MessageBubble.tsx`,
  `MessageMenu.tsx` (press-and-hold menu drawn in React Native, WhatsApp-style: the message lifts over a dimmed chat, a bar of six quick reactions plus "+" for a full emoji grid sits above it, and a card of Reply / Copy / Report / Block / Delete sits below, both Liquid Glass on iOS 26 (0.22.5) and solid sheets in the app's colours elsewhere; placed by the pure `lib/menuLayout.ts` so it always fits on screen, tested in `tests/unit/destiny-one-message-menu.spec.ts`. It replaced the SwiftUI context menu, whose hosted bubbles reported the wrong height and made messages and reactions overlap), `Composer.tsx` (its + menu, `AttachSheet.tsx`, holds the in-app camera: picking Camera morphs the glass menu into a rounded camera card built on `expo-camera`, with back, shutter and a "more" button that fans out flip and flash, then Retake / Use photo in the same card; it replaced the full-screen `app/camera.tsx` route, which itself replaced the system camera screen that closed and left the app unusable), `NotificationPrompt.tsx` (A10, asked once
  on first group open), `SafetyNotice.tsx`.
- **Search** (`search` route): groups from the cached list, plus messages via `GET /search/messages`
  (`d1_search_messages`: groups you're in, since you joined, never deleted; since part 10 a blind
  index of hashed word prefixes, because message text is encrypted at rest). Migrations
  `20260927_03_destiny_one_message_search.sql`, `20261004_01_destiny_one_message_encryption.sql`. Opened from a chat (its search button, or the Search
  tile in Group info) it searches that chat (`?groupId=`), with an "All chats" chip to widen it.
  Tapping a message opens its chat scrolled to that message, highlighted for a moment: the chat loads
  older pages until it's there (up to 10 pages of 40), and a message from the chat the search was
  opened from goes back to that chat (`router.dismissTo`) rather than opening a second copy.
- **Chats tab badge:** the number of chats with unread messages (muted ones don't count), on the
  native tab bar (`NativeTabs.Trigger.Badge`).
- **Notifications:** a tap is noted (`notificationTap.ts`) and the chat opened by `OpenFromNotification`
  in the root layout once someone is signed in, has accepted the notices and is past the launch screen,
  so on a cold start it lands on top of the chat list. Each notification is handled once (the launch tap
  can arrive both as the last response and through the listener) and the last response is cleared; a
  tap for the chat already on screen does nothing. While notifications are allowed, the device token
  is re-registered once per signed-in session (`movePushToActiveAccount`, never prompts), so a failed
  first registration or a rotated token heals itself. The A10 prompt is skipped when notifications are
  already on or the system can no longer ask.
- **Blocking** (Apple guideline 1.2): long-press a message → "Block {name}" (confirm), which calls
  `api.block`, then `hideSender()` in `src/lib/queries.ts` drops their messages from every cached chat;
  `applyEvent` ignores live messages from anyone in `me.blocked`. Settings → "Blocked people"
  (`blocked` route) unblocks, and `showSendersAgain()` resets the message caches so their messages
  come back in place.
- **Photos lose their hidden details before upload.** `src/lib/cleanImage.ts` re-encodes every image
  (camera, photo library, images picked as files, and the profile picture) with
  `expo-image-manipulator`, which drops EXIF metadata including GPS location; HEIC becomes JPEG, PNG
  stays PNG, and the longest side is capped at 2048 px. PDFs are sent as they are.
- **So do videos.** `src/lib/cleanVideo.ts` runs `stripVideoMetadata` (`@destiny/shared`, pure,
  unit-tested) on the picker's copy before upload: every `udta`/`meta`/`uuid` box, unknown top-level box
  and timed-metadata track (where phones and action cameras put GPS) is renamed `free` and zeroed *in
  place*, so nothing is re-encoded and the picture and sound are untouched. A file it can't make sense
  of is refused ("Couldn't prepare that video"), never sent uncleaned. Videos sent by older app
  versions aren't cleaned.
- **Expired attachment links.** Signed links last an hour but cached chats last up to 30 days.
  `useConversation` reads each link's expiry from its token (`signedUrlNeedsRefresh` in
  `@destiny/shared`, unit-tested) and swaps in fresh links in one `api.attachmentUrls` request when the
  chat opens or changes; tapping a file checks again first (`attachmentUrl`).
- **Account changes mid-session.** `src/lib/api.ts` wraps the shared client: any call that fails with
  `forbidden`, `not_verified`, `access_request_needed` or `consent_required` asks the session to
  re-check `me`. `AccessGuard` (`src/state/session.tsx`, mounted in the root layout) then replaces
  any in-app screen with `routeFor(me)` (waiting, notices, …), and a member who is no longer active
  has their chats, groups and messages removed from the device cache.
- **Shake to report a problem.** `useShakeToReportListener` (`src/lib/useShakeToReport.ts`, mounted
  in the root layout) reads the accelerometer (`expo-sensors`, 10 times a second) while the app is
  open and an active member is signed in. `createShakeDetector` (`src/lib/shake.ts`, pure and
  unit-tested in `tests/unit/destiny-one-shake.spec.ts`) needs three jolts over 1.8 g within a
  second, so a knock or a drop doesn't count, then waits 3 seconds. A shake asks first ("Report a
  problem?" / Not now / Turn off shake to report), and never on the feedback screen itself. On by
  default; the switch is on the feedback screen and is kept on the phone (`src/state/shakeToReport.ts`).
  Nothing about movement is stored or sent. `app.json` gives iOS a motion purpose string anyway, as
  App Review can ask for one when the sensors library is linked.
- **Crash reporting:** Sentry (`@sentry/react-native`, EU region), set up in `src/lib/sentry.ts` and
  imported first in the root layout. Off unless `EXPO_PUBLIC_SENTRY_DSN` is set at build time. It
  sends as little as possible: the member's internal id only (`setReportingMember`, no name, email or
  IP), no screenshots, screen recordings or performance tracing, and only network, navigation and
  app-lifecycle breadcrumbs (console output and taps, which could carry chat text, are dropped; route
  params and query strings are stripped). "Report a problem" attaches the last error's id
  (`lastErrorId`) so staff can match the two. Source maps upload during EAS builds when
  `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are set; `SENTRY_ALLOW_FAILURE=true` in
  `eas.json` keeps builds working until they are.
- **Lint:** `eslint.config.js` (`eslint-config-expo`). The React Compiler rules (`react-hooks/refs`,
  `set-state-in-effect`, `preserve-manual-memoization`) are errors. The only exceptions are the two
  PanResponder handlers in `Swipe.tsx`, whose refs are read in touch handlers rather than during render
  (marked with a reasoned `eslint-disable-next-line`). `import/namespace` is off: `tsc` checks namespace
  members, and the plugin misses SDK 58's compiled enums (`Notifications.AndroidImportance`).
  `npx expo lint` caches in `.expo/cache/eslint`; delete it if results look stale.
- **React Native 0.87+ strict types:** refs use instance types — `useRef<TextInputInstance>`,
  `useRef<ViewInstance>` (exported from `react-native`), not `useRef<TextInput>` / `useRef<View>`.
  `ListEmptyComponent` / `ListFooterComponent` take `undefined`, not `null`, for "nothing".
- **Differences from the prototype:** Settings adds Download my data and Delete my account (safeguarding policy + UK GDPR access and
  erasure). Emoji reactions are allowed as member content (confirmed 2026-09-27).
- **Sign-in:** the email screen calls `api.requestCode` (`POST /auth/code`); the server sends a code
  only to someone who can get in and answers the same either way, and the code screen says what to
  do if none arrives. Once `GET /config` says `signIn.churchSuite`, the welcome screen leads with
  "Sign in with ChurchSuite" (`src/lib/signInOptions.ts`), then "New to Destiny Church?"
  (`src/app/join.tsx`, `POST /auth/join`) and "Church staff: sign in with email". Before that it's
  email only, so the button never appears as a "coming soon" placeholder (App Review). "Add account →
  Add child" uses ChurchSuite too.
- **Minimum age 13** (decided 2026-09-28): `MIN_AGE` / `isUnderMinimumAge` in `@destiny/shared`. Staff
  approvals, age edits and invites refuse a date of birth under 13 (`adultOnForDecision`), so do
  access requests (`submitAccessRequest`) and the app's request form. No parent or carer step.
- **Staff invites create the member up front** (`d1_invite_create_member`, auth_user_id null,
  active, in the invite's communities), so staff can put them in groups on the website before they
  open the app; first sign-in links the login (`d1_accept_invite`), folding in any earlier pending
  row. Revoking before sign-in erases that member. They count toward the 2-adults rule from the
  moment they're invited.
- **Tab bar:** the highlight slides between tabs on a spring, the new icon bounces, scenes
  cross-fade; Reduce Motion turns the slide and bounce off. Double-pressing Profile switches account; holding it opens the account switcher.
- **Invite by email (leaders)** — `invite` route, opened from Add people for a group.
  `POST /groups/[id]/invites` creates a `needs_approval` invite: on sign-in the person becomes an
  access request pre-filled "Invited by X to Group (leader says: adult)", and staff approval in
  `/admin/destiny-one/requests` confirms their age and joins them to the group
  (`request_group_ids`). Migration `20260927_02_destiny_one_leader_invites.sql`.
- Expo SDK 58 (React Native 0.88), Expo Router (`src/app/`), TypeScript. Its own npm project with its own lockfile —
  deliberately **not** a root workspace so Vercel never installs React Native. It imports
  `@destiny/shared` via `"file:../../packages/shared"`; `metro.config.js` watches that folder.
  Excluded from the root `tsconfig.json` and `eslint.config.mjs`.
- `app.json`: name "Destiny One", scheme `destinyone`, bundle/package id `uk.destinytees.one`, Android
  `blockedPermissions` strips phone-state/SMS/contacts/location permissions any dependency might add.
- `src/lib/`: `config.ts` (EXPO_PUBLIC_* — see `.env.example`), `secureStorage.ts` (Supabase session in
  Keychain/Keystore, chunked for Android's size limit), `supabase.ts` (auth + Realtime only — never
  data; one client per account), `accounts.ts` (the accounts on this phone, switching, Face ID check), `api.ts` (the shared typed client), `auth.ts` (email OTP; password sign-in and `setPassword`; ChurchSuite via
  `expo-web-browser` auth session + app-side PKCE), `realtime.ts` (the app-wide hub over private
  `d1-group:*` / `d1-member:*` channels), `queryClient.ts` + `queries.ts` (the saved data cache, see
  above), `push.ts` (ask contextually, never on launch).
- `src/components/Sheet.tsx` — what goes inside a sheet. The sheets are the system's (`UISheetPresentationController`,
  through react-native-screens): `sheetOptions()` in `app/_layout.tsx` for the ones sized to fit (`accounts`,
  `add-account`, `chat-options`, `update-available`, `turn-on-notifications`), `presentation: "modal"` for full-height
  ones. Never draw one with React Native's `Modal`. Shapes near a corner are concentric with it (inner radius = outer
  radius - gap), so the numbers come from the screen's radius, worked out from the status bar height because iOS has no
  public API for it; add new iPhone shapes to `SCREEN_RADIUS`, unknown ones get plain even spacing. Use `SheetBody`
  (`ends="buttons"` if buttons are lowest) and `SHEET_CARD_RADIUS` in a fitted sheet, `ModalForm` or
  `usePageSheetPadding()` plus `PageSheetButtons` in a full-height one. iOS already adds the home indicator's space under
  a fitted sheet, so don't pad for it again. `ModalForm` keeps its button above the keyboard with `lib/useKeyboardOverlap.ts` on iPhone
  (`KeyboardAvoidingView` missed it when a field focused as the sheet opened).
  Side insets on sheets come from `SheetInsets` in `ScreenInsets.tsx` (the sheet's own, not the window's), so a sheet's `contentStyle` in
  `app/_layout.tsx` must not pad for them. Header buttons sit level with the top safe area (`HEADER_LIFT`); on iPhone Duo, where that is 0,
  `TopFloor` keeps them 24pt down, as Apple's apps do.
- `src/components/GlassSurface.tsx` — Liquid Glass (`expo-glass-effect` `GlassView`) on iOS 26+, a
  translucent fallback on older iOS, and a solid one on Android (elevation shadows show through a
  translucent surface there). The one surface primitive for app chrome.
  On real glass it drops any drop shadow in `style` (the glass draws its own depth), and interactive
  glass drops a pressed-state `opacity` (it has its own touch response); the fallback keeps both.
- **iPhone Duo** (Apple HIG "Designing for iPhone Duo", Sept 2026): on the closed (outer) display,
  and on the open display in landscape, the system puts the status bar, Dynamic Island and tab bar
  on the **side**, so left/right safe-area insets are no longer always 0.
  `src/components/ScreenInsets.tsx` handles this. The root stack's `contentStyle` pads every screen
  by the window's left/right insets (`content()` in `app/_layout.tsx`). The screens that draw edge to
  edge opt out and inset their own content: the tabs, the chat (its wallpaper stays full-bleed, while
  messages, the header, the pinned bar and the composer are inset) and the photo viewer (its bars).
  Each tab screen is wrapped in `withTabBarInsets`, which gives it its own `SafeAreaProvider`. That
  provider measures the screen's real UIKit safe area, so its insets include the system tab bar on
  whichever edge it is. `useTabBarClearance` keeps the old fixed bottom padding while the bar is at the
  bottom, and drops to the home-indicator inset when the bar is on a side. The custom popups
  (`MessageMenu` via `lib/menuLayout.ts`, `AttachSheet`, `SwitchBanner`) stay inside the side insets.
  Page sheets (`presentation: "modal"`) also get their own `SafeAreaProvider`, from `sheetInsets` in
  `app/_layout.tsx` (the root stack's `screenLayout`): a sheet starts below the status bar, so the window's
  top inset left an empty band above its header. Before iOS 26 the tab bar sets
  `disableTransparentOnScrollEdge`, or it goes see-through over the lists.
  Photo grids use an even column count on wide screens (Group media 6/8, Appearance 4), so a partly
  folded display splits them cleanly at the fold. On every other iPhone in portrait the side insets
  are 0, so none of this changes the layout there. Not done yet: a list + chat split view on the
  open display, keeping custom popups off the fold (React Native doesn't expose `ReservedRegion`
  yet), and the app's portrait lock.
- `app.config.js`: a dynamic layer over `app.json` that only adds what can't be committed. Android push
  goes through Firebase Cloud Messaging, so builds need the Firebase project's `google-services.json`:
  on EAS from the `GOOGLE_SERVICES_JSON` file variable, locally from an untracked `./google-services.json`.
  Without either the build still works but Android phones get no push token. Setup (Firebase + FCM V1
  key) and the App Review demo-account steps are in `apps/destiny-one/README.md`.
- **Previewing the update and maintenance screens:** Expo Go has no build number, so it never sees the
  forced-update or maintenance gate. Set `EXPO_PUBLIC_D1_PREVIEW_GATE=update` (or `maintenance`) in
  `.env.local` and restart with `npx expo start -c`; `src/lib/appGate.ts` honours it only in development
  (`__DEV__`), so release builds ignore it. Remove it and restart to get the app back.
- **Launch:** January 2027, alongside the refreshed website (`/app` says "coming 2027"). Launch blockers
  and the DPIA items still to assess are tracked in `apps/destiny-one/todo.md` and `docs/destiny-one-dpia-draft.md`.
- Checks: `npm run typecheck`, `npx expo lint`, `npx expo-doctor`, `npx expo export --platform ios --platform android`. CI runs typecheck and lint (the "Destiny One app" job).
- GDPR notes (data map, processors, retention, erasure, review audit): `docs/destiny-one-gdpr.md`.
- Staff guide (approvals, reports, review, takedown, suspension, blocks, settings, out of hours):
  `docs/destiny-one-staff-guide.md`. Draft privacy-notice, terms and safeguarding-policy sections for
  sign-off (not live): `docs/content/destiny-one-notices-draft.md`.

### Live Caption (macOS app) — `apps/live-caption/`
A standalone **macOS app** (not part of the website deploy) that captions live audio in real time for Destiny's AVL setup (ATEM, ProPresenter, Dante, NDI). It captures from a Core Audio device or an NDI network source, transcribes locally with a Metal-accelerated [whisper.cpp](https://github.com/ggml-org/whisper.cpp) model, and shows the caption on a connected display and/or publishes it as a live NDI source. **Audio never leaves the machine** — transcription is entirely local.
- **Project & build.** SwiftUI, Swift 6, built against the macOS 26 SDK (for the real Liquid Glass `glassEffect()` caption plate). Like the iOS app the Xcode project is **generated, not committed**: `project.yml` is the XcodeGen source of truth and the `Makefile` wraps the build (`make whisper-build` → `make ndi-setup` → `make build` / `make run` / `make test`). `make build` fails with a clear error if either vendor step is missing.
- **Vendored dependencies.** whisper.cpp is a git submodule at `Vendor/whisper.cpp` (pinned to a release tag, MIT). The **NDI SDK is proprietary and license-gated** — its headers/libraries are *not* committed (see `Vendor/NDI/README.md`); only the compiled app's embedded `libndi.dylib` is redistributed, which the NDI license permits. Whisper model files are multi-GB and fetched via `Scripts/fetch-whisper-model.sh`, not committed.
- **Structure** (`LiveCaption/`):
  - `Audio/` — an `AudioSource` abstraction with Core Audio and NDI inputs, plus the 16 kHz mono `AudioResampler` both converge on.
  - `Transcription/` — the `WhisperEngine` wrapper, a sliding-window `StreamingTranscriber`, the `VocabularyPrompt` (decoding bias toward names/places; the 66 books of the Bible by default), and the `ModelCatalog`.
  - `Captioning/` — `CaptionStabilizer` (holds words back until they've survived the configurable *stability delay* unchanged, so re-transcription churn doesn't show on screen) and the `CaptionStore` every display reads from.
  - `Output/` — `NDIOutputPublisher` and its `CaptionFrameRenderer`, which emit BGRA frames with a **transparent background** (white glyphs, black outline) so a switcher can key captions straight over program video.
  - `UI/` — the control panel, caption display, full-screen `CaptionWindowManager`, and settings; a menu-bar control so the operator can start/stop/toggle without leaving ProPresenter.
  - `App/` — `LiveCaptionApp` entry point and `AppState`; `Settings/Preferences.swift`; `About/`.
  - `LiveCaptionTests/` — unit tests for the resampler, stabiliser, frame renderer, NDI publisher, and vocabulary prompt.
  - `Scripts/BenchmarkRTF/` — a standalone real-time-factor/latency harness; the documented exit criterion is a model sustaining RTF ≤ 0.5–0.6 on the target **Apple M2 Max** with no latency growth across a full service. `large-v3-turbo` is the starting model, `medium` the fallback.
### Destiny Subtitles (macOS app, Rust + Tauri) — `apps/destiny-subtitles/`
A standalone **macOS app** (not part of the website deploy) that turns NDI audio into live subtitles and sends them out as NDI video with a transparent background, so the BirdDog can key them over programme. It replaces the earlier SwiftUI `live-caption` app. Status: **phase 2** — a working command-line captioner (`captioner`): NDI audio in, whisper, captions out as NDI video; the operator UI is still the phase-1 stub. NDI code has not yet run against a real SDK or source.
- **Two parts, own cargo workspace and npm project** (not part of the website build): `crates/engine` (pure Rust, no Tauri/OS dependency, so it tests anywhere) and `src-tauri` (thin Tauri shell exposing `list_formats` / `active_format` / `set_active_format`). The React + Vite operator UI is in `src/`. Same shell pattern as D1 Admin.
- **Engine modules:** `word` (`WordToken`), `speech` (the `SpeechEngine` trait), `whisper` (whisper.cpp backend, cargo feature `whisper`, `metal` for the GPU), `transcriber` (sliding-window `StreamingTranscriber`: stitches windows by **text** with local agreement, because whisper's word timestamps are unreliable), `stabilizer` (holds partial words until unchanged for the stability delay), `resample` (streaming sinc resampler to 16 kHz mono), `wav`, `vocabulary` (speech-model prompt from Bible books + custom terms, capped at 60 words), `format` (`CaptionFormat` presets, serde JSON, greedy line wrapping that keeps the newest lines), `render` (cosmic-text + tiny-skia to straight-alpha BGRA, transparent background, plate + outlined text), `ndi` (loads `libndi` at runtime via libloading: find, audio receive, video send; needs the NDI SDK installed, never committed).
- **CLI** (`crates/engine/src/bin/captioner.rs`): `captioner sources`, `captioner wav FILE --model M [--png out.png] [--verbose]` (replays a recording and prints the real-time factor), `captioner run --in SOURCE --out NAME --model M`. Build with `cargo build --release -p engine --features metal --bin captioner` (cmake required; `whisper` instead of `metal` on Intel).
- **Planned:** live format switching in the renderer, failover engine, formats/NDI/models screens, signing. Target machine is Apple Silicon; the original design canvas is the visual reference.
- **Checks:** `cargo test -p engine`, `npm run build` (CI job `destiny-subtitles`). The Tauri shell and NDI build on a Mac only.

### D1 Production (booth app, macOS + Windows) — `apps/d1-production/`

Runs a service from the booth: the running order as tiles, one clock, one Go, each station's next change and the gear it works. Only ProPresenter has been worked for real; the rest has met pretend gear, and **every system starts as watch only**.

- **Gear** (`crates/gear`, joined up in `crates/engine/src/gear.rs`): ProPresenter's network API, ATEM (UDP 9910), PTZ cameras (VISCA in DVIP), obs-websocket, Avolites Titan's web API and the GLD-80 (MIDI over TCP 51325), plus an A-weighted sound level from a microphone (`level.rs`). Each system is set up on one computer; readings are shared with the booth and requests are routed to that computer. The Tech Lead allows control per system, then chooses which of ProPresenter, ATEM and Avolites Go works. `src/gear/` holds each station's controls. Camera pictures come over NDI, loaded from NDI's own installer at runtime. Slides can follow the singing (`follow.rs`, `hear.rs`): whisper.cpp runs on the Screen computer and its words are matched to the song already open in ProPresenter. Songs played from MultiTracks' Playback follow its MIDI cues instead (`tracks.rs`).

- **Stands alone, by Kai's decision (2027-01-01).** It doesn't use the website's API, Supabase or Destiny One. The Tech Lead pastes the plan's public ChurchSuite link; the app opens that page in a window and reads it there (`src-tauri/src/plan_page.rs`, `crates/engine/src/plan_link.rs`), so no API or keys are used. An API route with its own OAuth App is built but unused, by Kai's choice. `lib/destinyOne/servicePlan.ts` and `rota.ts` do a similar job for the phone app and are deliberately not shared.
- **One computer runs the clock** (the Tech Lead's). The others follow over a WebSocket (TCP 47810), found by a signed UDP call (47811), and each keeps a full copy on disk. If the clock stops, a person holds "take over" on the Screen computer. It is never automatic, so two computers can't both have Go. A `term` number settles which clock is newest when an old one returns.
- **No sign-in on a Sunday.** Each computer types a setup code once and is given the booth's key; after that both sides prove they hold it without sending it. Photographers' phones need the Tech Lead's yes each service, and are sent shots and times only.
- **Privacy.** First names only. Some of the team are under 18. The link isn't encrypted, so it needs a private network (Destiny's production network, which guests can't reach). This repository is public: never commit a real plan.
- **Plan is locked while a service runs** (it has never changed mid-service). On-the-spot changes go out as a "Call to everyone", which stays on each screen until that station presses Got it.
- **Checks.** `npm test` (timing), `npm run test:engine` (rules, ChurchSuite shapes, linked computers over real sockets). Mac builds are made with `npm run tauri:mac`, and Windows ones on a Windows PC with `npm run tauri:windows`.

Setup steps and code layout are in `apps/d1-production/README.md`.

### Talent Show Buzzers — `apps/talent-buzzer/`
A standalone **Node app** (not part of the website deploy) for the Destiny talent show. Four Android tablets are red X buzzers and one is a dedicated golden buzzer. A press fires an Avolites lighting cue, shows an X (or a gold takeover with confetti) on the LED screen, and plays a buzzer/fanfare from the LED screen machine. **LAN only** — no internet, Supabase or accounts, so it survives the building connection dropping.
- **One app, two roles** (`app.js`, launched by `start.bat` on both machines): a local-only setup page (`setup/setup.html`, `127.0.0.1:8090`, Host-header checked) asks whether this is the LED screen or Avolites machine, saves it to gitignored `machine.json`, and forks `hub/server.js` or `agent/avolites-agent.js` as a child process (restarted on crash; status flows back over IPC). The hub announces itself by UDP broadcast on port 8099 (`lib/discovery.js`, no key in the packet) so the agent finds it without typing IPs.
- **Hub** (`hub/server.js`, runs on the LED machine): plain `http` static server + `ws` WebSocket at `/ws`. Clients say `hello` with a role (`tablet` + seat, `display`, `control`, `agent`). Show rules live in `lib/state.js` (pure, unit tested): each X latches until Reset, golden fires once until Reset, per-buzzer debounce, Lock ignores all presses. When the last judge buzzes the hub also broadcasts an `all-x` event (display strobes red, optional `cues.allX` playback). Only `control` clients can reset/lock/trigger/test. Optional shared `key` gates every WebSocket for audience-accessible Wi-Fi.
- **Pages** (`hub/public/`): `tablet.html` (fires on `pointerdown` for latency, auto-reconnect, seat picker when no `?seat=`), `display.html` (sharp extruded 3D SVG X per judge with names underneath, sized in a `--u` unit of `min(1vw, 2.9vh)` so it fits any LED wall height at a fixed width, all-out red strobe, gold takeover, Web Audio playback of `sounds/buzzer.mp3`/`all-out.mp3`/`golden.mp3` with synthesised fallbacks, reloaded on a `reload-sounds` message; a one-time click arms audio because of browser autoplay rules; `?bg=transparent` for keying), `control.html` (presence per seat, audio-armed state, lighting status + log, Reset/Lock, per-seat Trigger backup, test sound buttons, an editable **Lighting cues** list (playback number, action Go/Flash/Swop/Fader-level, and N times in S seconds) with per-cue Test that saves to `config.json` via a `set-cues` message validated by `lib/cues.js`, and a **Fire any playback** box with Fire/Off, a **Style** select (`celebrate`, the default: gold X's, chime, confetti burst and an X-TRAORDINARY all-lit party; or `buzzer`: the original red X and alarm; `set-style`, saved as `config.style`, each style with its own sound files in `lib/sounds.js`), judge **name** boxes plus the golden name (`set-names`, 1-40 characters, saved to `config.json` and pushed to every page with a fresh `welcome`), a **Number of judges** select (2 to 4, `set-judges`, validated by `lib/judges.js` and saved as `config.judgeCount`; the hub re-sends `welcome` so display, tablets and control rebuild, and `ShowState.setSeats` makes all-out follow the count), and a **Sounds** box that uploads replacement sounds via `PUT`/`DELETE /api/sound?kind=` (format sniffed and size-capped at 20 MB by `lib/sounds.js`; uploaded files are git-ignored). `lib/cues.js` `planCue` turns a cue into timed on/off steps; the hub runs them as timers that Reset cancels, and the agent maps each step to a Titan URL template (`lib/titan.js` defaults for Flash/ClearFlash/Swop/ClearSwop/SetPlaybackLevel).
- **Lighting**: `lib/titan.js` calls the Titan Web API (port 4430; URL templates in config, `{userNumber}` filled in; retries once). Default `agent` mode runs `agent/avolites-agent.js` on the Titan PC, which connects *out* to the hub so the lighting PC needs no inbound firewall rule; `direct` mode has the hub call a console's IP itself (hardware consoles). Reset can `KillPlayback` the X/golden cues (`releaseOnReset`).
- `tools/fake-titan.js` stands in for the console when rehearsing; `npm test` runs the state tests. Setup, tablet kiosk tips, show-day checklist: `apps/talent-buzzer/README.md`.
- **Download**: `.github/workflows/talent-buzzer-release.yml` runs on pushes to `main` touching the folder (or by hand), runs the tests and uploads a ready-to-run `talent-buzzer.zip` (with `node_modules`) to the `talent-buzzer` GitHub release; the README links straight to `releases/download/talent-buzzer/talent-buzzer.zip`. `start.bat` (Windows) and `start.command` (Mac) check Node.js 20+ is installed and open nodejs.org if not.

### Status page — `apps/status/` (status.destinytees.uk)
A small **Next.js app deployed as its own Vercel project** (root directory `apps/status`, region `dub1`, not the main site's `lhr1`). It has no Supabase client and no database: every check is a plain HTTP request, so the page keeps rendering when the website, Supabase or London is down. Destiny One's outage message links here.
- **What it shows** (`src/lib/status.ts`): two services with the parts members notice. *Destiny Church website*: pages, sermons, events, shop and checkout, giving, AI search, admin and staff portal. *Destiny One*: sign-in, chats and messages, live updates, photos and voice notes, notifications, D1 Admin. Providers (Supabase, Expo) feed into components but are never named on the page or in the JSON, by Kai's call.
- **Checks** (`src/lib/checks.ts`): GETs of public pages on the site; the site's `GET /api/health` (database + Smart Search); `GET /api/app/v1/one/config` (the D1 server); Supabase `GET /auth/v1/health` with the publishable key; and providers' public Statuspage JSON (`/api/v2/summary.json`) for realtime, storage and push, which have no cheap probe of our own. 8 s timeout; over 4 s is "Degraded". A provider page that can't be read shows "Not checked", never an outage. A component's level is the worst of its checks, ignoring unknowns.
- **Freshness**: the page and `GET /api/status` (same report as JSON, CORS open) are ISR with `revalidate = 60`, so checks run at most once a minute and Vercel serves the last good page if a refresh fails. The open page re-fetches every minute.
- **Notices** (`src/lib/notices.ts`): incidents Site Admins post from `/admin/status` (outage, amber alert, maintenance, each with a timeline of updates headed by the posting admin's name), read from `status_incidents` via Supabase REST with the publishable key. A started notice raises its components to at least its level; resolved ones stay for 14 days. This read is the page's only Supabase dependency: if it fails, the automated checks still render and notices are simply missing.
- **Report a problem** (`src/app/ComponentRow.tsx`, `POST /api/report`, `src/lib/report.ts`): every component has a button that opens a short form (what's wrong, optional reply email) and emails the super admins straight through Resend's HTTP API, so reports arrive while the site is down. Recipients are everyone with `super_admin` in `admin_roles`, read at send time from Supabase's REST API with `STATUS_SUPABASE_SECRET_KEY`; if that read fails (Supabase down), the report goes to admin@destinytees.uk with a note saying so. Known component ids only, length caps, a honeypot field, and a soft per-instance limit of 5 reports per address per 10 minutes.
- **Env** (`.env.example`): `STATUS_SITE_URL` (default `https://destinychurch.vercel.app`, the origin D1's API is served from; destinytees.uk is still the old nginx site that 404s `/api`), `STATUS_SUPABASE_URL`, `STATUS_SUPABASE_PUBLISHABLE_KEY`, and the two secrets `RESEND_API_KEY` and `STATUS_SUPABASE_SECRET_KEY`. Without the publishable key the sign-in check shows "Not checked"; without `RESEND_API_KEY` reports fail with a "Couldn't send that" message; without the secret key they all go to the fallback address.
- No uptime history or alerting yet: that needs somewhere to store results that isn't Supabase.

### Campaign videos — `apps/campaign-videos/`

Videos are made with the **Real Motion** skill (`plugins/real-motion/skills/real-motion`, linked into `.claude/skills/real-motion`): everything needed to make any video in the house motion style (story per type of video, motion rules, Remotion, visuals, music, voiceover, captions, platform formats, rendering, thumbnails), with a portable kit including media pieces and landscape and vertical examples. The same folder is a Claude Code plugin, listed in `.claude-plugin/marketplace.json`, so other repos can install it. The /admin tutorial setup is in `apps/campaign-videos/TUTORIALS.md`.

A **Remotion** project (React, rendered to MP4) holding the launch films for the refreshed website and Destiny One. Two compositions share one timeline (`src/Campaign.tsx`) and differ only in the ending: `ComingIn2027` and `DownloadToday` (Apple's official App Store badge, unmodified; iOS only, see below). 1920x1080, 30 fps, 3:30. Both endings point to destinytees.uk/app.
- **Structure**: "Introducing our new website", why it changed (four plain-language reasons, one per screen), before/after wipes from the old destinytees.uk pages, Lighthouse figures as old-vs-new bar charts, then the home page, Smart Search (typed out, desktop and phone), sermons, What's On, plan your visit, the shop's move from shop.destinytees.uk with on-page checkout, ministries and the little things (accessibility, NFC seats, help, training, governance, links). It ends on the logo, then "Oh, and one more thing" introduces Destiny One (communities, chat, DestinyAI, appearance, safeguarding). Light pages, no glows, one aggressive ease in-out for every move, punch-ins on details.
- **Device frames** are Apple's iPhone 18 Pro and MacBook Pro 14" product bezels, fetched by `scripts/get-bezels.sh` into the gitignored `public/bezels/`: Apple's licence bans redistributing them and only covers mock-ups of Apple-only software, so the films show Destiny One for iOS only.
- **Assets are real**: official logos from `public/img/brand`, the app icon from `apps/destiny-one/assets`, screenshots of destinychurch.vercel.app and of Destiny One's Expo web build. `capture/` holds the Playwright scripts that remake them; the Destiny One one feeds the web build sample data (`capture/destiny-one-sample-data.cjs`, made-up people, real events and sermons) by intercepting its API calls, so no account or backend is needed.
- **Fonts** are local (`public/fonts`, Google Fonts' OFL variable files) so renders don't need fonts.gstatic.com. The campaign films have no music (post-production adds it).
- **`DestinyOneFilm`** (`src/DestinyOneFilm.tsx`, 1:03): Destiny One on its own for the /app page. A hook line, the icon, then communities, announcements, chat, events, DestinyAI, appearance and the safeguarding rules, ending on "Coming in 2027". It reuses the campaign's app scenes. Music is "Inspired" by Kevin MacLeod (`public/audio/inspired.mp3`, CC BY 4.0, so the credit must appear wherever the film is shown). The web copy lives at `public/img/destiny-one/film.mp4`, re-encoded with faststart (command in the README).
- **`AdminWelcome`** (`src/AdminWelcome.tsx`, 1:21): video 1 of the admin help series, for YouTube and `/admin/help`. Welcome to Destiny Admin, the sidebar narrowing to one role, every role in a line, the first-sign-in tour, test mode and the Get Started checklist, then the Help page. Screens are the real /admin with an invented admin, captured by `capture/admin.cjs` against a stand-in Supabase (`capture/admin-mock-supabase.cjs`). Same music and credit as `DestinyOneFilm`.
- **`ShopTutorial`** (`src/ShopTutorial.tsx`, 7:25): video 2 of the admin help series, everything a Store Admin can do. Filmed on the real store pages by `capture/shop-tutorial.cjs`, which drives every action and saves before/after screenshots with cursor targets; the site's API routes run unchanged against a pretend database (`capture/admin-mock-supabase.cjs`, tables and storage in memory, seeded by `capture/shop-seed.cjs` with the shop's real products and invented customers). The composition animates a cursor, clicks and camera moves over those frames. Frames are gitignored (`public/tutorial/shop/`), the step list is committed (`src/tutorials/shop-steps.json`). Listed for Store Admins in `lib/adminHelpVideos.ts`. The admin help videos are rendered to `out/` and handed over for YouTube rather than committed (about 60 MB each). New tutorials reuse `capture/tutorial-kit.cjs` (filming) and `defineTutorial()` in `src/Tutorial.tsx` (the video).
- **The other role tutorials** (`EventsTutorial`, `SiteTutorial`, `TrainingTutorial`, `HrTutorial`, `DesignTutorial`, `SermonsTutorial`, `SuperTutorial`, `DestinyOneAdminTutorial`, `SafeguardingTutorial`): one per admin role, each filmed by `capture/<id>-tutorial.cjs` against its `capture/<id>-seed.cjs`. Destiny One Admin and Safeguarding Admin answer `/api/admin/destiny-one/*` in the browser from `capture/d1-fake-api.cjs` (invented people and an invented conversation) instead of rebuilding Destiny One's database functions, so no real message is ever opened. Each has a help entry and poster in `lib/adminHelpVideos.ts`.
- **Stills**: `stills/` holds every screen as a 1920x1080 JPEG plus `stills/before-after/<page>-before.jpg` / `-after.jpg` pairs with identical framing, for sliders. Regenerate with `node scripts/export-stills.mjs` (reads the timeline from `src/Campaign.tsx`; the `Stills` folder in `src/Root.tsx` registers the before/after scenes pinned before or after).
- CI job `campaign-videos` runs `npm run lint` (eslint + tsc). Videos are rendered locally (`npx remotion render <id>`); `out/` is gitignored and finished renders are committed to `exports/` for download. Setup and caveats: `apps/campaign-videos/README.md`.

- `apps/.gitkeep` keeps the `apps/` directory (for future standalone companion apps) tracked. See `apps/live-caption/README.md` for the full setup and operating guide.

### Database Migrations
- **52 migration files** defining schema for:
  - URL redirects, hidden videos (removed), site content (banners, pop-ups, page_content)
  - Event management (Alpha course, Bible Course, CAP Money, Recovery, featured course, featured event)
  - HR management (staff, leave, documents, reviews)
  - Job listings & applications
  - Feature flags, staff login audit
  - Training resource library, standalone posts
  - Shop (products, variants, orders, hero slides) and RLS/security hardening passes
  - NFC tiles (the `/nfc` "digital back of seats" page, incl. event mode) and admin roles
  - The admin audit log (`audit_log`) and its weekly AI reports (`audit_reports`)
  - Click analytics (`engagement_events`) — storage layer for shortlink / nfc /
    links engagement, with `security definer` rollup and IP-anonymise functions
  - Design tickets (`design_tickets`, `design_ticket_deliverables`,
    `design_ticket_events`) and the `design_admin` access level
  - The `sermon_admin` access level (`/admin/sermons`) and `speaker_overrides`
    (AI/human speaker corrections for the sermon archive)

---

## Summary

Destiny Church Tees Valley is a **professional, full-stack Next.js application** that combines:

1. **Public-facing website** — Sermons, ministries, contact, events, livestream
2. **Member engagement** — Prayer requests, volunteering, training, small groups
3. **Admin dashboard** — Content management, HR tools, store management, design request queue
4. **Ecommerce** — Online store with Stripe payments, product variants, order management
5. **Intelligent features** — Smart Search tool-calling chat assistant (with the live ChurchSuite events calendar), live banner management
6. **Destiny One** — the members' messaging app (`apps/destiny-one`, Expo) with its safeguarding admin on the website and the D1 Admin desktop app; launching January 2027
7. **Side apps** — status page (`apps/status`), D1 Production (`apps/d1-production`, the booth app for services), Live Caption (macOS), talent show buzzers and audience voting, campaign films (Remotion)

**Architecture:** Server-driven React with Supabase PostgreSQL, deployed to Vercel with ISR caching. All sensitive operations use service-role API proxies with explicit auth checks. Code is type-safe (TypeScript), styled with Tailwind CSS, and tested with Playwright E2E.

**Key Differentiators:**
- **No vendor lock-in** — Open-source stack (Next.js, React, Tailwind, PostgreSQL)
- **Security first** — RLS, rate limiting, CSRF protection, signed URLs, two-factor sign-in for every admin
- **AI-ready** — Grounded knowledge base (`siteKnowledge.ts`) powering Smart Search's tool-calling chat (products, weather, directions, web search)
- **Accessible** — Semantic HTML, ARIA labels, keyboard nav
- **Mobile-first** — Responsive design, tested on real devices
- **Performant** — ISR caching, image optimization, edge functions

This repository serves as a **reusable platform** for churches nationwide, licensed through Square Media Group.

---

**Document Version:** 1.0.19  
**Created:** June 18, 2026  
**Last Updated:** November 7, 2026  
**For:** Destiny Church Tees Valley  
**By:** Square Media Group (Malachi <malachi@squaremediagroup.org>)

## Destiny One: the Bible tab (removed in 0.22.3)

The app has four tabs: Chats, Church, Search and Profile. The Bible tab was taken out of the app (it may come back in
V2, summer 2027). The last commit that has it is `4b57edca`.

- **Went:** the tab, the books list, version picker, Bible search, videos and notes, the audio Bible and its mini player,
  Bible results in Search, and Connect YouVersion (highlights and notes).
- **Stayed:** verse of the day in Chats, verse cards, the Verse picker, sharing a verse, sermon notes, Bible copyright, and
  `app/passage.tsx` as a plain reading page (`?whole=1` is a whole chapter, with previous and next).
- **The server is unchanged:** every `bible/*` route, `youversion`, `/api/youversion/callback` and DestinyAI's connectors
  stay, for older versions of the app and for bringing the tab back. Don't remove them as unused.
- **YouVersion sign-ins:** members' highlights and notes were only ever in their own YouVersion accounts. The app deletes
  the sign-in it kept on the phone the next time it opens (`lib/youversion.ts`, called from `state/session.tsx`).
- **Old links** (`destinyone://bible`, `destinyone://youversion`) open Chats (`app/+native-intent.ts`).

**Connect YouVersion on the server** (0.18, for older app versions) is OAuth with PKCE:
`lib/destinyOne/youversion.server.ts` builds the sign-in address (the app key is the client id), and the web route
`/api/youversion/callback` hands YouVersion's answer to the app (`destinyone://youversion`). The callback address must be
registered for the app key; `YOUVERSION_REDIRECT_URI` overrides the default
(`https://destinychurch.vercel.app/api/youversion/callback`).

## Destiny One: iPhone Duo and Search

**iPhone Duo** (0.18.2): the status and tab bars sit on the side. Chats' two top buttons move right of the large title
(`components/TopButtons.tsx`), grey screens colour their side strips to match (`GROUPED` in `app/_layout.tsx`),
and unfolded (wide and landscape) Chats and Profile split in two (`components/Pane.tsx`,
`state/panes.ts`): the tab on the left; the chat or settings page on the right. A screen in a half reads
`useScreenParams` rather than the route, and `BackButton` hides itself there. Known: launched unfolded, the native tab bar
does not appear until the phone is folded and opened again.

Launched already unfolded, iOS never draws the side tab bar, so `(tabs)/_layout.tsx` hides it for a moment and
shows it again after mount (0.19.1).

The Search tab (`components/SearchView.tsx`) searches everything: chats and groups, groups you can ask to join, church
events, and messages. Search opened from a chat stays on messages and chats.

**Getting to DestinyAI** (0.23.6, `components/AskDestinyAI.tsx`), after WhatsApp's Meta AI: easy to find, never in the way.

- **The round button beside the tab bar** (iOS 26, `(tabs)/_layout.tsx`) replaces the row that was pinned above the
  communities. The system draws one tab apart from the rest and keeps it bottom right. The bar shrinks on scroll
  only while a sermon is playing (0.23.11), when it shares a line with the mini-player; otherwise it stays full size, as
  shrinking hides three of the four tabs. iOS 27 picks it by `prominentScreenKey`, iOS 26 by the search role; both go through
  `unstable_nativeProps`, so check them after an Expo Router or react-native-screens upgrade. `disabled` stops it being selected; the press still arrives and
  opens the chat. `(tabs)/ask.tsx` only exists because every item needs a route. A badge means an unread answer.
- **Android and before iOS 26** have no such slot, so `AskButton` floats over Chats there.
- **"..." in the DestinyAI chat** (where other chats have search) opens its options: mute, lock, favourite. Someone who
  archived the chat before 0.23.6 has no button; it's under Archived.
- **Ask in the Search tab's box** appears once you type. `state/askAI.ts` hands the question to the chat, which sends it
  once loaded; `take()` gives it out once, so it can't go twice when the chat is also open beside the list. Search text goes to
  DestinyAI only on that tap. A question that never went (Face ID cancelled, offline) is dropped on returning to Search.
- **Suggestions**: fixed cards in the empty chat (each must be something `lib/smartSearch/tools.ts` can answer). After an
  answer, chips above the message box say what to ask next: `GET /one/assistant/follow-ups` (`lib/destinyOne/followUps.server.ts`,
  rules and tests in `followUps.ts`) writes up to 3 from the last 6 messages. Asked for once the answer has landed, so it
  never slows it, and nothing is stored. There are none after a safeguarding reply, or if the request fails.
  They show with the keyboard up (it stays up after sending) and go once something is typed.
- **Replies are plain text** in DestinyAI's own chat, the width of the screen, with no bubble or picture (`plain` in
  `MessageBubble.tsx`, matched by `AssistantStreaming.tsx`). Over a photo wallpaper, and in groups, they keep the bubble.
- **A map** tops the directions and visit cards on iPhone: Apple's own, from the local Expo module `modules/address-map`
  (MapKit, no key). It looks up only the church's address, never where the person is. A tap opens Maps. Android keeps the
  card without a map. Any answer that gives the church's postcode gets the card (`directionsForAnswer` in
  `lib/churchCards.ts`), because the model sometimes says there's a map without asking for one.
- All of it goes when DestinyAI is switched off, because `GET /one/assistant` is then null.

## Destiny One 0.22 "Snow Leopard"

The name belongs to the whole of 0.22, every patch included (`NAMES` and `namedVersion` in `lib/releases.ts`; 0.22.1 was the first to ship).

A release of refinements after checking the app against Apple's Human Interface Guidelines and developer
documentation. What to know before changing any of it:

- **Sound** (`lib/sound.ts`): one thing plays at a time. Anything that makes sound calls `takeSound(owner, pause, mode)`,
  which pauses whatever had it. Always pass a whole mode from `SOUND`: `setAudioModeAsync` resets every setting you leave
  out. Recording carries on with the phone locked.
- **Accessibility**: `lib/systemSettings.ts` has Reduce Motion and Increase Contrast; `theme/tokens.ts` has the stronger
  colours. Give every `Field` an `accessibilityLabel` and every `Pressable` a role. Use `t.tint` for orange text
  (`ORANGE` is too pale on white). Anything drawn on orange is white (0.24.3): `t.onAccent` on `ORANGE`, `t.onTint` on
  `t.tint`, never a fixed colour. White on `ORANGE` is only 2.6:1, so with Increase Contrast on (iPhone) both go back to ink.
- **Forms** (`lib/unsaved.ts`): `<ModalForm unsaved={...}>` asks before closing. Call `doneWithForm()` before leaving a
  form that was saved.
  Leaving a blocked screen goes through `usePreventRemove`'s `repeat()`: dispatching the action again is blocked
  again for ever on Expo Router 58, which closed the app (fixed in 0.23.0).
- **Choices** (`lib/choose.ts`): "which one?" is an action sheet. Android has none and its alerts drop every button
  after the third, so there it is `components/ChoiceSheet.tsx`, mounted in `app/_layout.tsx`. Alerts are for problems
  and "are you sure".
- **Switches** are `Toggle` (`components/ui.tsx`), never React Native's `Switch` directly: Android's has a teal thumb.
  Android's alerts and cursors get the app's tint from `plugins/withAndroidAccent.js` (needs a prebuild to change).
- **Podcast on Android**: Buzzsprout's CDN answers 403 to the default `okhttp` user agent, so playing and downloading
  both send `PODCAST_HEADERS` (`lib/podcastDownloads.ts`).
- **Android tab bar**: tab screens run underneath it and Android leaves it out of the safe area, so `withTabBarInsets`
  (`components/ScreenInsets.tsx`) adds its 80dp to `insets.bottom`.
  `ConfirmDialog` is the system alert; pass `destructive` for red. Leaving a group is `lib/leaveGroup.ts`.
- **Haptics** are for a choice changing, not for ordinary buttons.
- **Pull to refresh** (`lib/usePullRefresh.ts`): never tie the spinner to React Query's `isRefetching`.
- **iPhone Duo**: the Chats filter and ticks live in `ChatsTab`, so they survive a fold. When folded, never wrap a tab in
  `SplitView`: iOS's large title only shrinks if the scroll view is the first view on the screen. Unfolded there is no
  system bar, so Chats, Church, Search and Profile draw their own titles (`liquidGlass && !split`). The open
  chat moves to its own page on folding, and back beside the list on unfolding, which brings you to Chats from
  whichever tab or page it was opened over (0.23.8). Folding after the keyboard has been used makes iOS announce a
  keyboard with a height of 0 and never say it hid: read keyboard frames through `lib/keyboardCover.ts`
  (`useKeyboardShown`, `useKeyboardOverlap`), not `KeyboardAvoidingView` or `Keyboard.isVisible()` on iPhone.
- **Notifications**: grouped by chat (`threadId`), silent for the chat on screen, cleared once read. The icon's number
  comes from `d1_unread_chats` (migration `20261222_01`); until that is applied, notifications are sent without one.
- **Documents**: PDFs download, then show in `app/document.tsx` (iPhone). Android still opens the browser.
- **Links** (`lib/links.ts`): web addresses, emails and UK phone numbers in messages. "Select text" is
  `app/select-text.tsx`.
- **Launch**: opens on the last tab used (`state/lastTab.ts`), except Search. Setup no longer asks about appearance.
- **Privacy manifest**: `ios.privacyManifests` in `app.json` lists what the app collects. Keep it matching App Store
  Connect's privacy answers.

## Destiny One: Siri shortcuts (0.19.4)

iPhone only. Built with Apple's App Intents through `expo-app-intents` (alpha, **pinned to 0.5.9**: later 0.5.x
versions want a newer `@expo/ui` than the app has, so raise the two together). The Swift is in
`apps/destiny-one/app-intents/`, an Expo inline-modules folder that compiles into the app itself, which is where
Apple's build step looks for intents. Adding or changing one needs a new native build; an `eas update` won't carry it.

| Say (always with "in Destiny One") | Intent | Opens the app? |
|---|---|---|
| "When's the next service", "Is church live" | `ChurchServiceIntent` | No |
| "What's on" | `UpcomingEventsIntent` (a tap on an event runs `OpenEventIntent`, iOS 17+) | No |
| "Start sermon notes" | `StartSermonNotesIntent` | Yes |
| "Open my serving checklist" | `OpenServingChecklistIntent` | Yes |
| "Read today's verse" | `OpenVerseOfTheDayIntent` | Yes |

**Answers without opening the app** are pure Swift (`ChurchFeed.swift`), because JavaScript may not be running. They
only read the website's public feeds, `/api/app/v1/live` and `/events`, so they never touch an account or its session.
The API address comes from `D1ApiBaseUrl` in Info.plist, set by `app.config.js` from the same place as `config.ts`.
Changing the shape of those two feeds changes what Siri says. The list under "What's on" draws its own panel: Siri can
show a dark card while telling the view it's in light mode, so never rely on the card behind it for contrast.

**Everything else** leaves a request on the phone and opens the app, so the phone has to be unlocked.
`components/SiriShortcuts.tsx` is mounted by `app/_layout.tsx` once someone is signed in and past the launch screens;
it checks each request (`lib/siriShortcuts.ts`, tested in `tests/unit/destiny-one-siri.spec.ts`) and drops any older
than two minutes, so signing in later doesn't open a screen out of nowhere. The checklist is the one for your next
service, or the team list when there isn't exactly one.

**Rules for adding more.** Phrases, and intent and parameter names, are kept by people's saved shortcuts: add, never
rename. Apple allows 10 shortcuts (5 used). There is no "play the Bible": the audio Bible went with the Bible tab. Don't add an `@AppIntent(.tool)` intent: Apple says
one is enough to take every App Shortcut away from Siri, and they do nothing in App Store builds while Siri AI is a
developer preview. Nothing from chats is given to Siri or Spotlight. Before that changes (opening a chat by name,
say): only the active account's groups, cleared on sign-out and account switch, never locked chats, and an entry in
the DPIA first.

## Destiny One 0.23: the Church tab

Design: Kai's "Destiny One: the new Church tab" canvas (December 2026), built as drawn with the changes below.

**Top to bottom**: this Sunday (or the live service), For you, Coming up, Watch and listen, songs, Get involved, Our
church, Give. Every section loads and fails on its own, and an older server only leaves gaps.

- **During the service** the top card leads with Take notes, then the service plan (people on the rota) and Ask for
  prayer. Video is last and only loads when tapped: most people looking are in the room. The serving card says "today".
- **Linked chats** (0.23.1): New group and Edit group have a **Linked to** row (`components/LinkPicker.tsx`, choice held in
  `state/linkPick.ts`). A Connect Group's page has **Join the chat** or **Open the chat** for people in the group, and Group
  info links back to it. `chatPurpose` (`lib/format.ts`) is the word under a chat's name.
- **Connect Groups**: "Your Connect Group" in For you opens your own group. Once you're in one, the big "Find a Connect
  Group" picture is replaced by a small "Other Connect Groups" row.
- **My serving** (`my-serving.tsx`, `away.tsx`, `lib/away.ts`): Sundays to tap (8, then 26), or a first and last day for a
  holiday. Days you're already on the rota are marked and warned about before saving.
- **Podcast player** (`state/player.ts`, `player.tsx`, `components/MiniPlayer.tsx`): one player for the whole app with
  lock screen controls. The mini-player is the tab bar's accessory on iOS 26 and floats on the Church tab elsewhere.
  Position per episode and speed are kept per member (`state/memberStore.ts`), wiped on sign-out. Downloads
  (`lib/podcastDownloads.ts`) are public recordings, so every account on the phone shares them.
- **iCloud Backup** (0.23.15, `lib/backedUpStorage.ts`, rules in `lib/backupCopies.ts`): AsyncStorage keeps itself out of
  iPhone backups, and must stay out, because it also holds recent messages (locked chats' and children's included). So don't
  set `RCTAsyncStorageExcludeFromBackup`. What a member would miss and our server doesn't have is stored through
  `backedUpStorage` instead: sermon notes (their photos are already files in the documents folder), `chatPrefs`, saved sermons, listening progress and appearance. It writes to
  AsyncStorage as usual, plus a copy in the documents folder (`backup/<key>.json`), which backups include. On a restored
  phone each value comes back from its copy the first time it's read, once that member signs in (sign-ins never leave the old
  phone). Signing out deletes the copy too. It only helps someone who sets up an iPhone from a backup: not after deleting and
  reinstalling the app, and not on Android, where it's plain AsyncStorage. Podcast downloads are kept out of backups by the
  local Expo module `modules/backup-exclusion` (`lib/backupExclusion.ts`), as they can be downloaded again.
- **Event reminders** (`state/eventReminders.ts`): notifications scheduled on the phone, never sent to the server.

**What ChurchSuite allows** (API v2, checked December 2026), and why some things aren't as first drawn:

| Wanted | Possible? |
|---|---|
| Paying for tickets inside the app | No payment endpoint. The app lists tickets, then opens ChurchSuite's page in the in-app browser. That page asks how many and who, so the app doesn't |
| Saving dates away | Yes, `/rotas/unavailability`, with ranges. Needs `rotas.write` on the OAuth App |
| Group spaces | Only for groups with a sign-up limit set in ChurchSuite. None has one yet, so no number shows |
| A group's next date | Not known. The app shows "Mondays, 7:30pm" |
| Filling in a ChurchSuite form | No endpoint, so baptism, dedication, serving, prayer, the Connect Card and Connect Groups open the church's own ChurchSuite form over the app (`lib/churchForms.ts`). If a form's link changes, change it in `D1_FORMS` and on the website |

The feed marks most groups "online" only because no address is set, so a group counts as online only with a link, or a
place named online, Zoom or Teams.
