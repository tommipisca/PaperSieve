# PaperSieve container image.
#
#   docker build -t papersieve .     -> production image, served by gunicorn
#   docker compose up                -> development server, see compose.yaml

FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first, so a code change doesn't reinstall them. gunicorn is
# the production server; it is installed only here because it doesn't run
# on Windows, where the local venv setup lives.
COPY requirements.txt .
RUN pip install -r requirements.txt gunicorn==23.0.0

# Unprivileged user; the instance folder holds the SQLite database and is
# meant to be a volume, so favorites survive rebuilding the container.
RUN useradd --create-home --uid 1000 papersieve \
    && mkdir instance \
    && chown papersieve:papersieve instance
VOLUME /app/instance

COPY app ./app
COPY run.py .

USER papersieve
EXPOSE 5000

# Session cookies are signed with SECRET_KEY: pass a private one with
# `-e SECRET_KEY=...` on any instance other people can reach.
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "run:app"]
