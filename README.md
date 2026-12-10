# बैTHAK — Ideas का Naya Adda

> A real-time, conflict-free collaborative workspace and rich-text document editor built with React, TypeScript, TipTap, Yjs CRDTs, and Supabase Realtime.

**Live Demo:** [https://baithak-xi-sable.vercel.app](https://baithak-xi-sable.vercel.app)

---

## Overview

**बैTHAK** (*"Ideas का Naya Adda"*) is a multiplayer document workspace designed for teams to draft specifications, meeting notes, and shared documentation concurrently without edit conflicts. Built with a custom golden-amber glassmorphic widescreen interface over an obsidian backdrop, it combines local-first <Expansion term="CRDT">Conflict-Free Replicated Data Types that merge concurrent edits across multiple users without central locking.</Expansion> state synchronization with PostgreSQL persistence and row-level security.

---

## Key Features

- **Conflict-Free Real-Time Editing:** Synchronizes concurrent keystrokes and rich-text formatting across multiple browser sessions using **TipTap** bound to **Yjs** (`Y.Doc`) over **Supabase Realtime Broadcast** channels.
- **Live Multiplayer Presence & Cursors:** Tracks active collaborators per document via **Supabase Realtime Presence**, rendering glowing avatar pills in the top bar alongside live colored cursor carets and selection highlights inside the editor.
- **Workspace & Role-Based Access Control (RBAC):** Supports multi-workspace organization with **Owner**, **Editor**, and **Viewer** roles—enforcing read-only mode on the client for Viewers and strict data isolation on the backend via PostgreSQL **Row-Level Security (RLS)**.
- **Email-Based Collaborator Invites:** Includes an in-app invite workflow backed by a `SECURITY DEFINER` PostgreSQL RPC function (`invite_user_to_workspace`) to resolve registered user IDs securely without exposing `auth.users`.
- **Debounced State Hydration & Persistence:** Encodes binary Yjs state vectors (`yjs_state`) and structured document JSON into PostgreSQL with debounced background saves and live sync status indicators.
- **Custom Widescreen UI:** Crafted with **Tailwind CSS** and **Framer Motion**, featuring a golden-amber and ivory foam aesthetic, command-palette quick filtering, and dynamic workspace activity gauges.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Framer Motion |
| **Rich-Text & CRDT Engine** | TipTap (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-collaboration`), Yjs |
| **Backend & Realtime** | Supabase (PostgreSQL, Supabase Auth, Supabase Realtime Broadcast & Presence) |
| **Security** | PostgreSQL Row-Level Security (RLS), `SECURITY DEFINER` RPC & Helper Functions |
| **Deployment** | Vercel (CI/CD via GitHub) |

---

## Architecture & Data Flow

1. **Authentication & Session Isolation:** Users register and sign in via Supabase Auth with email verification. Every query runs under the authenticated user's JWT.
2. **Database & RLS Design:**
   - Core tables: `workspaces`, `workspace_members`, and `documents`.
   - Non-recursive `SECURITY DEFINER` helper functions (`is_workspace_member`, `is_workspace_owner`) prevent circular RLS policy evaluation between `workspaces` and `workspace_members`.
3. **Multiplayer Sync Pipeline:**
   - Opening a document hydrates a `Y.Doc` instance from `documents.yjs_state` in PostgreSQL.
   - Local editor mutations emit binary `Uint8Array` updates, which are Base64-encoded and broadcast to `baithak-doc:<document_id>` via Supabase Realtime.
   - Remote updates are decoded and applied with `Y.applyUpdate(ydoc, update, 'remote')`, while full state snapshots debounce-save back to PostgreSQL after inactivity.

---

## Local Setup & Installation

### 1. Clone the Repository
```bash
git clone [https://github.com/](https://github.com/)<your-github-username>/<your-repo-name>.git
cd <your-repo-name>
