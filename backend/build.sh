#!/usr/bin/env bash
# Render build for the Django API. Runs on every deploy.
# NOTE: it NEVER resets data. bootstrap_admin only creates the admin if it doesn't exist yet.
set -o errexit

pip install --upgrade pip
pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate --noinput
python manage.py bootstrap_admin
