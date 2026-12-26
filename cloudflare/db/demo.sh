#!/usr/bin/env bash
# Adds one demo user per role, all with DEMO_PASSWORD, and three draft deals.
# Run it again with another DEMO_PASSWORD to change the password.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
: "${ADMIN_DATABASE_URL:?Set ADMIN_DATABASE_URL}"
: "${DEMO_PASSWORD:?Set DEMO_PASSWORD}"
source "$here/names.env"

psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -v app_schema="$APP_DB_SCHEMA" --single-transaction <<'SQL'
\getenv demo_password DEMO_PASSWORD

-- Supabase keeps pgcrypto in the extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path = :"app_schema", extensions, public;

INSERT INTO users (email, first_name, last_name, password_hash, status, created_at, updated_at)
SELECT email, first_name, last_name, crypt(:'demo_password', gen_salt('bf', 10)), 'ACTIVE', now(), now()
FROM (VALUES
    ('sales@dealflow.local', 'Demo', 'Sales Rep'),
    ('manager@dealflow.local', 'Demo', 'Sales Manager'),
    ('finance@dealflow.local', 'Demo', 'Finance'),
    ('vp@dealflow.local', 'Demo', 'VP Sales'),
    ('admin@dealflow.local', 'Demo', 'CPQ Admin')
) AS demo (email, first_name, last_name)
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM (VALUES
    ('sales@dealflow.local', 'SALES_REP'),
    ('manager@dealflow.local', 'SALES_MANAGER'),
    ('finance@dealflow.local', 'FINANCE'),
    ('vp@dealflow.local', 'VP_SALES'),
    ('admin@dealflow.local', 'CPQ_ADMIN')
) AS demo (email, role)
JOIN users u ON u.email = demo.email
JOIN roles r ON r.name = demo.role
ON CONFLICT DO NOTHING;

-- Drafts only. Every later step should come from the app, so its audit trail stays true.
INSERT INTO deals (quote_number, customer_name, deal_value, discount_percentage, margin_percentage, status, created_at, updated_at)
VALUES
    ('Q-DEMO-001', 'Harborline Foods', 84000.00, 8.00, 26.00, 'DRAFT', now(), now()),
    ('Q-DEMO-002', 'Brightwater Clinics', 215000.00, 16.00, 21.00, 'DRAFT', now(), now()),
    ('Q-DEMO-003', 'Granite Peak Energy', 520000.00, 27.00, 13.00, 'DRAFT', now(), now())
ON CONFLICT (quote_number) DO NOTHING;
SQL
echo "Demo users and deals are ready."
