#!/bin/sh
set -e

# Run Prisma migrations
echo "Running database migrations..."
npx prisma db push

# Start the application
echo "Starting application..."
exec node server.js
