ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check,
  DROP CONSTRAINT IF EXISTS notifications_reference_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
    CHECK (type IN (
      'order_placed', 'order_status', 'refill_reminder', 'stock_available',
      'enquiry_reply', 'subscription_review'
    )),
  ADD CONSTRAINT notifications_reference_type_check
    CHECK (reference_type IN (
      'sales_order', 'medicine', 'medicine_enquiry', 'subscription_payment_request'
    ));
