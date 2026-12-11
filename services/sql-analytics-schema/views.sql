-- ==============================================================================
-- luxury.Raw Maison — Reusable Executive BI Analytical Views
-- Language: ANSI SQL (SQLite & PostgreSQL 16 Compatible)
-- Depends on: services/sql-analytics-schema/schema.sql
-- ==============================================================================

-- 1. VIP Patron Tier Distribution & Spend Summary
CREATE VIEW IF NOT EXISTS v_vip_patron_tiers AS
SELECT
    client_tier,
    COUNT(client_id) AS patron_count,
    ROUND(COALESCE(SUM(lifetime_spend_usd), 0), 2) AS total_lifetime_spend_usd,
    ROUND(COALESCE(AVG(lifetime_spend_usd), 0), 2) AS avg_lifetime_spend_usd,
    COALESCE(SUM(order_count), 0) AS total_orders
FROM vip_client_profiles
GROUP BY client_tier;

-- 2. Daily Settled Maison Gross & Net Merchandise Value (USD Normalized)
CREATE VIEW IF NOT EXISTS v_daily_maison_gmv AS
SELECT
    SUBSTR(CAST(authorized_at AS VARCHAR(32)), 1, 10) AS settlement_date,
    currency,
    COUNT(transaction_id) AS transaction_count,
    ROUND(SUM(gross_amount * exchange_rate_to_usd), 2) AS gross_gmv_usd,
    ROUND(SUM(net_amount * exchange_rate_to_usd), 2) AS net_gmv_usd
FROM maison_transaction_ledger
WHERE payment_status = 'SETTLED'
GROUP BY SUBSTR(CAST(authorized_at AS VARCHAR(32)), 1, 10), currency;

-- 3. Atelier Production & Provenance Batch Summary
CREATE VIEW IF NOT EXISTS v_atelier_batch_provenance AS
SELECT
    atelier_location,
    sku,
    COUNT(batch_id) AS batch_count,
    SUM(pieces_crafted) AS total_pieces_crafted,
    MAX(manufacture_date) AS latest_manufacture_date
FROM atelier_production_batches
GROUP BY atelier_location, sku;

-- 4. Client Spend Ledger Reconciliation (Profile vs Settled Ledger)
CREATE VIEW IF NOT EXISTS v_client_ledger_reconciliation AS
SELECT
    c.client_id,
    c.full_name,
    c.client_tier,
    ROUND(COALESCE(c.lifetime_spend_usd, 0), 2) AS profile_spend_usd,
    ROUND(
        COALESCE(
            SUM(
                CASE
                    WHEN t.payment_status = 'SETTLED'
                    THEN t.net_amount * t.exchange_rate_to_usd
                    ELSE 0
                END
            ),
            0
        ),
        2
    ) AS settled_ledger_usd,
    COUNT(t.transaction_id) AS ledger_entry_count
FROM vip_client_profiles c
LEFT JOIN maison_transaction_ledger t ON c.client_id = t.client_id
GROUP BY c.client_id, c.full_name, c.client_tier, c.lifetime_spend_usd;
