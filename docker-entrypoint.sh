#!/bin/sh
set -e

# Sync the schema without regenerating the Prisma client at runtime.
# The client is generated during the image build, and the container runs as a non-root user.
echo "Running database migrations..."
npx prisma db push --skip-generate

# Start the application
echo "Starting application..."
exec node server.js
