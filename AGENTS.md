# Proofmark — working rules

These rules override default habits for this repo.

## 1) Frontend first, real API shape
- Build **frontend first**. Implement API contracts fully as we go (request/response shapes, errors, states), not mock-only UI.
- **`openapi/openapi.yaml` is the single source of truth** for the contract between frontend and backend. Both sides read it; if code and spec disagree, update the OpenAPI spec first, then align code.
- Until the real backend is in place, run a mock server that serves sample data from the OpenAPI spec (**Prism / `@stoplight/prism-cli`**, e.g. `prism mock openapi/openapi.yaml`). The frontend must make real HTTP calls to that server (no in-component fake data).

## 2) Design decisions: ask first, then build a design lab
- Do **not** make design decisions (colors, fonts, theme, visual flavour, component styling direction) without asking the user explicit questions first.
- Establish **design tokens** as the single source of truth before building real screens. No one-off hex/spacing/font values outside the token file.
- Build a **sample/design-lab page** where every component/state can be viewed and every change can be experimented with, so the design flavour is agreed on before it is applied to product screens.
- Use the relevant design skills (`frontend-design-tokens` and other UI skills) when working on design/components.

## 3) General
- Ask explicit questions before making any decision that is not already dictated by the specs (`CLAUDE.md`, `BACKEND_SPEC.md`, `FRONTEND_SPEC.md`, `openapi/openapi.yaml`).
- Follow `CLAUDE.md` (golden path, stack, product rules, cut list). Read the relevant spec section before building each endpoint or screen.
- `.phases/` is local-only planning material (gitignored); do not treat it as product code.

## 4) Backend (NestJS)
- Backend lives in `apps/api` (NestJS, TypeScript, Node 22.12+). Use pnpm workspace; shared types/schemas come from `packages/shared` (Zod) — no duplicate DTO schemas.
- **`openapi/openapi.yaml` is the source of truth** for the API contract (hand-maintained). Validate request/response data with shared Zod schemas; do not use class-validator/Swagger-generated spec as the contract source.
- Follow `BACKEND_SPEC.md` and `CLAUDE.md`. Read the relevant spec section before building each endpoint/module.
- Structure by domain module (`health`, `lookup`, `contracts`, `verification`, `guard`, `demo`, `activity`, `wasm/badge` as needed), with thin controllers and services holding logic.
- Use PostgreSQL + Prisma (`docker-compose.yml` for local dev). No fake in-handler data; use real DB/Stellar/RPC flows. Seed only for local/dev setup.
- Rebuild verification is async via GitHub Actions workflow + internal callback (per spec); no Redis/BullMQ for MVP.
- Errors use the spec error shape (`{ error: { code, message, details? } }`) and correct HTTP status codes.
- Add tests for verification/parsing/guard logic and critical endpoint behavior; keep code small and explicit.
