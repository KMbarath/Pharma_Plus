import { safeErrorDetails } from './runtime-config.mjs'

async function rollbackTransaction(client) {
  try {
    await client.query('ROLLBACK')
  } catch (error) {
    console.error('Pharma Plus background operation failed:', {
      operation: 'medicine_alert_rollback',
      ...safeErrorDetails(error),
    })
  }
}

export async function processMedicineAlerts(databasePool, availableStockExpression, { currentDate = null } = {}) {
  if (currentDate !== null &&
      (typeof currentDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(currentDate) ||
        new Date(`${currentDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== currentDate)) {
    throw new TypeError('The scheduled-job test date must be a valid YYYY-MM-DD date.')
  }
  const dueDateExpression = currentDate === null
    ? "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date"
    : '$1::date'
  const nextDateExpression = currentDate === null
    ? "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date"
    : '$2::date'
  let client
  try {
    client = await databasePool.connect()
    await client.query('BEGIN')

    const reminders = await client.query(
      `SELECT r.id, r.customer_account_id AS "customerId", r.medicine_id AS "medicineId",
         r.pharmacy_id AS "pharmacyId", r.interval_days AS "intervalDays",
         m.name AS "medicineName", p.name AS "pharmacyName"
       FROM medicine_reminders r
       JOIN medicines m ON m.id = r.medicine_id
       JOIN pharmacies p ON p.id = r.pharmacy_id
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       JOIN user_accounts u ON u.id = r.customer_account_id
       LEFT JOIN customer_settings cs ON cs.user_account_id = r.customer_account_id
       WHERE r.opt_in AND r.cancelled_at IS NULL
         AND r.next_reminder_date <= ${dueDateExpression}
         AND COALESCE(cs.refill_reminders_enabled, true)
         AND m.is_active AND m.customer_listing_status = 'approved'
         AND p.approval_status = 'approved'
       ORDER BY r.next_reminder_date, r.id
       LIMIT 100
       FOR UPDATE OF r SKIP LOCKED`,
      currentDate === null ? [] : [currentDate],
    )
    for (const reminder of reminders.rows) {
      const event = await client.query(
        `INSERT INTO medicine_alert_events
           (customer_account_id, medicine_id, pharmacy_id, alert_type, status, reason)
         VALUES ($1, $2, $3, 'refill_reminder', 'sent',
                   'Opt-in refill reminder; no automatic order or medication advice')
           RETURNING id`,
        [reminder.customerId, reminder.medicineId, reminder.pharmacyId],
      )
      await client.query(
        `INSERT INTO notifications
           (recipient_user_id, recipient_role, pharmacy_id, type, reference_type, reference_id,
            title, message, dedupe_key)
         VALUES ($1, 'customer', $2, 'refill_reminder', 'medicine', $3,
                 'Refill reminder',
                 $4, $5)
         ON CONFLICT DO NOTHING`,
        [
          reminder.customerId,
          reminder.pharmacyId,
          reminder.medicineId,
          `${reminder.medicineName} at ${reminder.pharmacyName} may be due for a refill. Open the current catalog to check availability.`,
          `medicine-alert:${event.rows[0].id}`,
        ],
      )
      await client.query(
        `UPDATE medicine_reminders
         SET last_sent_at = now(),
             next_reminder_date = (${nextDateExpression} + make_interval(days => interval_days)),
             updated_at = now()
         WHERE id = $1`,
        currentDate === null ? [reminder.id] : [reminder.id, currentDate],
      )
    }

    const stockAlerts = await client.query(
      `SELECT s.id, s.customer_account_id AS "customerId", s.medicine_id AS "medicineId",
         s.pharmacy_id AS "pharmacyId", m.name AS "medicineName", p.name AS "pharmacyName",
         ${availableStockExpression}::int AS "availableStock"
       FROM stock_alert_subscriptions s
       JOIN medicines m ON m.id = s.medicine_id
       JOIN pharmacies p ON p.id = s.pharmacy_id
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       JOIN user_accounts u ON u.id = s.customer_account_id
       LEFT JOIN customer_settings cs ON cs.user_account_id = s.customer_account_id
       WHERE s.active AND s.cancelled_at IS NULL
         AND COALESCE(cs.stock_alerts_enabled, true)
         AND m.is_active AND m.customer_listing_status = 'approved'
         AND p.approval_status = 'approved'
       ORDER BY s.id
       LIMIT 100
       FOR UPDATE OF s SKIP LOCKED`,
    )
    for (const alert of stockAlerts.rows) {
      if (alert.availableStock < 1) continue
      const event = await client.query(
        `INSERT INTO medicine_alert_events
           (customer_account_id, medicine_id, pharmacy_id, alert_type, status, reason)
         VALUES ($1, $2, $3, 'stock_available', 'sent',
                   'Sellable stock became available')
           RETURNING id`,
        [alert.customerId, alert.medicineId, alert.pharmacyId],
      )
      await client.query(
        `INSERT INTO notifications
           (recipient_user_id, recipient_role, pharmacy_id, type, reference_type, reference_id,
            title, message, dedupe_key)
         VALUES ($1, 'customer', $2, 'stock_available', 'medicine', $3,
                 'Medicine available',
                 $4, $5)
         ON CONFLICT DO NOTHING`,
        [
          alert.customerId,
          alert.pharmacyId,
          alert.medicineId,
          `${alert.medicineName} is currently in stock at ${alert.pharmacyName}. Open the catalog to recheck availability and prescription requirements.`,
          `medicine-alert:${event.rows[0].id}`,
        ],
      )
      await client.query(
        `UPDATE stock_alert_subscriptions
         SET active = false, last_sent_at = now(), updated_at = now()
         WHERE id = $1`,
        [alert.id],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    if (client) await rollbackTransaction(client)
    throw error
  } finally {
    client?.release()
  }
}
