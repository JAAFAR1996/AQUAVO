import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it } from "vitest";
import { captureOptionalConsent, stillEligible, outreachTotals } from "../services/whatsapp-optional-consent.js";

it("requires optional order proof, preserves STOP and counts final outcomes once", async () => {
  const pg = new PGlite();
  try {
    const db = drizzle(pg);
    await pg.exec(`
      CREATE FUNCTION aquavo_normalize_iraqi_phone(v text) RETURNS text LANGUAGE SQL IMMUTABLE AS 'SELECT v';
      CREATE TABLE orders(id text PRIMARY KEY, customer_phone text, source text, is_test boolean DEFAULT false,
        status text DEFAULT 'delivered', whatsapp_marketing_opt_in boolean DEFAULT true,
        whatsapp_marketing_opt_in_at timestamptz DEFAULT now());
      CREATE TABLE customer_profiles(phone text PRIMARY KEY, whatsapp_marketing_opt_out_at timestamptz);
      CREATE TABLE customer_messaging_consent_events(customer_phone text, order_id text, event_type text,
        source text, source_event_id text, metadata jsonb, occurred_at timestamptz);
      CREATE UNIQUE INDEX consent_key ON customer_messaging_consent_events(source,source_event_id)
        WHERE source_event_id IS NOT NULL;
      CREATE TABLE customer_message_jobs(order_id text, job_type text, status text, provider_status text);
      CREATE TABLE customer_lifecycle_jobs(order_id text, channel text, status text, provider_status text);
      INSERT INTO orders(id,customer_phone,source) VALUES
        ('a','one','website'),('bundled','one','website'),('b','one','whatsapp'),('legacy','one','website'),('test','one','website'),
        ('after','one','website'),('rejected','two','website'),('failed-proof','three','website');
      INSERT INTO orders(id,customer_phone,source,whatsapp_marketing_opt_in_at) VALUES
        ('terms-site','one','website','2026-11-17T23:04:10Z'),('terms-invoice','one','whatsapp','2026-12-13T21:47:51Z'),
        ('before-terms','one','website','2026-10-20T10:00:00Z'),('after-terms','one','website','2026-12-14T12:00:00Z'),
        ('declined','one','website','2026-12-01T10:00:00Z');
      UPDATE orders SET whatsapp_marketing_opt_in=false WHERE id='declined';
      INSERT INTO customer_messaging_consent_events
        SELECT 'one',id,'marketing_opt_in',CASE WHEN source='whatsapp' THEN 'whatsapp' ELSE 'checkout' END,
          'order:'||id,'{"channel":"whatsapp"}',whatsapp_marketing_opt_in_at
        FROM orders WHERE id IN ('terms-site','terms-invoice','before-terms','after-terms','declined');
      UPDATE orders SET is_test=true WHERE id='test';
      UPDATE orders SET whatsapp_marketing_opt_in=false WHERE id='rejected';
      INSERT INTO customer_messaging_consent_events
        SELECT 'one','legacy','marketing_opt_in','checkout','order:legacy','{}',whatsapp_marketing_opt_in_at
        FROM orders WHERE id='legacy';
    `);
    const capture = (id:string) => db.transaction(tx => captureOptionalConsent(tx,id));
    const eligible = (id:string) => stillEligible(db, id, "one");
    expect(await eligible("a")).toBe(false);
    await capture("a");
    await capture("a");
    await capture("b");
    await db.transaction(tx => captureOptionalConsent(tx,"bundled","terms-page-v1"));
    expect(await eligible("bundled")).toBe(true);
    expect((await pg.query("SELECT metadata->>'control' c FROM customer_messaging_consent_events WHERE order_id IN ('a','bundled') ORDER BY order_id")).rows)
      .toEqual([{c:"optional-v2"},{c:"terms-page-v1"}]);
    await capture("test");
    await capture("rejected");
    expect(await eligible("a")).toBe(true);
    expect(await eligible("b")).toBe(true);
    expect(await eligible("legacy")).toBe(false);
    expect(await eligible("test")).toBe(false);
    // Terms accepted while the published terms described the messages.
    expect(await eligible("terms-site")).toBe(true);
    expect(await eligible("terms-invoice")).toBe(true);
    expect(await eligible("before-terms")).toBe(false);
    expect(await eligible("after-terms")).toBe(false);
    expect(await eligible("declined")).toBe(false);
    expect(await stillEligible(db,"a","different")).toBe(false);
    expect(await stillEligible(db,"rejected","two")).toBe(false);
    expect((await pg.query("SELECT count(*)::int n FROM customer_messaging_consent_events")).rows[0]).toEqual({n:9});
    await pg.exec("INSERT INTO customer_profiles VALUES ('one',now())");
    expect(await eligible("a")).toBe(false);
    expect(await eligible("terms-site")).toBe(false);
    await pg.exec(`
      DELETE FROM customer_profiles;
      INSERT INTO customer_messaging_consent_events(customer_phone,event_type,occurred_at)
        VALUES ('one','marketing_opt_out',now()-interval '1 day');
    `);
    expect(await eligible("a")).toBe(false);
    expect(await eligible("terms-invoice")).toBe(false);
    await capture("after");
    expect(await eligible("after")).toBe(false);
    expect((await pg.query("SELECT * FROM customer_messaging_consent_events WHERE order_id='after'")).rows).toHaveLength(0);
    await pg.exec(`
      INSERT INTO customer_message_jobs VALUES
       ('a','delivery_care','completed','failed'), ('b','delivery_care','completed','accepted'),
       ('test','delivery_care','completed','read');
      INSERT INTO customer_lifecycle_jobs VALUES
       ('a','whatsapp','completed','read'), ('b','whatsapp','completed','delivered'),
       ('a','whatsapp','completed','sent'), ('b','whatsapp','failed','failed'),
       ('a','whatsapp','failed',NULL), ('a','manual','completed','read');
    `);
    expect((await db.execute(outreachTotals)).rows[0]).toEqual({
      failed:3, provider_failed:2, delivered:2, read_count:1, unconfirmed:2,
    });
    await pg.exec("ALTER TABLE customer_messaging_consent_events ADD CONSTRAINT simulate_failure CHECK (order_id!='failed-proof')");
    await db.transaction(async tx => {
      await captureOptionalConsent(tx,"failed-proof");
      await tx.execute(outreachTotals);
    });
    expect(await stillEligible(db,"failed-proof","three")).toBe(false);
  } finally {
    await pg.close();
  }
},30000);
