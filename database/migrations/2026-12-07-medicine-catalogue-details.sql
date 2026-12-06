ALTER TABLE medicines
  ADD COLUMN IF NOT EXISTS composition TEXT,
  ADD COLUMN IF NOT EXISTS barcode TEXT;

ALTER TABLE inventory_batches
  ADD COLUMN IF NOT EXISTS manufacturing_date DATE;

ALTER TABLE medicine_catalogue_products
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS reference_image_url TEXT;

CREATE INDEX IF NOT EXISTS medicines_pharmacy_barcode_idx
  ON medicines(pharmacy_id, lower(btrim(barcode)))
  WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS medicine_catalogue_barcode_idx
  ON medicine_catalogue_products(lower(btrim(barcode)))
  WHERE barcode IS NOT NULL;

CREATE INDEX IF NOT EXISTS medicines_pharmacy_identity_lookup_idx
  ON medicines (
    pharmacy_id,
    lower(btrim(coalesce(brand_name, ''))),
    lower(btrim(coalesce(generic_name, ''))),
    lower(btrim(coalesce(composition, ''))),
    lower(btrim(coalesce(strength, ''))),
    lower(btrim(coalesce(dosage_form, ''))),
    lower(btrim(coalesce(manufacturer, ''))),
    pack_quantity,
    lower(btrim(coalesce(pack_unit, '')))
  );

INSERT INTO categories (name, description, parent_id, sort_order)
SELECT item.name, item.description, parent.id, item.sort_order
FROM (VALUES
  ('Pain relief', 'Pain relief medicines', 'Medicines', 10),
  ('Fever and inflammation', 'Fever and inflammation medicines', 'Medicines', 20),
  ('Cold and cough', 'Cold and cough medicines', 'Medicines', 30),
  ('Antibiotics', 'Antibiotic medicines', 'Medicines', 40),
  ('Diabetes care', 'Diabetes-care medicines and products', 'Medicines', 50),
  ('Cardiac care', 'Cardiac-care medicines and products', 'Medicines', 60),
  ('Blood pressure', 'Blood-pressure medicines and products', 'Medicines', 70),
  ('Respiratory care', 'Respiratory medicines and products', 'Medicines', 80),
  ('Allergy care', 'Allergy medicines and products', 'Medicines', 90),
  ('Digestive health', 'Digestive health medicines and products', 'Medicines', 100),
  ('Vitamins and supplements', 'Vitamins and supplements', 'Medicines', 110),
  ('Skin care', 'Skin-care medicines and products', 'Medicines', 120),
  ('Eye care', 'Eye-care medicines and products', 'Medicines', 130),
  ('Ear care', 'Ear-care medicines and products', 'Medicines', 140),
  ('Women''s health', 'Women''s health medicines and products', 'Medicines', 150),
  ('Other medicines', 'Other medicine products', 'Medicines', 160),
  ('Personal care', 'Personal-care products', 'Healthcare Products', 10),
  ('Baby care', 'Baby-care products', 'Healthcare Products', 20),
  ('Surgical Products', 'Surgical and clinical products', 'Healthcare Products', 30),
  ('Other', 'Other healthcare products', 'Healthcare Products', 40)
) AS item(name, description, parent_name, sort_order)
JOIN categories parent ON parent.name = item.parent_name
ON CONFLICT (name) DO NOTHING;

UPDATE categories child
SET parent_id = parent.id
FROM categories parent
WHERE parent.name = 'Healthcare Products'
  AND child.name IN ('First Aid', 'Medical Devices', 'Syringes')
  AND child.parent_id IS NULL;

INSERT INTO medicine_dosage_forms (name, sort_order)
VALUES
  ('Suspension', 10),
  ('Injection', 20),
  ('Gel', 30),
  ('Eye drops', 40),
  ('Ear drops', 50),
  ('Nasal drops and sprays', 60),
  ('Inhaler', 70),
  ('Sachets', 80),
  ('Solution', 90),
  ('Suppositories', 100),
  ('Patches', 110),
  ('Medical devices', 120),
  ('Surgical products', 130)
ON CONFLICT (name) DO NOTHING;

UPDATE medicine_dosage_forms child
SET parent_id = parent.id
FROM medicine_dosage_forms parent
WHERE (
  (parent.name = 'Oral' AND child.name IN ('Suspension', 'Sachets', 'Solution', 'Suppositories')) OR
  (parent.name = 'Topical' AND child.name IN ('Gel', 'Patches')) OR
  (parent.name = 'Other forms' AND child.name IN
    ('Injection', 'Eye drops', 'Ear drops', 'Nasal drops and sprays', 'Inhaler',
     'Medical devices', 'Surgical products'))
)
AND child.parent_id IS NULL;
