#!/bin/sh
# Runs the backend tests with coverage. It starts only the PostgreSQL container
# and leaves it running, so the rest of the Docker stack is not stopped.
set -e
cd "$(dirname "$0")"
docker compose -f ../docker-compose.yml up postgres -d
dotnet test ChemistryCafeAPI.Tests --collect:"Code Coverage;Format=cobertura"
