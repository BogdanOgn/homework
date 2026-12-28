-- CreateIndex
CREATE INDEX "avatars_active_user_created_at_idx" ON "avatars"("user_id", "created_at" DESC) WHERE (deleted_at IS NULL);

-- CreateIndex
CREATE INDEX "users_active_age_idx" ON "users"("age") WHERE (deleted_at IS NULL AND about_description IS NOT NULL);
