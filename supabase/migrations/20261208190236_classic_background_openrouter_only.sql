alter table public.classic_background_credentials
  drop constraint if exists classic_background_credentials_provider_check;
alter table public.classic_background_credentials
  add constraint classic_background_credentials_provider_check
  check (provider = 'openrouter');

alter table public.classic_background_jobs
  drop constraint if exists classic_background_jobs_provider_check;
alter table public.classic_background_jobs
  add constraint classic_background_jobs_provider_check
  check (provider = 'openrouter');
