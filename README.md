# NotemySpend

NotemySpend is a personal expense tracker built with React and Supabase. Sign in with Google, set an overall monthly budget, and start recording expenses. Category budgets, recurring expenses, and CSV tools are optional.

## What you can do

| Area | Features |
| --- | --- |
| Dashboard | See today's spending, this month's total and budget usage, and recent expenses. |
| Expenses | Add and edit expenses, add optional notes, and undo a deletion briefly. Search by note or category and filter by date, category, and amount. |
| Categories | Add, rename, and reorder categories. Add Expense and Edit Expense use the same saved order. A category used by an active expense cannot be deleted. |
| Budget | Set an overall monthly budget and optional limits for individual categories. |
| Reports | Select one of eight charts covering category totals, daily and monthly spending, monthly category spending, weekday spending, cumulative spending, monthly expense counts, and average expenses by month. Open the matching expenses from a chart. |
| KPIs | Review a chart-free monthly summary of spending, budget usage, and expense activity. Compare the current month with the same period last month. |
| Settings | Switch between Light and Dark, choose the default Reports chart and KPI period, export a CSV, and manage recurring monthly bills. |

You can import a CSV from Expenses. The preview shows invalid rows and possible duplicates before you confirm. Use `Date` (YYYY-MM-DD), `Category`, and `Amount` columns, with an optional `Note` column. Import categories must already exist. Exports can cover a selected date range or all active expenses.

Recurring payments are recorded manually when due. Recording a payment adds the expense and advances the schedule in a single database transaction.

Appearance is saved to your Supabase account. Category order and the default Reports and KPI views are stored per account in the current browser.

## Run locally

Use Node.js 22.12 or later (or Node.js 20.19 through the end of the 20.x series), npm, and access to a Supabase project.

```sh
git clone https://github.com/NamanMathukia/trackmyspend.git
cd trackmyspend
npm install
```

Create a `.env` file in the repository root with your project's public client credentials. Keep the service-role key out of frontend environment variables.

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Enable the Google provider in Supabase Auth, configure Google's OAuth callback to the Supabase project, and allow `http://localhost:5173` as a Supabase redirect URL. If Vite uses another port, allow that origin too. [Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

```sh
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the URL printed by Vite.

## Database setup

The application expects an existing Supabase core schema. The repository's SQL migrations extend that schema.

| Core table | Columns the app uses |
| --- | --- |
| `expenses` | `id`, `user_id`, `amount`, `category`, `date`, `deleted_at` |
| `categories` | `id`, `user_id`, `name`, `created_at`, `deleted_at` |
| `budgets` | `id`, `user_id`, `monthly_budget`, `created_at` |
| `user_preferences` | `id`, `user_id`, `currency`, `dark_mode` |

Enable row-level security on these core tables and scope authenticated access to each row's owner. The app expects one overall budget and at most one preferences row per account.

Apply the [SQL migrations](supabase/migrations) in filename order after the core tables exist.

1. [Category deletion guard](supabase/migrations/20261206000000_guard_category_deletion.sql) enforces the active-expense check in PostgreSQL.
2. [Optional expense tools](supabase/migrations/20261206000100_optional_expense_tools.sql) adds `expenses.note`, `category_budgets`, `recurring_expenses`, and the payment recording function. The two new tables include account-scoped row-level security policies.

If the migrations were applied through the Supabase SQL Editor, reconcile the migration history before applying them with the CLI.

## Build and deployment

```sh
npm run build
npm run preview
npm run lint
```

The production build outputs to `dist/`. The included `vercel.json` rewrites app routes to the React entry point so direct links work. Set the same two frontend environment variables in the deployment and allow the deployed origin in Supabase Auth.

NotemySpend uses React, Vite, React Router, Tailwind CSS, Supabase Auth and PostgreSQL, Recharts, Framer Motion, and Lucide icons.

Built by Naman Mathukia.
