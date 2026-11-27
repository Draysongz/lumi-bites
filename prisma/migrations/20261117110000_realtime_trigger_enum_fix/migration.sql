-- Fix realtime trigger: Order.status is an enum (OrderStatus), but pg_notify
-- only accepts (text, text). Cast both args to text.
CREATE OR REPLACE FUNCTION notify_order_status() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('order:' || NEW.id::text, NEW.status::text);
  IF NEW.status::text IN ('CONFIRMED', 'READY', 'COMPLETED', 'CANCELLED') THEN
    PERFORM pg_notify('admin:orders', NEW.status::text);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
