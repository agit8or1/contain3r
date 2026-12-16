-- Account administration: an administrator who sets a password (a new account or a reset) marks
-- it temporary; the user is asked to choose their own at the next sign-in.
ALTER TABLE app_user ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
