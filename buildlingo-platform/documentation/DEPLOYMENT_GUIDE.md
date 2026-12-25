# Deployment guide

**Nothing has been deployed.** The Dockerfile and compose file have not been built or run yet, at the
owner's request. The Terraform passes `terraform validate` but has never been planned or applied.
Creating any of these resources costs money, so get the owner's approval first.

## Before any launch

- [ ] The owner approves the provider, budget, and domain
- [ ] Build the image and run the whole stack with Docker Compose
- [ ] Rotate to fresh secrets that have never been in a file or chat
- [ ] Set up an email provider and verify the sender address
- [ ] Import any "Download edited app" file (below)
- [ ] Load test staging at twice the expected number of users
- [ ] Restore a backup into an empty database
- [ ] Decide retention periods and publish a privacy notice

## Environments

| | Development | Staging | Production |
|---|---|---|---|
| Settings | `config.settings.development` | `config.settings.production` | `config.settings.production` |
| Data | Demo accounts | Its own database; never a copy of real students | Real |
| Secrets | None needed | Its own | Its own |

All settings come from environment variables, listed in [`.env.example`](../.env.example).

## Docker Compose, on your own machine

```bash
cp .env.example .env       # fill in DJANGO_SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build
```

Open <http://localhost:8080>. To create an admin:

```bash
docker compose exec web python manage.py createsuperuser
```

## Heroku

Heroku needs this folder to be the root of what you push. From the repository root:

```bash
heroku create YOUR-APP --stack container
heroku addons:create heroku-postgresql:standard-0
heroku addons:create heroku-redis:premium-0
heroku config:set DJANGO_SETTINGS_MODULE=config.settings.production NUM_PROXIES=1 REDIS_TLS_SKIP_VERIFY=true
heroku config:set DJANGO_ALLOWED_HOSTS=… DJANGO_CSRF_TRUSTED_ORIGINS=https://… FRONTEND_URL=https://…
git subtree push --prefix buildlingo-platform heroku main
heroku ps:scale web=4:standard-2x worker=1:standard-1x
heroku run python manage.py createsuperuser
```

Also set `DJANGO_SECRET_KEY` and the email variables. Heroku disks are temporary, so uploaded card
images need an S3 bucket (`AWS_STORAGE_BUCKET_NAME` plus credentials limited to that bucket).

Migrations run automatically before each release. To go back: `heroku rollback`.

## AWS

1. In `versions.tf`, configure an encrypted, private state bucket. The state contains passwords.
2. Request an ACM certificate in us-east-1 for `your-domain` and `origin.your-domain`.
3. Create the image repository, then build and push for ARM:
   ```bash
   terraform apply -var-file=tier1.tfvars -target=aws_ecr_repository.app
   docker buildx build --platform linux/arm64 --push -t REPOSITORY:GIT-SHA .
   ```
4. Review `terraform plan -var-file=tier1.tfvars`, then apply it.
5. Create the two DNS records from the `dns_records` output.
6. Add the SMTP user and password to the `buildlingo-<environment>/app` secret.
7. Run the `release` task once and wait for it to succeed. Then start the other services.
8. Create the first admin with `aws ecs run-task`, overriding the command with
   `python manage.py createsuperuser --noinput` and the `DJANGO_SUPERUSER_*` variables.

For each later release: push an image, run `release`, then apply with the new image digest. Failed
web deployments roll back automatically. Use separate state for staging and production.

## Changing the database safely

Old and new code run side by side during a release, so split breaking changes in two:

1. Release code that adds the new column and works with or without it.
2. After it is stable, release the removal of the old column.

## Bringing over edits from the original app

Admin edits in the original app exist only in the browser where they were made.

1. In that browser, open Admin Controls and choose "Download edited app".
2. Preview: `python manage.py import_legacy_edits edited.html --dry-run`
3. Import: `python manage.py import_legacy_edits edited.html`

This brings over card text and images. Layout, menu text, and added page sections must be re-entered
under Site and Layout.

If the new app is served from the same address as the old one, learners' saved and missed cards appear
automatically, because it reads the same browser storage.

## Monitoring

- `/api/health/live/` means the process is running. `/api/health/ready/` also checks the database.
- Logs are JSON, one line per API request, with a request ID that is also returned to the browser.
- Terraform creates alarms for server errors, slow responses, database CPU, and cache memory.
- Set `SENTRY_DSN` to collect errors. Personal details are not sent.

## CI

`.github/workflows/ci.yml` runs all checks and never deploys. GitHub ignores it until this folder is
its own repository or the file is moved to the root `.github/workflows` folder.
