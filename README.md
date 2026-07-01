# CareerDocs

Quasar frontend for Markdown-first career document preview and PDF export.

## Setup

```bash
npm install
npm run dev
```

Configure the backend target with:

```bash
VITE_CAREER_DOCS_API_BASE_URL=http://localhost/api
VITE_CAREER_DOCS_TENANT=portfolio
```

The app calls:

- `POST /api/career-docs/render-preview`
- `POST /api/career-docs/generate-pdf`

## Resume metadata

The editor accepts simple front matter at the top of the Markdown source. Front matter is stripped before preview/PDF rendering and used only for the backend payload metadata.

```markdown
---
document_type: resume
target_role: Experienced Pizza Cook
target_company: Joeys NY Pizza
source_note: Applications/2026-06-30-Joeys-NY-Pizza-Experienced-Pizza-Cook/Application.md
generated: 2026-06-30
---

# Chad Kohl
```
