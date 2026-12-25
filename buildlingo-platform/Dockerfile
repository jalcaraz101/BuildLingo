# One image runs the web server, the worker, and one-off tasks. Build from this folder:
#   docker build -t buildlingo .
FROM node:24-slim AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings.production \
    FRONTEND_DIST=/app/frontend/dist
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir --require-hashes -r requirements.txt
COPY backend/ ./
COPY --from=frontend /src/dist /app/frontend/dist
# collectstatic needs valid settings but no real secret or service.
RUN DJANGO_SECRET_KEY=build-only-build-only-build-only-build-only-build-only DJANGO_ALLOWED_HOSTS=build \
      python manage.py collectstatic --noinput \
    && python -m whitenoise.compress --quiet /app/frontend/dist \
    && useradd --system --uid 10001 app && mkdir -p media && chown app media
USER app
EXPOSE 8000
CMD ["gunicorn", "config.wsgi", "-c", "gunicorn.conf.py"]
