-- 003: which staff member looks after which laboratory.
-- Many-to-many: one staff member can run several labs, one lab can have several staff.

CREATE TABLE IF NOT EXISTS lab_staff (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lab_id INTEGER NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, lab_id)
);
