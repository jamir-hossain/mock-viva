#!/bin/bash
# Runs once, on the first start of an empty database volume. Creates a user that can only use the app database
# (the app never connects as root).
set -e
mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin \
  --eval "db.getSiblingDB('${MONGO_DB}').createUser({user: '${MONGO_APP_USER}', pwd: '${MONGO_APP_PASSWORD}', roles: [{role: 'readWrite', db: '${MONGO_DB}'}]})"
