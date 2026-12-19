# Supabase cloud foundation for Hasebni

This branch adds the first server-side layer for account/device-bound PRO trial eligibility.

## Added
- `supabase/migrations/202612190001_hasebni_cloud_entitlements.sql`: private entitlement tables with RLS enabled and no client policies.
- `supabase/functions/claim-pro-trial/index.ts`: validates the Supabase Auth access token, hashes the supplied device identifier, and atomically claims one six-calendar-month trial per account AND per device.

## Required dashboard setup before deployment
1. Enable Google provider under Authentication -> Providers -> Google.
2. Configure Google OAuth Client ID and Client Secret in Supabase Auth. Do not put the Google client secret in the Android app.
3. Apply the migration using Supabase CLI or SQL Editor.
4. Deploy the Edge Function. Supabase supplies URL and service-role environment variables to deployed functions.
5. Configure the app's public Project URL and publishable key as build-time public configuration only.

## Important implementation notes
- This is the backend foundation, not a finished app integration or a verified release.
- The function expects a valid Supabase Auth session and a device identifier. The Android app must obtain a stable app-scoped identifier and call it only after sign-in.
- Android ID is not a permanent hardware fingerprint: it can change after factory reset, user/profile changes, or signing-key changes. Play Integrity can be added as another anti-abuse signal.
- Existing HPRO2 license verification must remain available and must be integrated as a separate entitlement path. This migration does not rewrite or invalidate HPRO2.
- Google Drive OAuth for backup is a separate permission flow; Supabase account sign-in must not replace its Drive access token.
- Do not expose a Supabase secret/service-role key in the APK, web bundle, or GitHub repository.
